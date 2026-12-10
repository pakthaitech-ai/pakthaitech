import { createDailySocialDrafts, pakistanDateParts } from "./social-publishing.js";

const SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const json = (body, status = 200) => Response.json(body, {
  status, headers: { "cache-control": "no-store", "pragma": "no-cache" }
});

let githubJwksCache = { fetchedAt: 0, keys: [] };

function decodeBase64Url(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

function decodeJwtJson(segment) {
  try { return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment))); }
  catch { return null; }
}

async function githubSigningKey(kid) {
  const now = Date.now();
  if (!githubJwksCache.keys.length || now - githubJwksCache.fetchedAt > 6 * 60 * 60 * 1000) {
    const response = await fetch("https://token.actions.githubusercontent.com/.well-known/jwks", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error("GitHub Actions signing keys could not be verified.");
    const body = await response.json().catch(() => null);
    if (!Array.isArray(body?.keys) || !body.keys.length) throw new Error("GitHub Actions signing keys are invalid.");
    githubJwksCache = { fetchedAt: now, keys: body.keys };
  }
  return githubJwksCache.keys.find(key => key.kid === kid && key.kty === "RSA" && key.alg === "RS256" && key.use === "sig") || null;
}

async function verifyGitHubActionsOidcToken(token) {
  const reject = reason => {
    console.warn("YouTube builder OIDC rejected:", reason);
    return false;
  };
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return reject("malformed_token");
    const header = decodeJwtJson(parts[0]);
    const claims = decodeJwtJson(parts[1]);
    if (header?.alg !== "RS256" || !header.kid || !claims) return reject("invalid_header_or_claims");
    const now = Math.floor(Date.now() / 1000);
    const expected = {
      iss: "https://token.actions.githubusercontent.com",
      aud: "pakthai-youtube-video-builder",
      repository_owner: "pakthaitech-ai",
      repository: "pakthaitech-ai/pakthaitech",
      ref: "refs/heads/main",
      workflow_ref: "pakthaitech-ai/pakthaitech/.github/workflows/youtube-video-builder.yml@refs/heads/main"
    };
    const mismatches = Object.keys(expected).filter(key => claims[key] !== expected[key]);
    if (mismatches.length) return reject("claim_mismatch:" + mismatches.join(","));
    // GitHub now issues immutable subjects for new, renamed or transferred repositories.
    // Accept only the exact legacy subject or the exact repo/owner-ID-bound form,
    // while independently pinning repository, owner, ref and workflow_ref above.
    const legacySubject = "repo:pakthaitech-ai/pakthaitech:ref:refs/heads/main";
    const ownerId = String(claims.repository_owner_id || "");
    const repositoryId = String(claims.repository_id || "");
    const immutableSubject = /^\d+$/.test(ownerId) && /^\d+$/.test(repositoryId)
      ? `repo:pakthaitech-ai@${ownerId}/pakthaitech@${repositoryId}:ref:refs/heads/main`
      : "";
    if (claims.sub !== legacySubject && claims.sub !== immutableSubject) return reject("claim_mismatch:sub");
    if (!["schedule", "workflow_dispatch", "push"].includes(claims.event_name)) return reject("event_name_mismatch");
    if (!Number.isFinite(Number(claims.exp)) || Number(claims.exp) <= now ||
        (claims.nbf && Number(claims.nbf) > now + 30) ||
        !Number.isFinite(Number(claims.iat)) || Number(claims.iat) > now + 30 || now - Number(claims.iat) > 600) return reject("token_time_invalid");
    let jwk;
    try { jwk = await githubSigningKey(header.kid); }
    catch { return reject("github_jwks_unavailable"); }
    if (!jwk) return reject("github_signing_key_not_found");
    const key = await crypto.subtle.importKey("jwk", jwk, {
      name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"
    }, false, ["verify"]);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, decodeBase64Url(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1])
    );
    return valid ? true : reject("signature_invalid");
  } catch {
    return reject("verification_exception");
  }
}

export async function isYouTubeVideoBuilderAuthorized(request, env) {
  if (env.YOUTUBE_VIDEO_BUILDER_ENABLED !== undefined &&
      String(env.YOUTUBE_VIDEO_BUILDER_ENABLED).toLowerCase() !== "true") return false;
  const expected = String(env.YOUTUBE_VIDEO_BUILDER_TOKEN || "");
  const supplied = String(request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (expected.length >= 32 && supplied.length === expected.length) {
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
    if (difference === 0) return true;
  }
  return await verifyGitHubActionsOidcToken(supplied);
}

async function ensureBuilderTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS youtube_video_builder_jobs(
    post_id INTEGER PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'pending',
    attempt_count INTEGER NOT NULL DEFAULT 0,
    lease_until INTEGER NOT NULL DEFAULT 0,
    retry_after INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}

function safeImageUrl(value) {
  try {
    const raw = String(value || "").trim();
    // Shopify catalog feeds commonly store CDN URLs as protocol-relative paths.
    // Normalize only that exact form to HTTPS; keep the strict host/path allowlist.
    const normalized = raw.startsWith("//") ? "https:" + raw : raw;
    const url = new URL(normalized);
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "cdn.shopify.com" || url.username || url.password || !url.pathname.startsWith("/s/files/")) return "";
    return url.href;
  } catch { return ""; }
}

