import { getSession } from "./auth-session.js";
import { encryptMetaToken } from "./meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const REDIRECT_URI = BASE + "/oauth/threads/callback";
const threadsAppId = env => env.THREADS_APP_ID || env.META_APP_ID;
const threadsAppSecret = env => env.THREADS_APP_SECRET;
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
async function hash(value) { return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value)))); }
function ownerOnly(s) { return s?.role === "owner" && typeof s.nonce === "string" && s.nonce.length >= 16; }
function html(title,message) {
  const safe = String(message).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  return new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width'><title>"+title+"</title></head><body style='font:16px system-ui;max-width:650px;margin:50px auto;padding:20px'><h2>"+title+"</h2><p>"+safe+"</p><p>You may close this tab and return to PakThai Tech.</p></body></html>",{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
}
async function ensureTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS threads_oauth_states(state_hash TEXT PRIMARY KEY,owner_session_nonce TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS meta_social_connections(id INTEGER PRIMARY KEY AUTOINCREMENT,platform TEXT NOT NULL,external_account_id TEXT NOT NULL,external_account_label TEXT NOT NULL DEFAULT '',token_ciphertext TEXT NOT NULL,token_iv TEXT NOT NULL,token_key_version INTEGER NOT NULL DEFAULT 1,granted_scopes TEXT NOT NULL DEFAULT '',token_expires_at TEXT,connection_status TEXT NOT NULL DEFAULT 'connected',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(platform,external_account_id))`)
  ]);
}
async function exchangeCode(code,env) {
  const body = new URLSearchParams({client_id:threadsAppId(env),client_secret:threadsAppSecret(env),grant_type:"authorization_code",redirect_uri:REDIRECT_URI,code});
  const r = await fetch("https://graph.threads.net/oauth/access_token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body,signal:AbortSignal.timeout(12000)});
  const j = await r.json().catch(()=>({}));
  if (!r.ok || !j.access_token || !j.user_id) throw new Error(String(j.error_message||j.error_description||"Threads authorization-code exchange failed.").slice(0,220));
  return j;
}
async function longToken(token,env) {
  const u = new URL("https://graph.threads.net/access_token");
  u.search = new URLSearchParams({grant_type:"th_exchange_token",client_secret:threadsAppSecret(env),access_token:token}).toString();
  const r = await fetch(u,{signal:AbortSignal.timeout(12000)}); const j=await r.json().catch(()=>({}));
  if (!r.ok || !j.access_token) throw new Error(String(j.error_message||j.error_description||"Threads long-lived token exchange failed.").slice(0,220));
  return j;
}
export async function handleThreadsOAuth(request,env) {
  const url=new URL(request.url), path=url.pathname;
  if (!["/oauth/threads/start","/oauth/threads/callback","/api/threads/status"].includes(path)) return null;
  if (!env.DB) return new Response("Database unavailable.",{status:503});
  await ensureTables(env.DB);
  if (path==="/api/threads/status") {
    const s=await getSession(request,env); if(!ownerOnly(s)) return Response.json({ok:false,error:"Owner login required."},{status:403});
    const row=await env.DB.prepare("SELECT external_account_id,external_account_label,granted_scopes,token_expires_at,connection_status,updated_at FROM meta_social_connections WHERE platform='threads' ORDER BY updated_at DESC LIMIT 1").first();
    return Response.json({ok:true,connected:row?.connection_status==="connected",connection:row||null,app_configured:!!threadsAppId(env)&&!!threadsAppSecret(env),note:"Threads authorization is separate from Facebook and Instagram. No post is published by connecting."},{headers:{"cache-control":"no-store"}});
  }
  if(path.endsWith("/start")) {
    const s=await getSession(request,env); if(!ownerOnly(s)) return new Response("Owner login required.",{status:403});
    if(!threadsAppId(env)||!threadsAppSecret(env)) return new Response("Meta App ID and App Secret are not configured.",{status:503});
    try { await encryptMetaToken("threads-key-check",env); } catch(e) { return new Response(String(e.message||e),{status:503}); }
    const state=b64url(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare("INSERT INTO threads_oauth_states(state_hash,owner_session_nonce,expires_at) VALUES(?,?,?)").bind(await hash(state),s.nonce,Date.now()+600000).run();
    const p=new URLSearchParams({client_id:String(threadsAppId(env)),redirect_uri:REDIRECT_URI,scope:"threads_basic,threads_content_publish",response_type:"code",state});
    return Response.redirect("https://threads.net/oauth/authorize?"+p.toString(),302);
  }
  if(path.endsWith("/callback")) {
    const state=url.searchParams.get("state"),code=url.searchParams.get("code");
    if(url.searchParams.has("error")) return html("Threads authorization not completed",url.searchParams.get("error_description")||url.searchParams.get("error"));
    if(!state||!code||!threadsAppId(env)||!threadsAppSecret(env)) return html("Threads connection failed","Required OAuth response or Meta credentials are missing.");
    const h=await hash(state);
    const row=await env.DB.prepare("SELECT owner_session_nonce FROM threads_oauth_states WHERE state_hash=? AND expires_at>? AND used_at IS NULL").bind(h,Date.now()).first();
    if(!row?.owner_session_nonce) return html("Threads connection rejected","Security state is invalid, expired or already used. Start again from the Owner dashboard.");
    const used=await env.DB.prepare("UPDATE threads_oauth_states SET used_at=? WHERE state_hash=? AND used_at IS NULL AND expires_at>?").bind(Date.now(),h,Date.now()).run();
    if(!used.meta?.changes) return html("Threads connection rejected","Security state was already used. Start again from the Owner dashboard.");
    try {
      const short=await exchangeCode(code,env), token=await longToken(short.access_token,env);
      const profileUrl=new URL("https://graph.threads.net/v1.0/me");
      profileUrl.search=new URLSearchParams({fields:"id,username",access_token:token.access_token}).toString();
      const pr=await fetch(profileUrl,{signal:AbortSignal.timeout(12000)}), profile=await pr.json().catch(()=>({}));
      if(!pr.ok||!profile.id) throw new Error(String(profile.error?.message||"Threads account profile could not be verified.").slice(0,220));
      const encrypted=await encryptMetaToken(token.access_token,env);
      const expiry=token.expires_in?new Date(Date.now()+Number(token.expires_in)*1000).toISOString():null;
      await env.DB.prepare(`INSERT INTO meta_social_connections(platform,external_account_id,external_account_label,token_ciphertext,token_iv,token_key_version,granted_scopes,token_expires_at,connection_status,updated_at)
        VALUES('threads',?,?,?,?,?,'threads_basic,threads_content_publish',?,'connected',CURRENT_TIMESTAMP)
        ON CONFLICT(platform,external_account_id) DO UPDATE SET external_account_label=excluded.external_account_label,token_ciphertext=excluded.token_ciphertext,token_iv=excluded.token_iv,token_key_version=excluded.token_key_version,granted_scopes=excluded.granted_scopes,token_expires_at=excluded.token_expires_at,connection_status='connected',updated_at=CURRENT_TIMESTAMP`)
        .bind(String(profile.id),profile.username||"Threads account",encrypted.ciphertext,encrypted.iv,encrypted.version,expiry).run();
      return html("Threads connected","@"+String(profile.username||"account")+" connected securely. No post or advertisement was published.");
    } catch(e) { return html("Threads connection could not be verified",String(e.message||e).slice(0,260)); }
  }
  return new Response("Method not allowed.",{status:405});
}
