import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const WORKER = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const OIDC_AUDIENCE = "pakthai-youtube-video-builder";
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;

function wrap(value, width, maxLines = 5) {
  const words = String(value || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (next.length > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
    if (lines.length >= maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines.join("\n");
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-5000); });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve() : reject(new Error(command + " failed (" + code + "): " + stderr.slice(-900))));
  });
}

function safeImageHost(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "cdn.shopify.com" || url.username || url.password || !url.pathname.startsWith("/s/files/")) {
    throw new Error("Only exact public Shopify catalog product images are allowed.");
  }
  return url;
}

async function getGitHubOidcToken() {
  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL || "";
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN || "";
  if (!requestUrl || !requestToken) throw new Error("GitHub Actions OIDC is unavailable. The workflow needs id-token: write permission.");
  const url = new URL(requestUrl);
  url.searchParams.set("audience", OIDC_AUDIENCE);
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + requestToken, Accept: "application/json" },
    signal: AbortSignal.timeout(15000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.value) throw new Error("GitHub could not issue a short-lived OIDC identity token.");
  return result.value;
}

async function reportFailure(postId, error) {
  try {
    await fetch(WORKER + "/api/youtube/video-builder/fail", {
      method: "POST",
      headers: { Authorization: "Bearer " + await getGitHubOidcToken(), "Content-Type": "application/json" },
      body: JSON.stringify({ post_id: postId, error: String(error?.message || error).slice(0, 220) })
    });
  } catch {}
}

async function downloadImage(job, dir) {
  let current = safeImageHost(job.image_url);
  let response;
  // Follow redirects explicitly so the Node runner never inherits a platform
  // default redirect policy. Every hop must remain on the approved Shopify CDN.
  for (let hop = 0; hop <= 5; hop++) {
    response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    if (!location || hop === 5) throw new Error("Catalog image redirect was missing or exceeded the 5-hop safety limit.");
    current = safeImageHost(new URL(location, current).href);
  }
  if (!response || !response.ok) throw new Error("Catalog image download failed (HTTP " + (response?.status || 0) + ").");
  const type = String(response.headers.get("content-type") || "").toLowerCase();
  if (!type.startsWith("image/")) throw new Error("Catalog image URL did not return an image.");
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_IMAGE_BYTES) throw new Error("Catalog image exceeds the 12 MB safety limit.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error("Catalog image is empty or exceeds the 12 MB safety limit.");
  const extension = type.includes("png") ? ".png" : type.includes("webp") ? ".webp" : type.includes("gif") ? ".gif" : ".jpg";
  const file = path.join(dir, "catalog-image" + extension);
  await writeFile(file, bytes);
  return file;
}
async function buildVideo(job, dir) {
  const image = await downloadImage(job, dir);
  const titleFile = path.join(dir, "title.txt");
  const categoryFile = path.join(dir, "category.txt");
  const scriptFile = path.join(dir, "script.txt");
  const footerFile = path.join(dir, "footer.txt");
  await Promise.all([
    writeFile(titleFile, wrap(job.title, 22, 3), "utf8"),
    writeFile(categoryFile, wrap(job.category || "Product spotlight", 28, 2), "utf8"),
    writeFile(scriptFile, wrap(job.video_script || "See the exact product listing for current details.", 34, 5), "utf8"),
    writeFile(footerFile, "Check live listing for current price and availability", "utf8")
  ]);
  const font = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
  const filters = [
    "scale=920:1160:force_original_aspect_ratio=decrease",
    "pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x101827",
    "drawtext=fontfile=" + font + ":text='PAKTHAI TECH':fontcolor=0x77d3b2:fontsize=42:x=(w-text_w)/2:y=110",
    "drawtext=fontfile=" + font + ":textfile=" + titleFile + ":expansion=none:fontcolor=white:fontsize=58:line_spacing=14:x=(w-text_w)/2:y=250:box=1:boxcolor=0x101722@0.72:boxborderw=24",
    "drawtext=fontfile=" + font + ":textfile=" + categoryFile + ":expansion=none:fontcolor=0x77d3b2:fontsize=38:x=(w-text_w)/2:y=660",
    "drawtext=fontfile=" + font + ":textfile=" + scriptFile + ":expansion=none:fontcolor=white:fontsize=29:line_spacing=15:x=(w-text_w)/2:y=1430:box=1:boxcolor=0x101722@0.76:boxborderw=22",
    "drawtext=fontfile=" + font + ":textfile=" + footerFile + ":expansion=none:fontcolor=white:fontsize=27:x=(w-text_w)/2:y=1790",
    "fade=t=in:st=0:d=0.4,fade=t=out:st=19.6:d=0.4"
  ].join(",");
  const output = path.join(dir, "pakthai-youtube-" + job.post_id + ".mp4");
  await run("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-loop", "1", "-framerate", "24", "-i", image,
    "-vf", filters, "-t", "20", "-r", "24", "-an", "-fflags", "+bitexact",
    "-flags:v", "+bitexact", "-metadata", "creation_time=1970-01-01T00:00:00Z",
    "-c:v", "libx264", "-preset", "veryfast", "-b:v", "1100k",
    "-maxrate", "1400k", "-bufsize", "2800k", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", output
  ]);
  const bytes = await readFile(output);
  if (!bytes.length || bytes.length > MAX_VIDEO_BYTES) throw new Error("Rendered MP4 is empty or exceeds the 60 MB safety limit.");
  return { output, bytes };
}

