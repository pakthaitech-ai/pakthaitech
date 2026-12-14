import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { handleAuthRoute } from "./src/auth-session.js";
import { handleYouTubeOAuth } from "./src/youtube-oauth.js";
import { decryptMetaToken } from "./src/meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const EDIT_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const SCOPE = UPLOAD_SCOPE + " " + EDIT_SCOPE;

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
  await handleYouTubeOAuth(new Request(BASE + "/api/youtube/status"), env);
  return { sqlite, env };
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
async function start(env, cookie) {
  return handleYouTubeOAuth(new Request(BASE + "/oauth/youtube/start", { headers: { Cookie: cookie } }), env);
}

test("YouTube OAuth handler ignores unrelated routes", async () => {
  assert.equal(await handleYouTubeOAuth(new Request(BASE + "/owner"), {}), null);
});

test("YouTube status is Owner-only and never exposes credentials or refresh tokens", async () => {
  const { env, sqlite } = await setup();
  try {
    const denied = await handleYouTubeOAuth(new Request(BASE + "/api/youtube/status"), env);
    assert.equal(denied.status, 403);
    const cookie = await ownerCookie(env);
    const response = await handleYouTubeOAuth(new Request(BASE + "/api/youtube/status", { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.connected, false);
    assert.equal(body.upload_scope_granted, false);
    assert.equal(body.publishing_enabled, false);
    assert.equal(JSON.stringify(body).includes(env.GOOGLE_CLIENT_SECRET), false);
    assert.equal(JSON.stringify(body).includes(env.META_TOKEN_ENCRYPTION_KEY), false);
  } finally { sqlite.close(); }
});

test("YouTube OAuth start binds random one-time state to Owner session and requests upload and video-edit scopes", async () => {
  const { env, sqlite } = await setup();
  try {
    const denied = await handleYouTubeOAuth(new Request(BASE + "/oauth/youtube/start"), env);
    assert.equal(denied.status, 403);
    const cookie = await ownerCookie(env);
    const response = await start(env, cookie);
    assert.equal(response.status, 302);
    const location = new URL(response.headers.get("location"));
    assert.equal(location.origin, "https://accounts.google.com");
    assert.equal(location.pathname, "/o/oauth2/v2/auth");
    assert.equal(location.searchParams.get("client_id"), env.GOOGLE_CLIENT_ID);
    assert.equal(location.searchParams.get("scope"), SCOPE);
    assert.equal(location.searchParams.get("access_type"), "offline");
    assert.equal(location.searchParams.get("prompt"), "consent");
    assert.equal(location.searchParams.get("redirect_uri"), BASE + "/oauth/youtube/callback");
    const state = location.searchParams.get("state");
    assert.ok(state && state.length >= 40);
    const saved = await env.DB.prepare("SELECT state_hash,owner_session_nonce,used_at FROM youtube_oauth_states").first();
    assert.ok(saved.state_hash);
    assert.notEqual(saved.state_hash, state);
    assert.ok(saved.owner_session_nonce);
    assert.equal(saved.used_at, null);
  } finally { sqlite.close(); }
});

test("YouTube callback consumes state once and stores only an encrypted refresh token", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    const cookie = await ownerCookie(env);
    const auth = await start(env, cookie);
    const state = new URL(auth.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async (input, init = {}) => {
      calls++;
      assert.equal(String(input), "https://oauth2.googleapis.com/token");
      assert.equal(init.method, "POST");
      const form = new URLSearchParams(init.body);
      assert.equal(form.get("client_id"), env.GOOGLE_CLIENT_ID);
      assert.equal(form.get("client_secret"), env.GOOGLE_CLIENT_SECRET);
      assert.equal(form.get("redirect_uri"), BASE + "/oauth/youtube/callback");
      return Response.json({ access_token: "plain-access-token", refresh_token: "plain-refresh-token",
        scope: "openid " + SCOPE, expires_in: 3600, token_type: "Bearer" });
    };
    const callbackUrl = new URL(BASE + "/oauth/youtube/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "mock-google-code");
    const connected = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(connected.status, 200);
    assert.match(await connected.text(), /YouTube connected/);
    assert.equal(calls, 1);
    const row = await env.DB.prepare("SELECT * FROM youtube_social_connections WHERE id=1").first();
    assert.ok(row);
    assert.notEqual(row.refresh_token_ciphertext, "plain-refresh-token");
    assert.equal(await decryptMetaToken({ ciphertext: row.refresh_token_ciphertext, iv: row.refresh_token_iv }, env), "plain-refresh-token");
    assert.equal(row.granted_scopes, "openid " + SCOPE);
    assert.equal(row.connection_status, "connected");
    const replay = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(replay.status, 400);
    assert.match(await replay.text(), /invalid, expired or already used/);
    assert.equal(calls, 1);
    const cookieAgain = await ownerCookie(env);
    const status = await handleYouTubeOAuth(new Request(BASE + "/api/youtube/status", { headers: { Cookie: cookieAgain } }), env);
    const body = await status.json();
    assert.equal(body.connected, true);
    assert.equal(body.upload_scope_granted, true);
    assert.equal(body.edit_scope_granted, true);
    assert.equal(body.publishing_enabled, false);
    assert.equal(JSON.stringify(body).includes("plain-refresh-token"), false);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube callback rejects a grant missing youtube.upload and saves no connection", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    const cookie = await ownerCookie(env);
    const auth = await start(env, cookie);
    const state = new URL(auth.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async () => Response.json({ access_token: "access", refresh_token: "refresh",
      scope: "openid email", expires_in: 3600 });
    const callbackUrl = new URL(BASE + "/oauth/youtube/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "mock-code");
    const response = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(response.status, 502);
    assert.match(await response.text(), /must grant youtube.upload and youtube.force-ssl permissions/);
    const row = await env.DB.prepare("SELECT id FROM youtube_social_connections WHERE id=1").first();
    assert.equal(row, null);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube callback rejects a missing offline refresh token", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  try {
    const cookie = await ownerCookie(env);
    const auth = await start(env, cookie);
    const state = new URL(auth.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async () => Response.json({ access_token: "access", scope: "openid " + SCOPE, expires_in: 3600 });
    const callbackUrl = new URL(BASE + "/oauth/youtube/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("code", "mock-code");
    const response = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(response.status, 502);
    assert.match(await response.text(), /did not return an offline refresh token/);
    const row = await env.DB.prepare("SELECT id FROM youtube_social_connections WHERE id=1").first();
    assert.equal(row, null);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});

test("YouTube OAuth error response consumes its state and never calls token endpoint", async () => {
  const { env, sqlite } = await setup();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    const cookie = await ownerCookie(env);
    const auth = await start(env, cookie);
    const state = new URL(auth.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async () => { calls++; throw new Error("No token exchange expected"); };
    const callbackUrl = new URL(BASE + "/oauth/youtube/callback");
    callbackUrl.searchParams.set("state", state);
    callbackUrl.searchParams.set("error", "access_denied");
    callbackUrl.searchParams.set("error_description", "User denied access");
    const response = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /authorization not completed/);
    assert.equal(calls, 0);
    const replay = await handleYouTubeOAuth(new Request(callbackUrl), env);
    assert.equal(replay.status, 400);
  } finally { globalThis.fetch = originalFetch; sqlite.close(); }
});
