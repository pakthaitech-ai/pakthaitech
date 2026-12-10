import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { handleAuthRoute } from "./src/auth-session.js";
import { handleYouTubeUpload } from "./src/youtube-upload.js";
import { encryptMetaToken, decryptMetaToken } from "./src/meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const SCOPE = "https://www.googleapis.com/auth/youtube.upload";

function d1(sqlite) {
  return {
    prepare(sql) {
      let values = [];
      const statement = {
        sql,
        get values() { return values; },
        bind(...args) { values = args; return statement; },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid || 0) } };
        },
        async first() { return sqlite.prepare(sql).get(...values) || null; },
        async all() { return { results: sqlite.prepare(sql).all(...values) }; }
      };
      return statement;
    },
    async batch(statements) {
      return statements.map(statement => sqlite.prepare(statement.sql).run(...statement.values));
    }
  };
}

async function setup() {
  const sqlite = new DatabaseSync(":memory:");
  const env = {
    DB: d1(sqlite),
    OWNER_LOGIN_PASSWORD: "test-owner-password-only",
    SESSION_SIGNING_SECRET: "test-session-signing-secret-that-is-long-enough",
    GOOGLE_CLIENT_ID: "test-google-client-id",
    GOOGLE_CLIENT_SECRET: "test-google-client-secret",
    META_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64url")
  };
  sqlite.exec(`CREATE TABLE products(id INTEGER PRIMARY KEY,title TEXT NOT NULL);
  INSERT INTO products(id,title) VALUES(1,'PakThai Catalog Product');
  CREATE TABLE social_posts(
    id INTEGER PRIMARY KEY, product_id INTEGER, platform TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
    platform_post_id TEXT, caption TEXT, description TEXT, media_status TEXT DEFAULT 'needs_video_asset',
    permalink TEXT, error TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  sqlite.prepare("INSERT INTO social_posts(id,product_id,platform,status,caption,description) VALUES(1,1,'youtube','draft','PakThai Tech PC Spotlight','Catalog-backed product video.')").run();
  const encrypted = await encryptMetaToken("test-refresh-token", env);
  await env.DB.prepare(`CREATE TABLE youtube_social_connections(
    id INTEGER PRIMARY KEY CHECK(id=1), refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL,
    granted_scopes TEXT NOT NULL DEFAULT '', access_token_expires_at TEXT,
    connection_status TEXT NOT NULL DEFAULT 'connected', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await env.DB.prepare("INSERT INTO youtube_social_connections(id,refresh_token_ciphertext,refresh_token_iv,granted_scopes,connection_status) VALUES(1,?,?,?,'connected')")
    .bind(encrypted.ciphertext, encrypted.iv, SCOPE).run();
  const login = await handleAuthRoute(new Request(BASE + "/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  return { sqlite, env, cookie, DB: env.DB };
}

function uploadRequest(env, cookie, { size = 1_683_748, type = "video/mp4", postId = 1 } = {}) {
  const form = new FormData();
  form.set("post_id", String(postId));
  form.set("video", new Blob([new Uint8Array(size)], { type }), "pakthai-video.mp4");
  return handleYouTubeUpload(new Request(BASE + "/api/youtube/upload-private", {
    method: "POST", headers: { Cookie: cookie, Origin: BASE }, body: form
  }), env);
}

test("YouTube upload endpoint rejects unauthenticated users and foreign origins", async () => {
  const { env, sqlite } = await setup();
  try {
    const denied = await handleYouTubeUpload(new Request(BASE + "/api/youtube/upload-private", { method: "POST" }), env);
    assert.equal(denied.status, 403);
    const cookie = await (async () => {
      const r = await handleAuthRoute(new Request(BASE + "/api/auth/login", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
      }), env);
      return r.headers.get("set-cookie").split(";")[0];
    })();
    const form = new FormData();
    form.set("post_id", "1");
    form.set("video", new Blob([new Uint8Array(5 * 1024 * 1024)], { type: "video/mp4" }), "x.mp4");
    const foreign = await handleYouTubeUpload(new Request(BASE + "/api/youtube/upload-private", {
      method: "POST", headers: { Cookie: cookie, Origin: "https://evil.example" }, body: form
    }), env);
    assert.equal(foreign.status, 403);
  } finally { sqlite.close(); }
});

test("YouTube upload refuses missing upload scope before contacting Google", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    await DB.prepare("UPDATE youtube_social_connections SET granted_scopes='openid' WHERE id=1").run();
    globalThis.fetch = async () => { calls++; throw new Error("Google must not be called"); };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 403);
    assert.match((await response.json()).error, /did not grant youtube.upload/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube upload initializes resumable private session, sends chunks and records the private video", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body: init.body, redirect: init.redirect });
      if (url === "https://oauth2.googleapis.com/token") {
        const form = new URLSearchParams(init.body);
        assert.equal(form.get("refresh_token"), "test-refresh-token");
        return Response.json({ access_token: "short-lived-access-token", expires_in: 3600 });
      }
      if (url.includes("upload_id=private-session")) {
        assert.equal(init.method, "PUT");
        assert.ok(init.headers["Content-Range"]);
        return Response.json({ id: "yt-private-123" }, { status: 201 });
      }
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        const metadata = JSON.parse(init.body);
        assert.equal(metadata.status.privacyStatus, "private");
        assert.equal(metadata.status.selfDeclaredMadeForKids, false);
        assert.equal(metadata.snippet.title, "PakThai Catalog Product");
        return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=private-session" } });
      }
      throw new Error("Unexpected Google request " + url);
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 200, JSON.stringify({ body: await response.clone().json(), calls: calls.map(c => ({ url: c.url, method: c.method, headers: c.headers, body: String(c.body).slice(0,120) })) }));
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.privacy_status, "private");
    assert.equal(body.video_id, "yt-private-123");
    assert.match(body.message, /PRIVATE/);
    const post = await DB.prepare("SELECT platform_post_id,media_status,permalink,status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, "yt-private-123");
    assert.equal(post.media_status, "uploaded_private");
    assert.equal(post.status, "draft");
    assert.equal(post.permalink, "https://www.youtube.com/watch?v=yt-private-123");
    assert.equal(calls.length, 3);
    assert.ok(calls.filter(c => c.url.includes("googleapis.com/upload/youtube/v3/videos")).every(c => c.redirect === "manual"));
    const session = await DB.prepare("SELECT post_id FROM youtube_upload_sessions WHERE post_id=1").first();
    assert.equal(session, null);
    const usage = await DB.prepare("SELECT uploads_count,quota_units_reserved FROM youtube_upload_usage").first();
    assert.equal(usage.uploads_count, 1);
    assert.equal(usage.quota_units_reserved, 1);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube upload recovers an orphaned failed claim without reserving a second daily slot", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    await DB.prepare("UPDATE social_posts SET platform_post_id='uploading:orphaned-claim',media_status='building_video' WHERE id=1").run();
    await DB.prepare("CREATE TABLE youtube_upload_usage(upload_date TEXT PRIMARY KEY,uploads_count INTEGER NOT NULL DEFAULT 0,quota_units_reserved INTEGER NOT NULL DEFAULT 0,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
    await DB.prepare("INSERT INTO youtube_upload_usage(upload_date,uploads_count,quota_units_reserved) VALUES('2026-12-10',1,1)").run();
    let initCalls = 0;
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "access", expires_in: 3600 });
      if (url.includes("upload_id=recovered-session")) {
        assert.equal(init.method, "PUT");
        return Response.json({ id: "yt-recovered-789" }, { status: 201 });
      }
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        initCalls++;
        const metadata = JSON.parse(init.body);
        assert.equal(metadata.status.privacyStatus, "private");
        return new Response(null, { status: 200, headers: {
          Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=recovered-session"
        } });
      }
      throw new Error("Unexpected Google request " + url);
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
    const result = await response.json();
    assert.equal(result.video_id, "yt-recovered-789");
    assert.equal(result.privacy_status, "private");
    assert.equal(initCalls, 1);
    const usage = await DB.prepare("SELECT uploads_count,quota_units_reserved FROM youtube_upload_usage WHERE upload_date='2026-12-10'").first();
    assert.equal(usage.uploads_count, 1);
    assert.equal(usage.quota_units_reserved, 1);
    const post = await DB.prepare("SELECT platform_post_id,media_status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, "yt-recovered-789");
    assert.equal(post.media_status, "uploaded_private");
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});
test("Google invalid_grant marks the YouTube connection for reauthorization", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async input => {
      if (String(input) === "https://oauth2.googleapis.com/token") {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      throw new Error("Upload must not start after invalid_grant");
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 502);
    const connection = await DB.prepare("SELECT connection_status FROM youtube_social_connections WHERE id=1").first();
    assert.equal(connection.connection_status, "reauthorization_required");
    const post = await DB.prepare("SELECT media_status,platform_post_id FROM social_posts WHERE id=1").first();
    assert.equal(post.media_status, "upload_failed_needs_review");
    assert.match(post.platform_post_id, /^uploading:/);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube upload blocks duplicate uploads after success without contacting Google", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    await DB.prepare("UPDATE social_posts SET platform_post_id='existing-video-id',media_status='uploaded_private' WHERE id=1").run();
    globalThis.fetch = async () => { calls++; throw new Error("Duplicate must not call Google"); };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 409);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube upload enforces the daily safety cap before creating an upload session", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    await DB.prepare("CREATE TABLE youtube_upload_usage(upload_date TEXT PRIMARY KEY,uploads_count INTEGER NOT NULL DEFAULT 0,quota_units_reserved INTEGER NOT NULL DEFAULT 0,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    await DB.prepare("INSERT INTO youtube_upload_usage(upload_date,uploads_count,quota_units_reserved) VALUES(?,5,5)").bind(today).run();
    globalThis.fetch = async () => { calls++; throw new Error("Quota cap should stop before Google"); };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 429);
    assert.equal(calls, 0);
    const post = await DB.prepare("SELECT platform_post_id FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, null);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("Encrypted resumable upload URL is stored for a retry and never stored in plaintext", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "access", expires_in: 3600 });
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=secret-session" } });
      }
      if (url.includes("upload_id=secret-session")) throw new Error("Simulated connection drop");
      throw new Error("Unexpected request " + url);
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 502);
    const row = await DB.prepare("SELECT upload_url_ciphertext,upload_url_iv,video_size,claim_id FROM youtube_upload_sessions WHERE post_id=1").first();
    assert.ok(row);
    assert.notEqual(row.upload_url_ciphertext, "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=secret-session");
    assert.equal(await decryptMetaToken({ ciphertext: row.upload_url_ciphertext, iv: row.upload_url_iv }, env),
      "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=secret-session");
    const post = await DB.prepare("SELECT platform_post_id,media_status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, row.claim_id);
    assert.equal(post.media_status, "upload_failed_needs_review");
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube resumable upload can resume a saved session with the same video without a second insert", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let initCalls = 0;
  let uploadCalls = 0;
  let failFirstAttempt = true;
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "access", expires_in: 3600 });
      if (url.includes("upload_id=resume-session")) {
        if (init.headers["Content-Range"]?.startsWith("bytes */")) {
          if (failFirstAttempt) throw new Error("Simulated outage during resume probe");
          return new Response(null, { status: 308, headers: { Range: "bytes=0-1023" } });
        }
        uploadCalls++;
        if (failFirstAttempt) throw new Error("Simulated interrupted video transfer");
        return Response.json({ id: "yt-resumed-456" }, { status: 201 });
      }
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        initCalls++;
        return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=resume-session" } });
      }
      throw new Error("Unexpected Google request " + url);
    };
    const first = await uploadRequest(env, cookie);
    assert.equal(first.status, 502);
    const saved = await DB.prepare("SELECT post_id,video_sha256 FROM youtube_upload_sessions WHERE post_id=1").first();
    assert.ok(saved.video_sha256);
    failFirstAttempt = false;
    const second = await uploadRequest(env, cookie);
    assert.equal(second.status, 200, JSON.stringify(await second.clone().json()));
    const body = await second.json();
    assert.equal(body.video_id, "yt-resumed-456");
    assert.equal(initCalls, 1, "retry must reuse the existing Google resumable session");
    assert.equal(uploadCalls, 2, "one interrupted attempt and one successful resume are expected");
    const post = await DB.prepare("SELECT platform_post_id,media_status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, "yt-resumed-456");
    assert.equal(post.media_status, "uploaded_private");
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube resumable session lock rejects a concurrent resume request", async () => {
  const { env, sqlite, cookie, DB } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "access" });
      if (url.includes("upload_id=lock-session")) throw new Error("Simulated network outage");
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=lock-session" } });
      }
      throw new Error("Unexpected request " + url);
    };
    const first = await uploadRequest(env, cookie);
    assert.equal(first.status, 502);
    await DB.prepare("UPDATE youtube_upload_sessions SET lock_token='other-active-request',lock_expires_at=? WHERE post_id=1")
      .bind(Date.now() + 60_000).run();
    let calls = 0;
    globalThis.fetch = async () => { calls++; throw new Error("Concurrent request must not call Google"); };
    const second = await uploadRequest(env, cookie);
    assert.equal(second.status, 409);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});


