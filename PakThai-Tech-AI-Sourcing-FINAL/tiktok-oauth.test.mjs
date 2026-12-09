import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { handleAuthRoute } from "./src/auth-session.js";
import { handleTikTokOAuth } from "./src/tiktok-oauth.js";
import { encryptMetaToken, decryptMetaToken } from "./src/meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";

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
  const DB = d1(sqlite);
  const env = {
    DB,
    OWNER_LOGIN_PASSWORD: "test-owner-password-only",
    SESSION_SIGNING_SECRET: "test-session-signing-secret-that-is-long-enough",
    TIKTOK_CLIENT_KEY: "test-client-key",
    TIKTOK_CLIENT_SECRET: "test-client-secret",
    TIKTOK_SANDBOX_CLIENT_KEY: "test-sandbox-client-key",
    TIKTOK_SANDBOX_CLIENT_SECRET: "test-sandbox-client-secret",
    META_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64url")
  };
  await handleTikTokOAuth(new Request(BASE + "/api/tiktok/status", { headers: { Cookie: "" } }), env);
  sqlite.exec(`CREATE TABLE social_posts (
    id INTEGER PRIMARY KEY, platform TEXT NOT NULL, status TEXT NOT NULL,
    platform_post_id TEXT, media_status TEXT, error TEXT, updated_at TEXT
  )`);
  return { sqlite, DB, env };
}