async function uploadVideo(job, bytes) {
  const form = new FormData();
  form.set("post_id", String(job.post_id));
  form.set("video", new Blob([bytes], { type: "video/mp4" }), "pakthai-tech-" + job.post_id + ".mp4");
  const response = await fetch(WORKER + "/api/youtube/upload-private", {
    method: "POST",
    headers: { Authorization: "Bearer " + await getGitHubOidcToken() },
    body: form,
    signal: AbortSignal.timeout(180000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.ok || result.privacy_status !== "private") {
    throw new Error(result.error || "Worker did not confirm a PRIVATE YouTube upload (HTTP " + response.status + ").");
  }
  return result;
}

async function main() {
  const response = await fetch(WORKER + "/api/youtube/video-builder/claim", {
    method: "POST",
    headers: { Authorization: "Bearer " + await getGitHubOidcToken() },
    signal: AbortSignal.timeout(60000)
  });
  const batch = await response.json().catch(() => ({}));
  if (response.status === 409 && /not connected with the required youtube\.upload permission/i.test(String(batch.error || ""))) {
    console.log("YouTube private builder paused: Google reauthorization is required. No drafts were claimed or uploaded.");
    return;
  }
  if (!response.ok || !batch.ok) throw new Error(batch.error || "Worker could not claim YouTube video jobs.");
  const jobs = Array.isArray(batch.jobs) ? batch.jobs.slice(0, 5) : [];
  console.log("Pakistan date:", batch.date, "| jobs claimed:", jobs.length);
  if (!jobs.length) {
    console.log(batch.message || "No YouTube videos are waiting.");
    return;
  }
  let succeeded = 0;
  let failed = 0;
  for (const job of jobs) {
    const dir = await mkdtemp(path.join(tmpdir(), "pakthai-yt-"));
    try {
      console.log("Rendering catalog product:", job.post_id, job.title);
      const rendered = await buildVideo(job, dir);
      console.log("Uploading PRIVATE video (public publishing disabled):", job.post_id, "bytes:", rendered.bytes.length);
      const result = await uploadVideo(job, rendered.bytes);
      succeeded++;
      console.log("PRIVATE upload complete:", job.post_id, result.permalink, "bytes:", rendered.bytes.length);
    } catch (error) {
      failed++;
      console.error("Video job failed:", job.post_id, String(error?.message || error));
      await reportFailure(job.post_id, error);
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  console.log("YouTube private uploads:", succeeded, "failed:", failed);
  if (failed) process.exitCode = 1;
}

main().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
