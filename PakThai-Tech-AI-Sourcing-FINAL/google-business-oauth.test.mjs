import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { handleAuthRoute } from "./src/auth-session.js";
import { handleGoogleBusinessOAuth } from "./src/google-business-oauth.js";
import { decryptMetaToken } from "./src/meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const SCOPE = "https://www.googleapis.com/auth/business.manage";

function d1(sqlite) {
  return {
    prepare(sql) {
      let values = [];
      const s = {
        sql,
        get values() { return values; },
        bind(...args) { values = args; return s; },
        async run() { const r = sqlite.prepare(sql).run(...values); return { meta: { changes: Number(r.changes) } }; },
        async first() { return sqlite.prepare(sql).get(...values) || null; },
        async all() { return { results: sqlite.prepare(sql).all(...values) }; }
      };
      return s;
    },
    async batch(items) { return items.map(s => sqlite.prepare(s.sql).run(...s.values)); }
  };
}

async function setup() {
  const sqlite = new DatabaseSync(":memory:");
  const env = {
    DB: d1(sqlite),
    OWNER_LOGIN_PASSWORD: "test-owner-password",
    SESSION_SIGNING_SECRET: "test-session-signing-secret-long-enough",
    GOOGLE_CLIENT_ID: "google-id",
    GOOGLE_CLIENT_SECRET: "google-secret",
    META_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64url")
  };
  await handleGoogleBusinessOAuth(new Request(BASE + "/api/google-business/status"), env);
  const login = await handleAuthRoute(new Request(BASE + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  return { sqlite, env, cookie: login.headers.get("set-cookie").split(";")[0] };
}

test("Google Business OAuth start is Owner-only and asks for offline business.manage consent", async () => {
  const { sqlite, env, cookie } = await setup();
  try {
    assert.equal((await handleGoogleBusinessOAuth(new Request(BASE + "/oauth/google-business/start"), env)).status, 403);
    const response = await handleGoogleBusinessOAuth(new Request(BASE + "/oauth/google-business/start", { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 302);
    const url = new URL(response.headers.get("location"));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("scope"), SCOPE);
    assert.equal(url.searchParams.get("access_type"), "offline");
    assert.equal(url.searchParams.get("redirect_uri"), BASE + "/oauth/google-business/callback");
  } finally { sqlite.close(); }
});

test("Google Business OAuth encrypts refresh token, discovers the account and location, and selects the PakThai profile", async () => {
  const { sqlite, env, cookie } = await setup();
  const original = globalThis.fetch;
  try {
    const start = await handleGoogleBusinessOAuth(new Request(BASE + "/oauth/google-business/start", { headers: { Cookie: cookie } }), env);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    let tokenCalls = 0;
    let accountCalls = 0;
    let locationCalls = 0;
    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") {
        tokenCalls++;
        const form = new URLSearchParams(init.body);
        if (form.get("grant_type") === "authorization_code") {
          assert.equal(form.get("redirect_uri"), BASE + "/oauth/google-business/callback");
          return Response.json({ access_token: "initial-access", refresh_token: "refresh", scope: SCOPE, expires_in: 3600 });
        }
        assert.equal(form.get("grant_type"), "refresh_token");
        return Response.json({ access_token: "refreshed-access", expires_in: 3600 });
      }
      if (url === "https://mybusinessaccountmanagement.googleapis.com/v1/accounts") {
        accountCalls++;
        return Response.json({ accounts: [{ name: "accounts/123", accountName: "PakThai TECH" }] });
      }
      if (url.startsWith("https://mybusinessbusinessinformation.googleapis.com/v1/accounts/")) {
        locationCalls++;
        return Response.json({ locations: [{ name: "locations/456", title: "PakThai TECH", websiteUri: "https://pakthai-tech-store.pages.dev/", metadata: { canOperateLocalPost: true } }] });
      }
      throw new Error("Unexpected Google API URL: " + url);
    };
    const callback = new URL(BASE + "/oauth/google-business/callback");
    callback.searchParams.set("state", state);
    callback.searchParams.set("code", "code");
    const response = await handleGoogleBusinessOAuth(new Request(callback), env);
    assert.match(await response.text(), /Google Business Profile connected/);
    assert.equal(tokenCalls, 2);
    assert.equal(accountCalls, 1);
    assert.equal(locationCalls, 1);
    const row = await env.DB.prepare("SELECT * FROM google_business_connections WHERE id=1").first();
    assert.equal(row.connection_status, "connected");
    assert.equal(row.accounts_count, 1);
    assert.notEqual(row.refresh_token_ciphertext, "refresh");
    assert.equal(await decryptMetaToken({ ciphertext: row.refresh_token_ciphertext, iv: row.refresh_token_iv }, env), "refresh");
    const selected = await env.DB.prepare("SELECT resource_name,selected,can_operate_local_post FROM google_business_locations WHERE resource_name='accounts/123/locations/456'").first();
    assert.equal(selected.selected, 1);
    assert.equal(selected.can_operate_local_post, 1);
  } finally { globalThis.fetch = original; sqlite.close(); }
});

test("Google Business OAuth stores consent but marks API project access pending on provider denial", async () => {
  const { sqlite, env, cookie } = await setup();
  const original = globalThis.fetch;
  try {
    const start = await handleGoogleBusinessOAuth(new Request(BASE + "/oauth/google-business/start", { headers: { Cookie: cookie } }), env);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === "https://oauth2.googleapis.com/token") {
        const form = new URLSearchParams(init.body);
        return Response.json(form.get("grant_type") === "authorization_code"
          ? { access_token: "initial", refresh_token: "refresh", scope: SCOPE }
          : { access_token: "refreshed" });
      }
      return Response.json({ error: { message: "Project is not approved" } }, { status: 403 });
    };
    const callback = new URL(BASE + "/oauth/google-business/callback");
    callback.searchParams.set("state", state);
    callback.searchParams.set("code", "code");
    const response = await handleGoogleBusinessOAuth(new Request(callback), env);
    assert.match(await response.text(), /API approval still needed/);
    const row = await env.DB.prepare("SELECT connection_status,api_error FROM google_business_connections WHERE id=1").first();
    assert.equal(row.connection_status, "api_access_pending");
    assert.match(row.api_error, /not approved/);
  } finally { globalThis.fetch = original; sqlite.close(); }
});
