import { getSession } from "./auth-session.js";
import { encryptMetaToken, decryptMetaToken } from "./meta-oauth.js";
import { isYouTubeVideoBuilderAuthorized } from "./youtube-video-builder.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const UPLOAD_INIT = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const MAX_DAILY_UPLOADS = 5;
const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
const CHUNK_BYTES = 8 * 1024 * 1024;

const json = (body, status = 200) => Response.json(body, {
  status, headers: { "cache-control": "no-store", "pragma": "no-cache" }
});
const ownerOnly = s => s?.role === "owner" && typeof s.nonce === "string" && s.nonce.length >= 16;

async function ensureUploadTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_social_connections(
      id INTEGER PRIMARY KEY CHECK(id=1), refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL,
      granted_scopes TEXT NOT NULL DEFAULT '', access_token_expires_at TEXT,
      connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_upload_usage(
      upload_date TEXT PRIMARY KEY, uploads_count INTEGER NOT NULL DEFAULT 0,
      quota_units_reserved INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_upload_sessions(
      post_id INTEGER PRIMARY KEY, upload_url_ciphertext TEXT NOT NULL, upload_url_iv TEXT NOT NULL,
      video_size INTEGER NOT NULL, content_type TEXT NOT NULL, video_sha256 TEXT NOT NULL, claim_id TEXT NOT NULL,
      lock_token TEXT, lock_expires_at INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_video_builder_jobs(
      post_id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'pending', attempt_count INTEGER NOT NULL DEFAULT 0,
      lease_until INTEGER NOT NULL DEFAULT 0, retry_after INTEGER NOT NULL DEFAULT 0, last_error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
  ]);
}

function pakistanDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}

async function getAccessToken(connection, env) {
  const refreshToken = await decryptMetaToken({
    ciphertext: connection.refresh_token_ciphertext, iv: connection.refresh_token_iv
  }, env);
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-cache" },
    body: new URLSearchParams({
      client_id: String(env.GOOGLE_CLIENT_ID),
      client_secret: String(env.GOOGLE_CLIENT_SECRET),
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    }).toString(),
    signal: AbortSignal.timeout(15000)
  });
  const token = await response.json().catch(() => ({}));
  if (!response.ok || !token.access_token) {
    console.warn("YouTube Google token refresh rejected:", response.status, String(token.error || "unknown"), String(token.error_subtype || ""));
    if (token.error === "invalid_grant") {
      await env.DB.prepare("UPDATE youtube_social_connections SET connection_status='reauthorization_required',updated_at=CURRENT_TIMESTAMP WHERE id=1 AND connection_status='connected'").run();
    }
    throw new Error("Google access-token refresh failed. Reconnect YouTube and try again.");
  }
  return token.access_token;
}

function nextOffset(response) {
  const range = response.headers.get("Range") || "";
  const match = /^bytes=0-(\d+)$/.exec(range);
  return match ? Number(match[1]) + 1 : 0;
}

async function uploadChunk(uploadUrl, accessToken, bytes, offset, total, contentType) {
  const end = offset + bytes.byteLength - 1;
  return fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": contentType,
      "Content-Range": "bytes " + offset + "-" + end + "/" + total
    },
    body: bytes,
    redirect: "manual",
    signal: AbortSignal.timeout(45000)
  });
}

async function queryUploadOffset(uploadUrl, accessToken, total) {
  return fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Range": "bytes */" + total
    },
    redirect: "manual",
    signal: AbortSignal.timeout(15000)
  });
}

