import { getSession } from "./auth-session.js";

const API_VERSION = "v27.0";
const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const enc = new TextEncoder();

function json(data, status = 200) {
  return Response.json(data, { status, headers: {
    "Cache-Control": "no-store", "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  }});
}
function b64url(bytes) {
  let raw = ""; for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64(value) {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/").replace(/=/g, "") + "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function sha(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}
async function encryptionKey(env) {
  const raw = String(env.META_TOKEN_ENCRYPTION_KEY || "");
  if (!raw) throw new Error("META_TOKEN_ENCRYPTION_KEY is not configured.");
  let bytes;
  try { bytes = fromB64(raw); } catch { throw new Error("META_TOKEN_ENCRYPTION_KEY must be base64 for exactly 32 random bytes."); }
  if (bytes.length !== 32) throw new Error("META_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptMetaToken(token, env, iv = crypto.getRandomValues(new Uint8Array(12))) {
  const key = await encryptionKey(env);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(String(token)));
  return { ciphertext: b64url(new Uint8Array(ciphertext)), iv: b64url(iv), version: 1 };
}
export async function decryptMetaToken(record, env) {
  const key = await encryptionKey(env);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(record.iv) }, key, fromB64(record.ciphertext));
  return new TextDecoder().decode(clear);
}
function redirectUri(kind) {
  return BASE + (kind === "facebook" ? "/oauth/meta/facebook/callback" : "/oauth/meta/instagram/callback");
}
function ownerOnly(session) { return session?.role === "owner" && typeof session.nonce === "string" && session.nonce.length >= 16; }
function safeError(data, fallback) {
  return String(data?.error?.message || data?.error_description || data?.error || fallback).slice(0, 240);
}
async function graphGet(path, token) {
  const url = new URL("https://graph.facebook.com/" + API_VERSION + "/" + path);
  const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(safeError(data, "Meta Graph API request failed."));
  return data;
}
async function saveConnection(db, env, platform, accountId, label, token, scopes, expiresAt) {
  const encrypted = await encryptMetaToken(token, env);
  await db.prepare(`INSERT INTO meta_social_connections(platform,external_account_id,external_account_label,token_ciphertext,token_iv,token_key_version,granted_scopes,token_expires_at,connection_status,updated_at)
    VALUES(?,?,?,?,?,? ,?,?, 'connected',CURRENT_TIMESTAMP)
    ON CONFLICT(platform,external_account_id) DO UPDATE SET external_account_label=excluded.external_account_label,
    token_ciphertext=excluded.token_ciphertext,token_iv=excluded.token_iv,token_key_version=excluded.token_key_version,
    granted_scopes=excluded.granted_scopes,token_expires_at=excluded.token_expires_at,connection_status='connected',updated_at=CURRENT_TIMESTAMP`)
    .bind(platform, String(accountId), String(label || platform), encrypted.ciphertext, encrypted.iv, encrypted.version,
      Array.isArray(scopes) ? scopes.join(",") : String(scopes || ""), expiresAt || null).run();
}
async function ensureMetaTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS meta_oauth_states(
      state_hash TEXT PRIMARY KEY, provider TEXT NOT NULL, owner_session_nonce TEXT NOT NULL,
      expires_at INTEGER NOT NULL, used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS meta_social_connections(
      id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, external_account_id TEXT NOT NULL,
      external_account_label TEXT NOT NULL DEFAULT '', token_ciphertext TEXT NOT NULL, token_iv TEXT NOT NULL,
      token_key_version INTEGER NOT NULL DEFAULT 1, granted_scopes TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(platform,external_account_id)
    )`)
  ]);
}
async function createState(db, provider, nonce) {
  const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = b64url(await sha(state));
  await db.prepare("INSERT INTO meta_oauth_states(state_hash,provider,owner_session_nonce,expires_at) VALUES(?,?,?,?)")
    .bind(hash, provider, nonce, Date.now() + 10 * 60 * 1000).run();
  await db.prepare("DELETE FROM meta_oauth_states WHERE expires_at<=?").bind(Date.now()).run();
  return state;
}
async function consumeState(db, state, provider) {
  if (!state || state.length > 200) return null;
  const hash = b64url(await sha(state));
  const row = await db.prepare("SELECT owner_session_nonce FROM meta_oauth_states WHERE state_hash=? AND provider=? AND expires_at>? AND used_at IS NULL")
    .bind(hash, provider, Date.now()).first();
  if (!row?.owner_session_nonce) return null;
  const update = await db.prepare("UPDATE meta_oauth_states SET used_at=? WHERE state_hash=? AND provider=? AND used_at IS NULL AND expires_at>?")
    .bind(Date.now(), hash, provider, Date.now()).run();
  return update.meta?.changes ? row : null;
}
async function exchangeFacebookCode(code, env, uri) {
  const url = new URL("https://graph.facebook.com/" + API_VERSION + "/oauth/access_token");
  url.search = new URLSearchParams({ client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET,
    redirect_uri: uri, code }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error(safeError(data, "Meta authorization-code exchange failed."));
  return data;
}
async function exchangeLongLivedFacebookToken(shortToken, env) {
  const url = new URL("https://graph.facebook.com/" + API_VERSION + "/oauth/access_token");
  url.search = new URLSearchParams({ client_id:env.META_APP_ID, client_secret:env.META_APP_SECRET,
    grant_type:"fb_exchange_token", fb_exchange_token:shortToken }).toString();
  const response = await fetch(url, { signal:AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error(safeError(data, "Meta long-lived token exchange failed."));
  return data;
}
function htmlMessage(title, message) {
  const safe = String(message).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  return new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width'><title>" + title +
    "</title></head><body style='font:16px system-ui;max-width:650px;margin:50px auto;padding:20px'><h2>" + title +
    "</h2><p>" + safe + "</p><p>You may close this tab and return to PakThai Tech.</p></body></html>", {
      headers: { "content-type":"text/html; charset=utf-8", "cache-control":"no-store",
        "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY" }
    });
}

export async function handleMetaOAuth(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const routes = ["/oauth/meta/facebook/start", "/oauth/meta/facebook/callback",
    "/oauth/meta/instagram/start", "/oauth/meta/instagram/callback", "/api/meta-social/status"];
  if (!routes.includes(path)) return null;
  if (!env.DB) return path.startsWith("/api/") ? json({ok:false,error:"Database unavailable."},503) : new Response("Database unavailable.",{status:503});

  if (path === "/api/meta-social/status" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return json({ok:false,error:"Owner login required."},403);
    await ensureMetaTables(env.DB);
    const rows = await env.DB.prepare("SELECT platform,external_account_id,external_account_label,granted_scopes,token_expires_at,connection_status,updated_at FROM meta_social_connections ORDER BY platform,external_account_label").all();
    return json({ok:true,organic_only:true,paid_ads_enabled:false,connections:rows.results||[],
      setup:{app_id_configured:!!env.META_APP_ID,app_secret_configured:!!env.META_APP_SECRET,
        encryption_key_configured:!!env.META_TOKEN_ENCRYPTION_KEY,instagram_login_configuration_configured:!!env.META_LOGIN_CONFIG_ID},
      publishing_enabled:false,note:"OAuth connections are stored encrypted. Publishing remains separately locked until account permissions and media publishing tests pass."});
  }

  if (path.endsWith("/start") && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return new Response("Owner login required.",{status:403,headers:{"cache-control":"no-store"}});
    await ensureMetaTables(env.DB);
    if (!env.META_APP_ID || !env.META_APP_SECRET) return new Response("Meta App ID and App Secret must first be saved as Cloudflare Worker secrets.",{status:503});
    try { await encryptionKey(env); } catch (error) { return new Response(String(error.message || error),{status:503,headers:{"cache-control":"no-store"}}); }
    const provider = path.includes("/facebook/") ? "facebook" : "instagram";
    if (provider === "instagram" && !env.META_LOGIN_CONFIG_ID) {
      return new Response("Instagram Unified Login configuration ID is not configured yet. Create the compatible configuration in the existing Meta app, then save META_LOGIN_CONFIG_ID in Cloudflare.",{status:503});
    }
    const state = await createState(env.DB, provider, session.nonce);
    const params = new URLSearchParams({ client_id: String(env.META_APP_ID), redirect_uri: redirectUri(provider),
      response_type:"code", state });
    if (provider === "facebook") params.set("scope","pages_show_list,pages_read_engagement,pages_manage_posts");
    else {
      params.set("config_id", String(env.META_LOGIN_CONFIG_ID));
      params.set("override_default_response_type","true");
    }
    return Response.redirect("https://www.facebook.com/" + API_VERSION + "/dialog/oauth?" + params.toString(), 302);
  }

  if (path.endsWith("/callback") && request.method === "GET") {
    await ensureMetaTables(env.DB);
    const provider = path.includes("/facebook/") ? "facebook" : "instagram";
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    if (url.searchParams.has("error")) return htmlMessage("Meta authorization not completed", url.searchParams.get("error_description") || url.searchParams.get("error"));
    if (!code || !state || !env.META_APP_ID || !env.META_APP_SECRET) return htmlMessage("Meta connection failed","Required OAuth response or Cloudflare credentials are missing.");
    const saved = await consumeState(env.DB, state, provider);
    if (!saved) return htmlMessage("Meta connection rejected","The one-time security state is invalid, expired or already used. Start the connection again from the Owner dashboard.");
    try {
      const codeToken = await exchangeFacebookCode(code, env, redirectUri(provider));
      const tokenData = provider === "facebook" ? await exchangeLongLivedFacebookToken(codeToken.access_token, env) : codeToken;
      const accessToken = tokenData.access_token;
      const scopes = provider === "facebook" ? ["pages_show_list","pages_read_engagement","pages_manage_posts"] :
        ["instagram_basic","instagram_content_publish"];
      if (provider === "facebook") {
        const user = await graphGet("me?fields=id,name", accessToken);
        const pages = await graphGet("me/accounts?fields=id,name,access_token,tasks", accessToken);
        const items = Array.isArray(pages.data) ? pages.data : [];
        if (!items.length) throw new Error("Meta login succeeded, but no Facebook Pages were returned for this profile.");
        let savedCount = 0;
        for (const page of items) {
          if (!page.id || !page.access_token) continue;
          await saveConnection(env.DB, env, "facebook", page.id, page.name || "Facebook Page", page.access_token, scopes, null);
          savedCount++;
        }
        if (!savedCount) throw new Error("Meta returned Pages but no usable Page access token.");
        const expiry = tokenData.expires_in ? new Date(Date.now()+Number(tokenData.expires_in)*1000).toISOString() : null;
        await saveConnection(env.DB, env, "facebook_user", user.id, user.name || "Facebook user", accessToken, scopes, expiry);
        return htmlMessage("Facebook connected", savedCount + " Facebook Page connection(s) saved securely. No post or advertisement was published.");
      }
      const accounts = await graphGet("me/assigned_instagram_accounts?fields=id,username", accessToken);
      const instagramAccounts = Array.isArray(accounts.data) ? accounts.data : [];
      if (!instagramAccounts.length) throw new Error("Unified Login succeeded, but Meta did not return an Instagram account assigned to this system-user configuration. Check the selected Instagram asset and publishing permissions in the configuration.");
      for (const account of instagramAccounts) {
        if (!account.id) continue;
        await saveConnection(env.DB, env, "instagram", account.id, account.username ? "@" + account.username : "Instagram professional account", accessToken, scopes, null);
      }
      return htmlMessage("Instagram connected", instagramAccounts.length + " Instagram account(s) assigned to the Unified Login configuration were saved with encrypted tokens. No post or advertisement was published.");
    } catch (error) {
      return htmlMessage("Meta connection could not be verified", String(error?.message || error).slice(0,300));
    }
  }
  return new Response("Method not allowed.",{status:405});
}