export async function handleYouTubeVideoBuilder(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/youtube/video-builder/")) return null;
  if (!["/api/youtube/video-builder/claim", "/api/youtube/video-builder/fail"].includes(path)) return null;
  if (request.method !== "POST") return json({ ok: false, error: "POST required." }, 405);
  if (!(await isYouTubeVideoBuilderAuthorized(request, env))) return json({ ok: false, error: "Video-builder service authorization failed." }, 401);
  if (!env.DB) return json({ ok: false, error: "Database unavailable." }, 503);

  await ensureBuilderTables(env.DB);
  const connection = await env.DB.prepare("SELECT granted_scopes,connection_status FROM youtube_social_connections WHERE id=1").first();
  if (connection?.connection_status !== "connected" || !String(connection.granted_scopes || "").split(/\s+/).includes(SCOPE)) {
    return json({ ok: false, error: "YouTube is not connected with the required youtube.upload permission." }, 409);
  }

  if (path.endsWith("/fail")) {
    const body = await request.json().catch(() => null);
    const postId = Number(body?.post_id);
    const message = String(body?.error || "Video rendering failed.").slice(0, 240);
    if (!Number.isSafeInteger(postId) || postId < 1) return json({ ok: false, error: "A valid post_id is required." }, 400);
    await env.DB.prepare("UPDATE youtube_video_builder_jobs SET status='failed',lease_until=0,retry_after=?,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE post_id=? AND status='building'")
      .bind(Date.now() + 15 * 60 * 1000, message, postId).run();
    await env.DB.prepare("UPDATE social_posts SET media_status=CASE WHEN platform_post_id LIKE 'uploading:%' THEN 'upload_failed_needs_review' ELSE 'video_build_failed' END,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform='youtube' AND status='draft'")
      .bind(message, postId).run();
    return json({ ok: true, post_id: postId, status: "failed" });
  }

  // If the normal Cloudflare daily draft Cron missed a run, this cloud job
  // creates today's idempotent batch before claiming the five YouTube videos.
  await createDailySocialDrafts(env.DB, new Date(), env.AI);
  const { date } = pakistanDateParts();
  const drafts = await env.DB.prepare(`SELECT s.id,s.caption,s.description,s.video_script,s.post_date,s.slot_index,
      p.title,p.category,p.image_url,p.handle,p.available
    FROM social_posts s JOIN products p ON p.id=s.product_id
    WHERE s.post_date=? AND s.platform='youtube' AND s.status='draft'
      AND ((s.platform_post_id IS NULL OR s.platform_post_id='') OR (s.platform_post_id LIKE 'uploading:%' AND s.media_status IN ('upload_failed_needs_review','uploading_to_youtube')))
      AND s.media_status IN ('needs_video_asset','video_build_failed','building_video','upload_failed_needs_review','uploading_to_youtube')
    ORDER BY s.slot_index ASC LIMIT 5`).bind(date).all();

  const now = Date.now();
  const leaseUntil = now + 30 * 60 * 1000;
  const claimed = [];
  for (const draft of drafts.results || []) {
    const imageUrl = safeImageUrl(draft.image_url);
    if (!imageUrl) {
      await env.DB.prepare(`INSERT INTO youtube_video_builder_jobs(post_id,status,attempt_count,retry_after,last_error)
        VALUES(?,'failed',3,?,'No safe HTTPS catalog product image is available.')
        ON CONFLICT(post_id) DO UPDATE SET status='failed',lease_until=0,retry_after=excluded.retry_after,
          last_error=excluded.last_error,updated_at=CURRENT_TIMESTAMP`)
        .bind(draft.id, now + 24 * 60 * 60 * 1000).run();
      await env.DB.prepare("UPDATE social_posts SET media_status='video_build_failed',error='No safe HTTPS catalog product image is available.',updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(draft.id).run();
      continue;
    }
    await env.DB.prepare("INSERT OR IGNORE INTO youtube_video_builder_jobs(post_id,status) VALUES(?,'pending')")
      .bind(draft.id).run();
    const lock = await env.DB.prepare(`UPDATE youtube_video_builder_jobs
      SET status='building',attempt_count=attempt_count+1,lease_until=?,last_error=NULL,updated_at=CURRENT_TIMESTAMP
      WHERE post_id=? AND (status='pending' OR (status='failed' AND attempt_count<3 AND retry_after<=?) OR (status='building' AND lease_until<=?))`)
      .bind(leaseUntil, draft.id, now, now).run();
    if (!lock.meta?.changes) continue;
    await env.DB.prepare("UPDATE social_posts SET media_status='building_video',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'")
      .bind(draft.id).run();
    claimed.push({
      post_id: Number(draft.id),
      title: String(draft.title || draft.caption || "PakThai Tech product").slice(0, 100),
      category: String(draft.category || "").slice(0, 80),
      image_url: imageUrl,
      caption: String(draft.caption || "").slice(0, 1000),
      description: String(draft.description || "").slice(0, 5000),
      video_script: String(draft.video_script || "").slice(0, 1200),
      product_url: draft.handle ? "https://pakthai-tech-store.pages.dev/products/" + encodeURIComponent(String(draft.handle)) : "https://pakthai-tech-store.pages.dev/",
      post_date: draft.post_date,
      slot_index: Number(draft.slot_index || 1)
    });
  }
  return json({
    ok: true, date, claimed: claimed.length, max_daily_videos: 5,
    jobs: claimed,
    message: claimed.length ? "Today's catalog-backed YouTube video jobs are claimed." : "No eligible YouTube video jobs are waiting."
  });
}