export async function handleYouTubeUpload(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/youtube/upload-private" || request.method !== "POST") return null;
  const serviceAuthorized = await isYouTubeVideoBuilderAuthorized(request, env);
  const session = serviceAuthorized ? null : await getSession(request, env);
  if (!serviceAuthorized && !ownerOnly(session)) return json({ ok: false, error: "Owner login required." }, 403);
  if (!serviceAuthorized && request.headers.get("Origin") !== BASE) return json({ ok: false, error: "Same-origin request required." }, 403);
  if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.META_TOKEN_ENCRYPTION_KEY) {
    return json({ ok: false, error: "YouTube upload credentials or database are not configured." }, 503);
  }
  await ensureUploadTables(env.DB);
  let form;
  try { form = await request.formData(); } catch { return json({ ok: false, error: "A multipart video upload is required." }, 400); }
  const postId = Number(form.get("post_id"));
  const video = form.get("video");
  if (!Number.isSafeInteger(postId) || postId < 1 || !video || typeof video.stream !== "function") {
    return json({ ok: false, error: "Choose a saved YouTube draft and a video file." }, 400);
  }
  if (!["video/mp4", "video/quicktime", "video/webm"].includes(video.type)) {
    return json({ ok: false, error: "Use an MP4, MOV or WebM video." }, 400);
  }
  if (video.size < 1 || video.size > MAX_VIDEO_BYTES) {
    return json({ ok: false, error: "Choose a non-empty video no larger than 64 MB." }, 400);
  }
  const post = await env.DB.prepare("SELECT s.id,s.platform,s.status,s.platform_post_id,s.media_status,s.caption,s.description,p.title AS product_title FROM social_posts s LEFT JOIN products p ON p.id=s.product_id WHERE s.id=?")
    .bind(postId).first();
  if (!post || post.platform !== "youtube" || post.status !== "draft") {
    return json({ ok: false, error: "A saved YouTube draft is required." }, 404);
  }
  if (serviceAuthorized) {
    const builderJob = await env.DB.prepare("SELECT status FROM youtube_video_builder_jobs WHERE post_id=?").bind(postId).first();
    if (builderJob?.status !== "building") return json({ ok: false, error: "This draft has not been claimed by the cloud video builder." }, 403);
  }
  if (post.platform_post_id && !String(post.platform_post_id).startsWith("uploading:")) {
    return json({ ok: false, error: "This draft already has a YouTube video. Duplicate upload is blocked." }, 409);
  }
  const connection = await env.DB.prepare("SELECT * FROM youtube_social_connections WHERE id=1 AND connection_status='connected'").first();
  if (!connection) return json({ ok: false, error: "Connect YouTube first." }, 409);
  if (!String(connection.granted_scopes || "").split(/\s+/).includes(SCOPE)) {
    return json({ ok: false, error: "The connected Google account did not grant youtube.upload. Reconnect YouTube." }, 403);
  }

  const fileBytes = await video.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", fileBytes));
  const videoHash = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  let uploadSession = await env.DB.prepare("SELECT * FROM youtube_upload_sessions WHERE post_id=?").bind(postId).first();
  let claimId;
  let uploadUrl;
  const lockToken = crypto.randomUUID();
  if (uploadSession) {
    if (Number(uploadSession.video_size) !== video.size || uploadSession.content_type !== video.type ||
        uploadSession.video_sha256 !== videoHash || uploadSession.claim_id !== post.platform_post_id) {
      return json({ ok: false, error: "This draft has an unfinished upload session for a different file. Do not replace it; check YouTube Studio first." }, 409);
    }
    const lock = await env.DB.prepare("UPDATE youtube_upload_sessions SET lock_token=?,lock_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE post_id=? AND (lock_expires_at IS NULL OR lock_expires_at<?)")
      .bind(lockToken, Date.now() + 15 * 60 * 1000, postId, Date.now()).run();
    if (!lock.meta?.changes) return json({ ok: false, error: "This YouTube upload is already running in another request. Wait a moment, then refresh." }, 409);
    claimId = uploadSession.claim_id;
  } else {
    if (post.platform_post_id) {
      // A previous attempt may have claimed this draft and reserved its daily slot,
      // then stopped before its encrypted resumable URL was saved. No video bytes
      // can have been transferred: the session row is written before the first PUT.
      // Recover only this explicit failed state, atomically, and reuse its quota slot.
      if (!String(post.platform_post_id).startsWith("uploading:") || !["upload_failed_needs_review","building_video"].includes(post.media_status)) {
        return json({ ok: false, error: "An upload was started but its resumable session is unavailable. Check YouTube Studio before retrying." }, 409);
      }
      const recovered = await env.DB.prepare("UPDATE social_posts SET media_status='uploading_to_youtube',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform='youtube' AND status='draft' AND platform_post_id=? AND media_status IN ('upload_failed_needs_review','building_video')")
        .bind(postId, post.platform_post_id).run();
      if (!recovered.meta?.changes) return json({ ok: false, error: "This unfinished YouTube upload is already being recovered. Wait and refresh." }, 409);
      claimId = post.platform_post_id;
    } else {
      claimId = "uploading:" + crypto.randomUUID();
      const claim = await env.DB.prepare("UPDATE social_posts SET platform_post_id=?,media_status='uploading_to_youtube',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform='youtube' AND status='draft' AND (platform_post_id IS NULL OR platform_post_id='')")
        .bind(claimId, postId).run();
      if (!claim.meta?.changes) return json({ ok: false, error: "This draft is already uploading or was uploaded. Refresh and check YouTube Studio." }, 409);

      const date = pakistanDate();
      // Reserve one daily slot for a new upload. Orphan recovery reuses its existing reservation.
      const reserve = await env.DB.prepare("INSERT INTO youtube_upload_usage(upload_date,uploads_count,quota_units_reserved) VALUES(?,1,1) ON CONFLICT(upload_date) DO UPDATE SET uploads_count=uploads_count+1,quota_units_reserved=quota_units_reserved+1,updated_at=CURRENT_TIMESTAMP WHERE uploads_count < ?").bind(date, MAX_DAILY_UPLOADS).run();
      if (!reserve.meta?.changes) {
        await env.DB.prepare("UPDATE social_posts SET platform_post_id=NULL,media_status='needs_video_asset',error='Daily safety limit reached; no upload was started.',updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform_post_id=?")
          .bind(postId, claimId).run();
        return json({ ok: false, error: "Daily YouTube safety limit reached (5 uploads). No upload was started; try again tomorrow." }, 429);
      }
    }
  }

  try {
    if (uploadSession) {
      uploadUrl = await decryptMetaToken({
        ciphertext: uploadSession.upload_url_ciphertext, iv: uploadSession.upload_url_iv
      }, env);
    }
    const accessToken = await getAccessToken(connection, env);
    if (!uploadSession) {
      const title = String(post.product_title || post.caption || "PakThai Tech PC Hardware Spotlight").replace(/\s+/g, " ").trim().slice(0, 100);
      const description = String(post.description || post.caption || "").slice(0, 5000);
      const metadata = {
        snippet: { title, description, categoryId: "22" },
        status: { privacyStatus: "private", selfDeclaredMadeForKids: false }
      };
      const init = await fetch(UPLOAD_INIT, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Length": String(video.size),
          "X-Upload-Content-Type": video.type
        },
        body: JSON.stringify(metadata),
        redirect: "manual",
        signal: AbortSignal.timeout(20000)
      });
      if (!init.ok) throw new Error("YouTube resumable upload could not start (HTTP " + init.status + ").");
      const location = init.headers.get("Location");
      if (!location) throw new Error("Google did not return a resumable upload location.");
      const parsed = new URL(location);
      if (parsed.protocol !== "https:" || parsed.hostname !== "www.googleapis.com" ||
          !parsed.pathname.startsWith("/upload/youtube/v3/videos")) {
        throw new Error("Google returned an unexpected resumable upload destination.");
      }
      uploadUrl = parsed.toString();
      const encryptedUrl = await encryptMetaToken(uploadUrl, env);
      await env.DB.prepare("INSERT INTO youtube_upload_sessions(post_id,upload_url_ciphertext,upload_url_iv,video_size,content_type,video_sha256,claim_id,lock_token,lock_expires_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(postId, encryptedUrl.ciphertext, encryptedUrl.iv, video.size, video.type, videoHash, claimId, lockToken, Date.now() + 15 * 60 * 1000).run();
    }

    let offset = 0;
    let completed = null;
    let noProgressRetries = 0;
    while (offset < video.size) {
      const chunk = fileBytes.slice(offset, Math.min(offset + CHUNK_BYTES, video.size));
      let response;
      try {
        response = await uploadChunk(uploadUrl, accessToken, chunk, offset, video.size, video.type);
      } catch (error) {
        response = await queryUploadOffset(uploadUrl, accessToken, video.size);
      }
      if (response.status === 308) {
        const serverOffset = nextOffset(response);
        if (serverOffset <= offset) {
          noProgressRetries++;
          if (noProgressRetries > 3) throw new Error("YouTube resumable upload made no progress. Retry with the same video to resume.");
          const probe = await queryUploadOffset(uploadUrl, accessToken, video.size);
          if (probe.status === 200 || probe.status === 201) completed = await probe.json().catch(() => ({}));
          else if (probe.status === 308) offset = nextOffset(probe);
          else throw new Error("YouTube resumable session could not confirm the uploaded byte range.");
        } else {
          noProgressRetries = 0;
          offset = serverOffset;
        }
        continue;
      }
      if (response.status === 200 || response.status === 201) {
        completed = await response.json().catch(() => ({}));
        break;
      }
      if (response.status >= 500) {
        const probe = await queryUploadOffset(uploadUrl, accessToken, video.size);
        if (probe.status === 200 || probe.status === 201) completed = await probe.json().catch(() => ({}));
        else if (probe.status === 308) {
          const serverOffset = nextOffset(probe);
          if (serverOffset <= offset) {
            noProgressRetries++;
            if (noProgressRetries > 3) throw new Error("YouTube upload is not progressing. Retry with the same video later.");
          } else noProgressRetries = 0;
          offset = serverOffset;
        } else throw new Error("YouTube upload is temporarily unavailable. Retry with the same video to resume.");
        continue;
      }
      throw new Error("YouTube video transfer failed (HTTP " + response.status + "). Retry with the same video to resume.");
    }
    if (!completed?.id) {
      const probe = await queryUploadOffset(uploadUrl, accessToken, video.size);
      if (probe.status === 200 || probe.status === 201) completed = await probe.json().catch(() => ({}));
    }
    if (!completed?.id) throw new Error("YouTube has not confirmed completion. Retry with the same video to resume.");

    const videoId = String(completed.id);
    const permalink = "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId);
    const finalized = await env.DB.prepare("UPDATE social_posts SET platform_post_id=?,permalink=?,media_status='uploaded_private',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft' AND platform_post_id=?")
      .bind(videoId, permalink, postId, claimId).run();
    if (!finalized.meta?.changes) throw new Error("YouTube accepted the private upload but the local draft could not be finalized. Check YouTube Studio.");
    await env.DB.prepare("DELETE FROM youtube_upload_sessions WHERE post_id=?").bind(postId).run();
    await env.DB.prepare("UPDATE youtube_video_builder_jobs SET status='uploaded_private',lease_until=0,retry_after=0,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE post_id=?")
      .bind(postId).run();
    return json({
      ok: true, status: "uploaded_private", video_id: videoId, permalink,
      privacy_status: "private",
      message: "Video uploaded to YouTube as PRIVATE. It is not public and was not scheduled. Review it in YouTube Studio."
    });
  } catch (error) {
    const message = String(error?.message || error).slice(0, 240);
    await env.DB.prepare("UPDATE social_posts SET error=?,media_status='upload_failed_needs_review',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft' AND platform_post_id=?")
      .bind(message, postId, claimId).run();
    await env.DB.prepare("UPDATE youtube_upload_sessions SET lock_token=NULL,lock_expires_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE post_id=? AND lock_token=?")
      .bind(postId, lockToken).run();
    await env.DB.prepare("UPDATE youtube_video_builder_jobs SET status='failed',lease_until=0,retry_after=?,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE post_id=?")
      .bind(Date.now() + 15 * 60 * 1000, message, postId).run();
    return json({ ok: false, error: message, status: "resume_available" }, 502);
  }
}