test("YouTube video-builder service uploads PRIVATE without an Owner browser session", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  env.YOUTUBE_VIDEO_BUILDER_TOKEN = "test-youtube-video-builder-token-0123456789abcdef";
  await DB.prepare("CREATE TABLE youtube_video_builder_jobs(post_id INTEGER PRIMARY KEY,status TEXT NOT NULL,attempt_count INTEGER NOT NULL DEFAULT 0,lease_until INTEGER NOT NULL DEFAULT 0,retry_after INTEGER NOT NULL DEFAULT 0,last_error TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  await DB.prepare("INSERT INTO youtube_video_builder_jobs(post_id,status) VALUES(1,'building')").run();
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") {
        return Response.json({ access_token: "service-access-token", expires_in: 3600 });
      }
      if (url.includes("upload_id=service-private-session")) {
        assert.equal(init.method, "PUT");
        return Response.json({ id: "yt-service-private-789" }, { status: 201 });
      }
      if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?")) {
        const metadata = JSON.parse(init.body);
        assert.equal(metadata.status.privacyStatus, "private");
        return new Response(null, { status: 200, headers: {
          Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=service-private-session"
        } });
      }
      throw new Error("Unexpected Google request " + url);
    };
    const form = new FormData();
    form.set("post_id", "1");
    form.set("video", new Blob([new Uint8Array(1024)], { type: "video/mp4" }), "cloud-builder.mp4");
    const response = await handleYouTubeUpload(new Request(BASE + "/api/youtube/upload-private", {
      method: "POST", headers: { Authorization: "Bearer " + env.YOUTUBE_VIDEO_BUILDER_TOKEN }, body: form
    }), env);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.privacy_status, "private");
    assert.equal(result.video_id, "yt-service-private-789");
    const post = await DB.prepare("SELECT media_status,permalink FROM social_posts WHERE id=1").first();
    assert.equal(post.media_status, "uploaded_private");
    assert.equal(post.permalink, "https://www.youtube.com/watch?v=yt-service-private-789");
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});