async function ownerCookie(env) {
  const response = await handleAuthRoute(new Request(BASE + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";")[0];
}

async function addPost(DB, id = 1) {
  await DB.prepare("INSERT INTO social_posts(id,platform,status,media_status) VALUES(?,?,?,?)")
    .bind(id, "tiktok", "draft", "needs_video_asset").run();
}

async function addConnection(env, { scopes = "user.info.basic,video.upload", expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString() } = {}) {
  const access = await encryptMetaToken("mock-access-token", env);
  const refresh = await encryptMetaToken("mock-refresh-token", env);
  await env.DB.prepare(`INSERT INTO tiktok_social_connections(
    open_id,display_name,avatar_url,access_token_ciphertext,access_token_iv,
    refresh_token_ciphertext,refresh_token_iv,granted_scopes,access_token_expires_at,
    refresh_token_expires_at,connection_status
  ) VALUES(?,?,?,?,?,?,?,?,?,?,'connected')`)
    .bind("open-test", "PakThai Test", "", access.ciphertext, access.iv, refresh.ciphertext, refresh.iv,
      scopes, expiresAt, new Date(Date.now() + 30 * 86400 * 1000).toISOString()).run();
}

async function addSandboxConnection(env, { scopes = "user.info.basic,video.upload", expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString() } = {}) {
  const access = await encryptMetaToken("sandbox-mock-access", env);
  const refresh = await encryptMetaToken("sandbox-mock-refresh", env);
  await env.DB.prepare(`INSERT INTO tiktok_sandbox_social_connections(
    open_id,display_name,avatar_url,access_token_ciphertext,access_token_iv,
    refresh_token_ciphertext,refresh_token_iv,granted_scopes,access_token_expires_at,
    refresh_token_expires_at,connection_status
  ) VALUES(?,?,?,?,?,?,?,?,?,?,'connected')`)
    .bind("sandbox-open-test", "Sandbox Test", "", access.ciphertext, access.iv, refresh.ciphertext, refresh.iv,
      scopes, expiresAt, new Date(Date.now() + 30 * 86400 * 1000).toISOString()).run();
}

async function uploadRequest(env, cookie, postId = 1, { origin = BASE, type = "video/mp4", size = 1_683_748 } = {}) {
  const form = new FormData();
  form.set("post_id", String(postId));
  form.set("video", new Blob([new Uint8Array(size)], { type }), "pakthai-test.mp4");
  return handleTikTokOAuth(new Request(BASE + "/api/tiktok/upload-draft", {
    method: "POST", headers: { Cookie: cookie, Origin: origin }, body: form
  }), env);
}

test("TikTok status is Owner-only and never returns credentials or token values", async () => {
  const { env, sqlite } = await setup();
  try {
    const denied = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/status"), env);
    assert.equal(denied.status, 403);
    const cookie = await ownerCookie(env);
    const response = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/status", { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.client_key_configured, true);
    assert.equal(body.client_secret_configured, true);
    assert.equal(body.direct_post_enabled, false);
    assert.equal(JSON.stringify(body).includes(env.TIKTOK_CLIENT_SECRET), false);
  } finally { sqlite.close(); }
});

test("TikTok OAuth start binds a random state to the Owner session and requests only approved scopes", async () => {
  const { env, sqlite } = await setup();
  try {
    const denied = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/start"), env);
    assert.equal(denied.status, 403);
    const cookie = await ownerCookie(env);
    const response = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/start", { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 302);
    const location = new URL(response.headers.get("location"));
    assert.equal(location.origin, "https://www.tiktok.com");
    assert.equal(location.pathname, "/v2/auth/authorize/");
    assert.equal(location.searchParams.get("client_key"), env.TIKTOK_CLIENT_KEY);
    assert.equal(location.searchParams.get("scope"), "user.info.basic,video.upload");
    assert.equal(location.searchParams.get("redirect_uri"), BASE + "/oauth/tiktok/callback");
    const state = location.searchParams.get("state");
    assert.ok(state && state.length >= 40);
    const stored = await env.DB.prepare("SELECT state_hash,owner_session_nonce,used_at FROM tiktok_oauth_states").first();
    assert.ok(stored.state_hash);
    assert.notEqual(stored.state_hash, state);
    assert.equal(stored.used_at, null);
  } finally { sqlite.close(); }
});

test("TikTok Sandbox OAuth refuses hidden control characters in configured credentials", async () => {
  const { env, sqlite } = await setup();
  try {
    env.TIKTOK_SANDBOX_CLIENT_KEY = "\u0016" + env.TIKTOK_SANDBOX_CLIENT_KEY;
    const cookie = await ownerCookie(env);
    const response = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/sandbox/start", { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 503);
    assert.match(await response.text(), /hidden control characters/);
  } finally { sqlite.close(); }
});
test("TikTok Sandbox OAuth uses its own credentials, callback, state and encrypted connection table", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    const cookie = await ownerCookie(env);
    const start = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/sandbox/start", { headers: { Cookie: cookie } }), env);
    assert.equal(start.status, 302);
    const location = new URL(start.headers.get("location"));
    assert.equal(location.searchParams.get("client_key"), env.TIKTOK_SANDBOX_CLIENT_KEY);
    assert.equal(location.searchParams.get("redirect_uri"), BASE + "/oauth/tiktok/sandbox/callback");
    assert.equal(location.searchParams.get("scope"), "user.info.basic,video.upload");
    const state = location.searchParams.get("state");
    assert.ok(state && state.length >= 40);
    assert.equal(Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM tiktok_sandbox_oauth_states").first()).n), 1);
    assert.equal(Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM tiktok_oauth_states").first()).n), 0);

    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://open.tiktokapis.com/v2/oauth/token/") {
        const body = new URLSearchParams(init.body);
        assert.equal(body.get("client_key"), env.TIKTOK_SANDBOX_CLIENT_KEY);
        assert.equal(body.get("client_secret"), env.TIKTOK_SANDBOX_CLIENT_SECRET);
        assert.equal(body.get("redirect_uri"), BASE + "/oauth/tiktok/sandbox/callback");
        return Response.json({ access_token: "sandbox-access", refresh_token: "sandbox-refresh",
          scope: "user.info.basic,video.upload", expires_in: 3600, refresh_expires_in: 86400 });
      }
      if (url.startsWith("https://open.tiktokapis.com/v2/user/info/")) {
        return Response.json({ data: { user: { open_id: "sandbox-open-id", display_name: "Sandbox user", avatar_url: "" } }, error: { code: "ok" } });
      }
      throw new Error("Unexpected TikTok endpoint " + url);
    };
    const callbackUrl = new URL(BASE + "/oauth/tiktok/sandbox/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "sandbox-mock-code");
    const connected = await handleTikTokOAuth(new Request(callbackUrl, { headers: { Cookie: cookie } }), env);
    assert.match(await connected.text(), /TikTok connected/);
    assert.equal(Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM tiktok_sandbox_social_connections").first()).n), 1);
    assert.equal(Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM tiktok_social_connections").first()).n), 0);

    const status = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/sandbox/status", { headers: { Cookie: cookie } }), env);
    const body = await status.json();
    assert.equal(body.environment, "sandbox");
    assert.equal(body.draft_upload_available, true);
    assert.equal(body.direct_post_enabled, false);
    assert.equal(JSON.stringify(body).includes(env.TIKTOK_SANDBOX_CLIENT_SECRET), false);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok Sandbox upload creates only an Inbox draft and keeps Production social tables untouched", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    const cookie = await ownerCookie(env);
    await handleTikTokOAuth(new Request(BASE + "/api/tiktok/sandbox/status"), env); // Initialize isolated Sandbox tables.
    await addSandboxConnection(env);
    const denied = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/sandbox/upload-draft", { method: "POST" }), env);
    assert.equal(denied.status, 403);
    const badOriginForm = new FormData();
    badOriginForm.set("request_id", "request-invalid-origin-001");
    badOriginForm.set("video", new Blob([new Uint8Array(5 * 1024 * 1024)], {type:"video/mp4"}), "sandbox-test.mp4");
    const badOrigin = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/sandbox/upload-draft", {
      method:"POST", headers:{Cookie:cookie, Origin:"https://evil.example"}, body:badOriginForm
    }), env);
    assert.equal(badOrigin.status, 403);

    globalThis.fetch = async (input, init = {}) => {
      const url = String(input); calls.push({url, method:init.method||"GET"});
      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        assert.match(init.headers.Authorization, /^Bearer sandbox-mock-access$/);
        assert.deepEqual(JSON.parse(init.body).source_info, {source:"FILE_UPLOAD",video_size:1683748,chunk_size:1683748,total_chunk_count:1});
        return Response.json({error:{code:"ok"},data:{upload_url:"https://open-upload.tiktokapis.com/upload/sandbox-test",publish_id:"sandbox-inbox-draft-001"}});
      }
      if (url === "https://open-upload.tiktokapis.com/upload/sandbox-test") {
        assert.equal(init.method,"PUT");
        assert.equal(init.redirect,"error");
        return new Response(null,{status:200});
      }
      throw new Error("Unexpected TikTok Sandbox URL " + url);
    };
    const form = new FormData();
    form.set("request_id", "request-sandbox-upload-001");
    form.set("video", new Blob([new Uint8Array(1683748)], {type:"video/mp4"}), "sandbox-test.mp4");
    const response = await handleTikTokOAuth(new Request(BASE + "/api/tiktok/sandbox/upload-draft", {
      method:"POST", headers:{Cookie:cookie, Origin:BASE}, body:form
    }), env);
    assert.equal(response.status,200);
    const body = await response.json();
    assert.equal(body.status,"uploaded_to_inbox");
    assert.match(body.message,/Nothing was published automatically/);
    assert.equal(calls.length,2);
    const uploaded = await DB.prepare("SELECT open_id,publish_id,upload_status FROM tiktok_sandbox_uploads WHERE request_id=?").bind("request-sandbox-upload-001").first();
    assert.equal(uploaded.open_id,"sandbox-open-test");
    assert.equal(uploaded.publish_id,"sandbox-inbox-draft-001");
    assert.equal(uploaded.upload_status,"uploaded_to_inbox");
    assert.equal(Number((await DB.prepare("SELECT COUNT(*) AS n FROM social_posts").first()).n),0);
    assert.equal(Number((await DB.prepare("SELECT COUNT(*) AS n FROM tiktok_social_connections").first()).n),0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok callback rejects a different Owner session without consuming state or calling TikTok", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    const firstCookie = await ownerCookie(env);
    const secondCookie = await ownerCookie(env);
    const start = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/start", { headers: { Cookie: firstCookie } }), env);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async () => { fetchCalls++; throw new Error("Fetch must not occur for a session mismatch"); };
    const callbackUrl = new URL(BASE + "/oauth/tiktok/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "mock-code");
    const rejected = await handleTikTokOAuth(new Request(callbackUrl, { headers: { Cookie: secondCookie } }), env);
    assert.match(await rejected.text(), /Owner session that started this authorization is no longer valid/);
    const stored = await env.DB.prepare("SELECT used_at FROM tiktok_oauth_states").first();
    assert.equal(stored.used_at, null);
    assert.equal(fetchCalls, 0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok callback consumes state once, encrypts tokens, and never publishes", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    const cookie = await ownerCookie(env);
    const start = await handleTikTokOAuth(new Request(BASE + "/oauth/tiktok/start", { headers: { Cookie: cookie } }), env);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async input => {
      fetchCalls++;
      const url = String(input);
      if (url === "https://open.tiktokapis.com/v2/oauth/token/") {
        return Response.json({ access_token: "plain-access-secret", refresh_token: "plain-refresh-secret",
          scope: "user.info.basic,video.upload", expires_in: 3600, refresh_expires_in: 86400 });
      }
      if (url.startsWith("https://open.tiktokapis.com/v2/user/info/")) {
        return Response.json({ data: { user: { open_id: "open-callback", display_name: "PakThai", avatar_url: "" } }, error: { code: "ok" } });
      }
      throw new Error("Unexpected URL " + url);
    };
    const callbackUrl = new URL(BASE + "/oauth/tiktok/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "mock-code");
    const connected = await handleTikTokOAuth(new Request(callbackUrl, { headers: { Cookie: cookie } }), env);
    assert.match(await connected.text(), /TikTok connected/);
    assert.equal(fetchCalls, 2);
    const row = await env.DB.prepare("SELECT * FROM tiktok_social_connections WHERE open_id=?").bind("open-callback").first();
    assert.ok(row);
    assert.notEqual(row.access_token_ciphertext, "plain-access-secret");
    assert.notEqual(row.refresh_token_ciphertext, "plain-refresh-secret");
    assert.equal(await decryptMetaToken({ ciphertext: row.access_token_ciphertext, iv: row.access_token_iv }, env), "plain-access-secret");
    assert.equal(await decryptMetaToken({ ciphertext: row.refresh_token_ciphertext, iv: row.refresh_token_iv }, env), "plain-refresh-secret");
    const second = await handleTikTokOAuth(new Request(callbackUrl, { headers: { Cookie: cookie } }), env);
    assert.match(await second.text(), /invalid, expired or already used/);
    assert.equal(fetchCalls, 2);
    const posts = await env.DB.prepare("SELECT COUNT(*) AS n FROM social_posts").first();
    assert.equal(Number(posts.n), 0);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok upload rejects a connected account without video.upload before any provider request", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    const cookie = await ownerCookie(env);
    await addPost(DB);
    await addConnection(env, { scopes: "user.info.basic" });
    globalThis.fetch = async () => { fetchCalls++; throw new Error("Provider must not be called without video.upload"); };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 403);
    assert.match((await response.json()).error, /did not grant video.upload/);
    assert.equal(fetchCalls, 0);
    const post = await DB.prepare("SELECT platform_post_id,media_status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, null);
    assert.equal(post.media_status, "needs_video_asset");
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok refreshes an expired token and uploads only to Inbox as a draft", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    const cookie = await ownerCookie(env);
    await addPost(DB);
    await addConnection(env, { expiresAt: new Date(Date.now() - 60_000).toISOString() });
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input); calls.push({ url, method: init.method || "GET", headers: init.headers || {} });
      if (url === "https://open.tiktokapis.com/v2/oauth/token/") {
        return Response.json({ access_token: "refreshed-access", refresh_token: "refreshed-refresh", expires_in: 7200, refresh_expires_in: 86400 });
      }
      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        assert.match(init.headers.Authorization, /^Bearer refreshed-access$/);
        return Response.json({ error: { code: "ok" }, data: {
          upload_url: "https://open-upload.tiktokapis.com/upload/test",
          publish_id: "inbox-draft-123"
        } });
      }
      if (url === "https://open-upload.tiktokapis.com/upload/test") {
        assert.equal(init.method, "PUT");
        assert.equal(init.redirect, "error");
        return new Response(null, { status: 200 });
      }
      throw new Error("Unexpected TikTok URL " + url);
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.status, "uploaded_to_tiktok");
    assert.match(body.message, /Nothing was published automatically/);
    assert.equal(calls.length, 3);
    const post = await DB.prepare("SELECT platform_post_id,media_status,status FROM social_posts WHERE id=1").first();
    assert.equal(post.platform_post_id, "inbox-draft-123");
    assert.equal(post.media_status, "uploaded_to_tiktok");
    assert.equal(post.status, "draft");
    const connection = await DB.prepare("SELECT access_token_ciphertext,access_token_iv FROM tiktok_social_connections WHERE open_id='open-test'").first();
    assert.equal(await decryptMetaToken({ ciphertext: connection.access_token_ciphertext, iv: connection.access_token_iv }, env), "refreshed-access");
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok rejects an unexpected upload host and never transfers the video to it", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    const cookie = await ownerCookie(env);
    await addPost(DB);
    await addConnection(env);
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input); calls.push({ url, method: init.method || "GET" });
      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        return Response.json({ error: { code: "ok" }, data: {
          upload_url: "https://evil.example.test/collect",
          publish_id: "unexpected"
        } });
      }
      throw new Error("Unexpected network call " + url);
    };
    const response = await uploadRequest(env, cookie);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /unexpected upload destination/);
    assert.equal(calls.length, 1);
    const post = await DB.prepare("SELECT platform_post_id,status,media_status,error FROM social_posts WHERE id=1").first();
    assert.match(post.platform_post_id, /^uploading:/);
    assert.equal(post.status, "draft");
    assert.equal(post.media_status, "upload_failed_needs_review");
    assert.match(post.error, /unexpected upload destination/);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok refuses a sequential duplicate Inbox upload after the first upload is recorded", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let initCalls = 0;
  try {
    const cookie = await ownerCookie(env);
    await addPost(DB);
    await addConnection(env);
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        initCalls++;
        return Response.json({ error: { code: "ok" }, data: {
          upload_url: "https://open-upload.tiktokapis.com/upload/once",
          publish_id: "inbox-draft-once"
        } });
      }
      if (url === "https://open-upload.tiktokapis.com/upload/once") return new Response(null, { status: 200 });
      throw new Error("Unexpected network call " + url);
    };
    const first = await uploadRequest(env, cookie);
    assert.equal(first.status, 200);
    const second = await uploadRequest(env, cookie);
    assert.equal(second.status, 409);
    assert.equal(initCalls, 1);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("TikTok concurrent upload requests cannot both claim the same draft", async () => {
  const { env, sqlite, DB } = await setup();
  const originalFetch = globalThis.fetch;
  let initCalls = 0;
  let releaseInit;
  const initGate = new Promise(resolve => { releaseInit = resolve; });
  const fallbackRelease = setTimeout(releaseInit, 50);
  try {
    const cookie = await ownerCookie(env);
    await addPost(DB);
    await addConnection(env);
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        initCalls++;
        if (initCalls === 2) releaseInit();
        await initGate;
        return Response.json({ error: { code: "ok" }, data: {
          upload_url: "https://open-upload.tiktokapis.com/upload/concurrent",
          publish_id: "inbox-concurrent"
        } });
      }
      if (url === "https://open-upload.tiktokapis.com/upload/concurrent") return new Response(null, { status: 200 });
      throw new Error("Unexpected network call " + url);
    };
    const [first, second] = await Promise.all([
      uploadRequest(env, cookie),
      uploadRequest(env, cookie)
    ]);
    const statuses = [first.status, second.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
    assert.equal(initCalls, 1, "only one provider upload may be initialized for the draft");
  } finally { clearTimeout(fallbackRelease); globalThis.fetch = originalFetch; sqlite.close(); }
});

