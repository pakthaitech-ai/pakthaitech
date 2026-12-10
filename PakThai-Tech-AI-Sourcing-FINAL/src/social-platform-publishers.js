const GRAPH = "https://graph.facebook.com/v27.0";
const THREADS = "https://graph.threads.net/v1.0";

function safeError(data, fallback) {
  return String(data && (data.error && data.error.message || data.error_message || data.error_description) || fallback).slice(0, 220);
}

async function readJson(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(safeError(data, fallback + " (HTTP " + response.status + ")."));
  return data;
}

async function waitForContainer(fetchImpl, url, token, statusField) {
  for (let i = 0; i < 4; i++) {
    const statusUrl = new URL(url);
    statusUrl.search = new URLSearchParams({ fields: statusField, access_token: token }).toString();
    const response = await fetchImpl(statusUrl.toString(), { signal: AbortSignal.timeout(12000) });
    const data = await readJson(response, "Media processing status could not be checked.");
    const status = String(data[statusField] || "").toUpperCase();
    if (status === "FINISHED") return;
    if (status === "ERROR" || status === "EXPIRED") throw new Error("Provider media container status: " + status + ".");
    if (i < 3) await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Provider media container is not ready yet; draft was not published.");
}

const SOCIAL_IMAGE_HOST = "pakthai-ai-sourcing.pakthaitech.workers.dev";
const SOCIAL_IMAGE_PATH = "/social-media-image";

export function instagramImageProxyUrl(sourceUrl) {
  const source = new URL(sourceUrl);
  if (source.protocol !== "https:" || source.hostname !== "cdn.shopify.com" || !source.pathname.startsWith("/s/files/")) {
    throw new Error("Social image source must be a public Shopify catalog image.");
  }
  // Normalize every source image through Cloudflare so Instagram receives a bounded, re-encoded JPEG.
  // Even source JPEGs may carry metadata or encodings that Meta's media fetcher rejects.
  return "https://" + SOCIAL_IMAGE_HOST + SOCIAL_IMAGE_PATH + "?url=" + encodeURIComponent(source.href);
}

export async function handleSocialImageProxy(request, fetchImpl = fetch) {
  const requestUrl = new URL(request.url);
  if (requestUrl.pathname !== SOCIAL_IMAGE_PATH) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed.", { status: 405, headers: { "Allow": "GET, HEAD" } });
  const raw = requestUrl.searchParams.get("url") || "";
  if (!raw || raw.length > 2048) return new Response("A valid catalog image URL is required.", { status: 400 });
  let source;
  try { source = new URL(raw); } catch { return new Response("Invalid catalog image URL.", { status: 400 }); }
  if (source.protocol !== "https:" || source.hostname !== "cdn.shopify.com" || source.username || source.password || source.port || !source.pathname.startsWith("/s/files/")) {
    return new Response("Only public Shopify catalog images are accepted.", { status: 403 });
  }
  try {
    const upstream = await fetchImpl(source.href, {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
      cf: { image: { format: "jpeg", width: 1200, quality: 85, fit: "scale-down" } }
    });
    if (!upstream.ok) {
      const upstreamStatus = upstream.status;
      const detail = String(await upstream.text().catch(() => "")).replace(/[\\r\\n]+/g, " ").slice(0, 120);
      return new Response("Catalog image transformation returned HTTP " + upstreamStatus + (detail ? ": " + detail : "."), { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    const contentType = String(upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (contentType !== "image/jpeg") return new Response("Image transform returned " + (contentType || "an unknown content type") + "; publishing is blocked.", { status: 502, headers: { "Cache-Control": "no-store" } });
    const headers = new Headers({
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=2592000",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline; filename=pakthai-product.jpg"
    });
    const length = upstream.headers.get("content-length");
    if (length) headers.set("Content-Length", length);
    return new Response(request.method === "HEAD" ? null : upstream.body, { status: 200, headers });
  } catch (error) {
    const detail = String(error?.message || error).replace(/[\\r\\n]+/g, " ").slice(0, 160);
    return new Response("Catalog image transform fetch failed: " + detail + ". No alternate image was substituted.", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export async function publishInstagramImage({ fetchImpl = fetch, accountId, accessToken, imageUrl, caption }) {
  if (!accountId || !accessToken || !imageUrl || !caption) throw new Error("Instagram account, token, catalog image and caption are required.");
  const image = new URL(imageUrl);
  const directJpeg = image.protocol === "https:" && image.hostname === "cdn.shopify.com" && image.pathname.startsWith("/s/files/") && /\.jpe?g$/i.test(image.pathname);
  const transformed = image.protocol === "https:" && image.hostname === SOCIAL_IMAGE_HOST && image.pathname === SOCIAL_IMAGE_PATH;
  if (!directJpeg && !transformed) throw new Error("Instagram publishing accepts only a public catalog JPEG or the guarded PakThai Shopify-image JPEG transform.");
  if (transformed) {
    const source = new URL(image.searchParams.get("url") || "");
    if (source.protocol !== "https:" || source.hostname !== "cdn.shopify.com" || !source.pathname.startsWith("/s/files/")) throw new Error("Instagram image proxy source is not an approved catalog URL.");
  }
  // IMAGE is the documented default when image_url is supplied; omit media_type to avoid provider enum rejection.
  const createForm = new URLSearchParams({ image_url: image.href, caption: String(caption).slice(0, 2200), access_token: accessToken });
  const createResponse = await fetchImpl(GRAPH + "/" + encodeURIComponent(accountId) + "/media", {
    method: "POST", body: createForm, signal: AbortSignal.timeout(20000)
  });
  const container = await readJson(createResponse, "Instagram media container creation failed.");
  if (!container.id) throw new Error("Instagram did not return a media container ID.");
  await waitForContainer(fetchImpl, GRAPH + "/" + encodeURIComponent(container.id), accessToken, "status_code");
  const publishForm = new URLSearchParams({ creation_id: String(container.id), access_token: accessToken });
  const publishResponse = await fetchImpl(GRAPH + "/" + encodeURIComponent(accountId) + "/media_publish", {
    method: "POST", body: publishForm, signal: AbortSignal.timeout(20000)
  });
  const published = await readJson(publishResponse, "Instagram media publish failed.");
  if (!published.id) throw new Error("Instagram accepted the publish request but returned no media ID.");
  const permalinkUrl = new URL(GRAPH + "/" + encodeURIComponent(published.id));
  permalinkUrl.search = new URLSearchParams({ fields: "permalink", access_token: accessToken }).toString();
  let permalink = "https://www.instagram.com/";
  try {
    const permalinkResponse = await fetchImpl(permalinkUrl.toString(), { signal: AbortSignal.timeout(12000) });
    const permalinkData = await readJson(permalinkResponse, "Instagram permalink lookup failed.");
    if (permalinkData.permalink) permalink = String(permalinkData.permalink);
  } catch {}
  return { id: String(published.id), permalink };
}

export async function publishThreadsText({ fetchImpl = fetch, accountId, accessToken, text }) {
  if (!accountId || !accessToken || !text) throw new Error("Threads account, token and post text are required.");
  const content = String(text).trim();
  if (content.length > 500) throw new Error("Threads text exceeds the 500-character API limit.");
  const createForm = new URLSearchParams({ media_type: "TEXT", text: content, access_token: accessToken });
  const createResponse = await fetchImpl(THREADS + "/" + encodeURIComponent(accountId) + "/threads", {
    method: "POST", body: createForm, signal: AbortSignal.timeout(20000)
  });
  const container = await readJson(createResponse, "Threads container creation failed.");
  if (!container.id) throw new Error("Threads did not return a container ID.");
  await waitForContainer(fetchImpl, THREADS + "/" + encodeURIComponent(container.id), accessToken, "status");
  const publishForm = new URLSearchParams({ creation_id: String(container.id), access_token: accessToken });
  const publishResponse = await fetchImpl(THREADS + "/" + encodeURIComponent(accountId) + "/threads_publish", {
    method: "POST", body: publishForm, signal: AbortSignal.timeout(20000)
  });
  const published = await readJson(publishResponse, "Threads publish failed.");
  if (!published.id) throw new Error("Threads accepted the publish request but returned no post ID.");
  const permalinkUrl = new URL(THREADS + "/" + encodeURIComponent(published.id));
  permalinkUrl.search = new URLSearchParams({ fields: "permalink", access_token: accessToken }).toString();
  let permalink = "https://www.threads.net/";
  try {
    const permalinkResponse = await fetchImpl(permalinkUrl.toString(), { signal: AbortSignal.timeout(12000) });
    const permalinkData = await readJson(permalinkResponse, "Threads permalink lookup failed.");
    if (permalinkData.permalink) permalink = String(permalinkData.permalink);
  } catch {}
  return { id: String(published.id), permalink };
}
