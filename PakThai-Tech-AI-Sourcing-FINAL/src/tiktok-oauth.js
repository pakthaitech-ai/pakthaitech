import { getSession } from "./auth-session.js";
import { encryptMetaToken, decryptMetaToken } from "./meta-oauth.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const REDIRECT_URI = BASE + "/oauth/tiktok/callback";
const enc = new TextEncoder();

function html(title, message) {
  const safe = String(message).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  return new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width'><title>" + title +
    "</title></head><body style='font:16px system-ui;max-width:650px;margin:50px auto;padding:20px'><h2>" + title +
    "</h2><p>" + safe + "</p><p>You may close this tab and return to PakThai Tech.</p></body></html>", {
      headers: { "content-type":"text/html; charset=utf-8", "cache-control":"no-store",
        "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY" }
    });
}
function b64url(bytes) {
  let raw = ""; for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function hash(value) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value))));
}
async function ensureTables(db, sandbox = false) {
  const prefix = sandbox ? "tiktok_sandbox_" : "tiktok_";
  const statements = [
    db.prepare(`CREATE TABLE IF NOT EXISTS ${prefix}oauth_states(
      state_hash TEXT PRIMARY KEY, owner_session_nonce TEXT NOT NULL, expires_at INTEGER NOT NULL,
      used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ${prefix}social_connections(
      id INTEGER PRIMARY KEY AUTOINCREMENT, open_id TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '', access_token_ciphertext TEXT NOT NULL, access_token_iv TEXT NOT NULL,
      refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL, granted_scopes TEXT NOT NULL DEFAULT '',
      access_token_expires_at TEXT, refresh_token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
  ];
  if (sandbox) statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS tiktok_sandbox_uploads(
    request_id TEXT PRIMARY KEY, open_id TEXT NOT NULL, publish_id TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL, byte_size INTEGER NOT NULL, upload_status TEXT NOT NULL,
    error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`));
  await db.batch(statements);
}
function ownerOnly(s) { return s?.role === "owner" && typeof s.nonce === "string" && s.nonce.length >= 16; }
function sandboxDemoPage() {
  const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PakThai TikTok Sandbox</title>
  <style>body{font:16px system-ui;max-width:760px;margin:32px auto;padding:20px;background:#101820;color:#f1f5f9}a,button{background:#20c5c5;color:#101820;border:0;border-radius:8px;padding:10px 14px;font-weight:700;text-decoration:none;cursor:pointer}input{display:block;margin:12px 0}section{border:1px solid #39505d;border-radius:12px;padding:18px;margin:18px 0}.muted{color:#bdc9d1}#status{white-space:pre-wrap}</style></head><body>
  <h1>PakThai Tech TikTok Sandbox</h1><p class="muted">Sandbox Login Kit and Content Posting API test. Uploads go to TikTok Inbox as drafts. This page has no publish action; review and publish only inside TikTok.</p>
  <section><h2>1. Login Kit</h2><p id="account">Checking Sandbox connectionâ€¦</p><a href="/oauth/tiktok/sandbox/start">Connect target account with TikTok</a></section>
  <section><h2>2. Content Posting API</h2><p class="muted">Select a test video (MP4, MOV or WebM, up to 64 MB). Videos under 5 MB are sent as one complete chunk. The upload is sent to the Sandbox account's Inbox as a draft.</p>
  <form id="upload"><input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required><button type="submit">Upload to Sandbox Inbox as draft</button></form><p id="status" role="status"></p></section>
  <p><a href="/social-publishing">Back to Social Publishing</a></p><script>
  const account=document.getElementById('account');const status=document.getElementById('status');
  fetch('/api/tiktok/sandbox/status',{cache:'no-store'}).then(r=>r.json()).then(j=>{if(!j.ok){account.textContent=j.error||'Sandbox status unavailable';return;}const c=j.connections.find(x=>x.connection_status==='connected');account.textContent=c?'Connected: '+(c.display_name||c.open_id)+' Â· scopes: '+c.granted_scopes:'No Sandbox account connected';}).catch(()=>{account.textContent='Could not check Sandbox status';});
  document.getElementById('upload').addEventListener('submit',async e=>{e.preventDefault();const file=e.currentTarget.elements.video.files[0];if(!file)return;if(!confirm('Upload '+file.name+' to the TikTok Sandbox account as an Inbox draft? Nothing will be published.'))return;const data=new FormData();data.set('video',file,file.name);data.set('request_id',crypto.randomUUID());status.textContent='Uploading Sandbox draftâ€¦';try{const r=await fetch('/api/tiktok/sandbox/upload-draft',{method:'POST',body:data});const j=await r.json();status.textContent=j.ok?j.message:'Sandbox upload failed: '+(j.error||'unknown');}catch(error){status.textContent='Sandbox upload failed: '+error.message;}});
  </script></body></html>`;
  return new Response(page, {headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
}

export async function handleTikTokOAuth(request, env) {
  const url = new URL(request.url);
  const sandbox = url.pathname.startsWith("/oauth/tiktok/sandbox/") || url.pathname.startsWith("/api/tiktok/sandbox/") || url.pathname === "/tiktok-sandbox";
  const routes = ["/oauth/tiktok/start", "/oauth/tiktok/callback", "/api/tiktok/status", "/api/tiktok/upload-draft",
    "/oauth/tiktok/sandbox/start", "/oauth/tiktok/sandbox/callback", "/api/tiktok/sandbox/status", "/api/tiktok/sandbox/upload-draft", "/tiktok-sandbox"];
  if (!routes.includes(url.pathname)) return null;
  if (!env.DB) return new Response("Database unavailable.", { status:503 });
  await ensureTables(env.DB, sandbox);
  const clientKey = sandbox ? env.TIKTOK_SANDBOX_CLIENT_KEY : env.TIKTOK_CLIENT_KEY;
  const clientSecret = sandbox ? env.TIKTOK_SANDBOX_CLIENT_SECRET : env.TIKTOK_CLIENT_SECRET;
  const stateTable = sandbox ? "tiktok_sandbox_oauth_states" : "tiktok_oauth_states";
  const connectionTable = sandbox ? "tiktok_sandbox_social_connections" : "tiktok_social_connections";
  const callbackUri = sandbox ? BASE + "/oauth/tiktok/sandbox/callback" : REDIRECT_URI;

  if ((url.pathname === "/api/tiktok/status" || url.pathname === "/api/tiktok/sandbox/status") && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return Response.json({ok:false,error:"Owner login required."},{status:403});
    const rows = await env.DB.prepare(`SELECT open_id,display_name,avatar_url,granted_scopes,access_token_expires_at,refresh_token_expires_at,connection_status,updated_at FROM ${connectionTable} ORDER BY updated_at DESC`).all();
    return Response.json({ok:true,environment:sandbox?"sandbox":"production",client_key_configured:!!clientKey,client_secret_configured:!!clientSecret,connections:rows.results||[],draft_upload_available:!!(clientKey&&clientSecret&&(rows.results||[]).some(r=>r.connection_status==="connected"&&String(r.granted_scopes||"").split(",").includes("video.upload"))),direct_post_enabled:false});
  }

  if (url.pathname === "/tiktok-sandbox" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return new Response("Owner login required.", {status:401,headers:{"cache-control":"no-store"}});
    return sandboxDemoPage();
  }

  if (url.pathname === "/api/tiktok/sandbox/upload-draft" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return Response.json({ok:false,error:"Owner login required."},{status:403});
    if (request.headers.get("Origin") !== BASE) return Response.json({ok:false,error:"Same-origin request required."},{status:403});
    if (!clientKey || !clientSecret) return Response.json({ok:false,error:"TikTok Sandbox credentials are not configured in Cloudflare Worker secrets."},{status:503});
    let form;
    try { form = await request.formData(); } catch { return Response.json({ok:false,error:"A multipart video upload is required."},{status:400}); }
    const video = form.get("video");
    const requestId = String(form.get("request_id")||"");
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(requestId) || !video || typeof video.stream !== "function") {
      return Response.json({ok:false,error:"Select a video file and a valid unique request ID."},{status:400});
    }
    if (!["video/mp4","video/quicktime","video/webm"].includes(video.type)) return Response.json({ok:false,error:"Use MP4, MOV or WebM video."},{status:400});
    if (video.size < 1 || video.size > 64*1024*1024) return Response.json({ok:false,error:"Choose a non-empty video no larger than 64 MB."},{status:400});
    const connection = await env.DB.prepare(`SELECT * FROM ${connectionTable} WHERE connection_status='connected' ORDER BY updated_at DESC LIMIT 1`).first();
    if (!connection) return Response.json({ok:false,error:"Connect the TikTok Sandbox target account first."},{status:409});
    const scopes = String(connection.granted_scopes||"").split(",").map(s=>s.trim());
    if (!scopes.includes("video.upload")) return Response.json({ok:false,error:"The Sandbox account did not grant video.upload."},{status:403});
    try {
      await env.DB.prepare("INSERT INTO tiktok_sandbox_uploads(request_id,open_id,file_name,byte_size,upload_status) VALUES(?,?,?,?,?)")
        .bind(requestId,connection.open_id,String(video.name||"sandbox-video").slice(0,180),video.size,"uploading").run();
    } catch {
      return Response.json({ok:false,error:"This Sandbox upload request was already used. Check TikTok Inbox before starting another upload."},{status:409});
    }
    try {
      let accessToken = await decryptMetaToken({ciphertext:connection.access_token_ciphertext,iv:connection.access_token_iv},env);
      let refreshToken = await decryptMetaToken({ciphertext:connection.refresh_token_ciphertext,iv:connection.refresh_token_iv},env);
      const expiresAt = Date.parse(connection.access_token_expires_at||"");
      if (!Number.isFinite(expiresAt) || expiresAt < Date.now()+10*60*1000) {
        const refreshForm = new URLSearchParams({client_key:String(clientKey),client_secret:String(clientSecret),grant_type:"refresh_token",refresh_token:refreshToken});
        const refreshResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","cache-control":"no-cache"},body:refreshForm.toString(),signal:AbortSignal.timeout(15000)});
        const refreshJson = await refreshResponse.json().catch(()=>({}));
        if (!refreshResponse.ok || refreshJson.error || !refreshJson.access_token || !refreshJson.refresh_token) throw new Error(refreshJson.error_description||"TikTok Sandbox token refresh failed. Reconnect the target account.");
        accessToken = refreshJson.access_token; refreshToken = refreshJson.refresh_token;
        const access = await encryptMetaToken(accessToken,env); const refresh = await encryptMetaToken(refreshToken,env);
        await env.DB.prepare(`UPDATE ${connectionTable} SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?,refresh_token_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE open_id=?`)
          .bind(access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,new Date(Date.now()+Number(refreshJson.expires_in||7200)*1000).toISOString(),new Date(Date.now()+Number(refreshJson.refresh_expires_in||15552000)*1000).toISOString(),connection.open_id).run();
      }
      const initResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"content-type":"application/json; charset=UTF-8"},body:JSON.stringify({source_info:{source:"FILE_UPLOAD",video_size:video.size,chunk_size:video.size,total_chunk_count:1}}),signal:AbortSignal.timeout(15000)});
      const initJson = await initResponse.json().catch(()=>({}));
      if (!initResponse.ok || initJson.error?.code !== "ok" || !initJson.data?.upload_url || !initJson.data?.publish_id) throw new Error(initJson.error?.message||"TikTok Sandbox could not initialize the Inbox draft upload.");
      const uploadUrl = new URL(initJson.data.upload_url);
      if (uploadUrl.protocol !== "https:" || uploadUrl.hostname !== "open-upload.tiktokapis.com") throw new Error("TikTok returned an unexpected Sandbox upload destination.");
      const uploadResponse = await fetch(uploadUrl.toString(),{method:"PUT",headers:{"Content-Type":video.type,"Content-Range":`bytes 0-${video.size-1}/${video.size}`},body:await video.arrayBuffer(),redirect:"error",signal:AbortSignal.timeout(60000)});
      if (!uploadResponse.ok) throw new Error("TikTok Sandbox video transfer failed with HTTP "+uploadResponse.status+".");
      await env.DB.prepare("UPDATE tiktok_sandbox_uploads SET publish_id=?,upload_status='uploaded_to_inbox',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE request_id=?")
        .bind(String(initJson.data.publish_id),requestId).run();
      return Response.json({ok:true,status:"uploaded_to_inbox",publish_id:initJson.data.publish_id,message:"Video uploaded to the TikTok Sandbox Inbox as a draft. Review and post manually inside TikTok. Nothing was published automatically."});
    } catch (error) {
      const message = String(error?.message||error).slice(0,240);
      await env.DB.prepare("UPDATE tiktok_sandbox_uploads SET upload_status='upload_failed_needs_review',error=?,updated_at=CURRENT_TIMESTAMP WHERE request_id=?").bind(message,requestId).run();
      return Response.json({ok:false,error:message,status:"draft"},{status:502});
    }
  }

  if (url.pathname === "/api/tiktok/upload-draft" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return Response.json({ok:false,error:"Owner login required."},{status:403});
    if (request.headers.get("Origin") !== BASE) return Response.json({ok:false,error:"Same-origin request required."},{status:403});
    if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return Response.json({ok:false,error:"TikTok credentials are not configured in Cloudflare Worker secrets."},{status:503});
    let form;
    try { form = await request.formData(); } catch { return Response.json({ok:false,error:"A multipart video upload is required."},{status:400}); }
    const postId = Number(form.get("post_id"));
    const video = form.get("video");
    if (!Number.isSafeInteger(postId) || postId < 1 || !video || typeof video.stream !== "function") {
      return Response.json({ok:false,error:"Select a saved TikTok video draft and a video file."},{status:400});
    }
    if (!["video/mp4","video/quicktime","video/webm"].includes(video.type)) return Response.json({ok:false,error:"Use MP4, MOV or WebM video."},{status:400});
    if (video.size < 1 || video.size > 64*1024*1024) return Response.json({ok:false,error:"Choose a non-empty video no larger than 64 MB."},{status:400});
    const post = await env.DB.prepare("SELECT id,platform,status,platform_post_id FROM social_posts WHERE id=?").bind(postId).first();
    if (!post || post.platform !== "tiktok" || post.status !== "draft") return Response.json({ok:false,error:"A saved TikTok draft is required."},{status:404});
    if (post.platform_post_id) return Response.json({ok:false,error:"This draft is already uploaded or an upload is in progress. Check the TikTok inbox before retrying."},{status:409});
    const connection = await env.DB.prepare("SELECT * FROM tiktok_social_connections WHERE connection_status='connected' ORDER BY updated_at DESC LIMIT 1").first();
    if (!connection) return Response.json({ok:false,error:"Connect your TikTok account first."},{status:409});
    const scopes = String(connection.granted_scopes||"").split(",").map(s=>s.trim());
    if (!scopes.includes("video.upload")) return Response.json({ok:false,error:"The connected TikTok account did not grant video.upload. Reconnect and approve that permission."},{status:403});
    // Atomically claim the draft before contacting TikTok; this prevents concurrent duplicate uploads.
    const uploadClaim = "uploading:" + crypto.randomUUID();
    const claim = await env.DB.prepare("UPDATE social_posts SET platform_post_id=?,media_status='uploading_to_tiktok',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform='tiktok' AND status='draft' AND (platform_post_id IS NULL OR platform_post_id='')")
      .bind(uploadClaim,postId).run();
    if (!claim.meta?.changes) return Response.json({ok:false,error:"This draft is already uploaded or another upload is in progress. Check the TikTok inbox before retrying."},{status:409});
    try {
      let accessToken = await decryptMetaToken({ciphertext:connection.access_token_ciphertext,iv:connection.access_token_iv},env);
      let refreshToken = await decryptMetaToken({ciphertext:connection.refresh_token_ciphertext,iv:connection.refresh_token_iv},env);
      const expiresAt = Date.parse(connection.access_token_expires_at||"");
      if (!Number.isFinite(expiresAt) || expiresAt < Date.now()+10*60*1000) {
        const refreshForm = new URLSearchParams({client_key:String(env.TIKTOK_CLIENT_KEY),client_secret:String(env.TIKTOK_CLIENT_SECRET),grant_type:"refresh_token",refresh_token:refreshToken});
        const refreshResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","cache-control":"no-cache"},body:refreshForm.toString(),signal:AbortSignal.timeout(15000)});
        const refreshJson = await refreshResponse.json().catch(()=>({}));
        if (!refreshResponse.ok || refreshJson.error || !refreshJson.access_token || !refreshJson.refresh_token) throw new Error(refreshJson.error_description||"TikTok access token refresh failed. Reconnect the account.");
        accessToken = refreshJson.access_token; refreshToken = refreshJson.refresh_token;
        const access = await encryptMetaToken(accessToken,env); const refresh = await encryptMetaToken(refreshToken,env);
        await env.DB.prepare("UPDATE tiktok_social_connections SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?,refresh_token_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE open_id=?")
          .bind(access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,new Date(Date.now()+Number(refreshJson.expires_in||7200)*1000).toISOString(),new Date(Date.now()+Number(refreshJson.refresh_expires_in||15552000)*1000).toISOString(),connection.open_id).run();
      }
      const initResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"content-type":"application/json; charset=UTF-8"},body:JSON.stringify({source_info:{source:"FILE_UPLOAD",video_size:video.size,chunk_size:video.size,total_chunk_count:1}}),signal:AbortSignal.timeout(15000)});
      const initJson = await initResponse.json().catch(()=>({}));
      if (!initResponse.ok || initJson.error?.code !== "ok" || !initJson.data?.upload_url || !initJson.data?.publish_id) throw new Error(initJson.error?.message||"TikTok could not initialize the draft upload.");
      const uploadUrl = new URL(initJson.data.upload_url);
      if (uploadUrl.protocol !== "https:" || uploadUrl.hostname !== "open-upload.tiktokapis.com") throw new Error("TikTok returned an unexpected upload destination.");
      const uploadBytes = await video.arrayBuffer();
      const uploadResponse = await fetch(uploadUrl.toString(),{method:"PUT",headers:{"Content-Type":video.type,"Content-Range":`bytes 0-${video.size-1}/${video.size}`},body:uploadBytes,redirect:"error",signal:AbortSignal.timeout(60000)});
      if (!uploadResponse.ok) throw new Error("TikTok video transfer failed with HTTP "+uploadResponse.status+".");
      const finalized = await env.DB.prepare("UPDATE social_posts SET platform_post_id=?,media_status='uploaded_to_tiktok',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft' AND platform_post_id=?")
        .bind(String(initJson.data.publish_id),postId,uploadClaim).run();
      if (!finalized.meta?.changes) throw new Error("TikTok accepted the transfer but the local draft could not be finalized. Check TikTok Inbox before taking any further action.");
      return Response.json({ok:true,status:"uploaded_to_tiktok",publish_id:initJson.data.publish_id,message:"Video uploaded as a TikTok draft. The creator must open TikTok Inbox, review/edit the video and tap Post. Nothing was published automatically."});
    } catch (error) {
      const message = String(error?.message||error).slice(0,240);
      await env.DB.prepare("UPDATE social_posts SET error=?,media_status='upload_failed_needs_review',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft' AND platform_post_id=?").bind(message,postId,uploadClaim).run();
      return Response.json({ok:false,error:message,status:"draft"},{status:502});
    }
  }

  if ((url.pathname === "/oauth/tiktok/start" || url.pathname === "/oauth/tiktok/sandbox/start") && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return new Response("Owner login required.", {status:403,headers:{"cache-control":"no-store"}});
    if (sandbox && (/[\u0000-\u001f\u007f]/.test(String(clientKey || "")) || /[\u0000-\u001f\u007f]/.test(String(clientSecret || "")))) return new Response("TikTok Sandbox credential contains hidden control characters. Stop OAuth and replace both Sandbox credentials securely.", {status:503,headers:{"cache-control":"no-store"}});
    if (!clientKey || !clientSecret) return new Response(sandbox?"TikTok Sandbox credentials are not configured in Cloudflare Worker secrets yet.":"TikTok credentials are not configured in Cloudflare Worker secrets yet.", {status:503});
    const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare(`INSERT INTO ${stateTable}(state_hash,owner_session_nonce,expires_at) VALUES(?,?,?)`)
      .bind(await hash(state), session.nonce, Date.now()+10*60*1000).run();
    await env.DB.prepare(`DELETE FROM ${stateTable} WHERE expires_at<=?`).bind(Date.now()).run();
    const params = new URLSearchParams({client_key:String(clientKey),response_type:"code",
      scope:"user.info.basic,video.upload",redirect_uri:callbackUri,state});
    return Response.redirect("https://www.tiktok.com/v2/auth/authorize/?"+params.toString(),302);
  }

  if ((url.pathname === "/oauth/tiktok/callback" || url.pathname === "/oauth/tiktok/sandbox/callback") && request.method === "GET") {
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    if (url.searchParams.has("error")) return html("TikTok authorization not completed",url.searchParams.get("error_description")||url.searchParams.get("error"));
    if (!state || !code || !clientKey || !clientSecret) return html("TikTok connection failed","Required OAuth response or Cloudflare credentials are missing.");
    const stateHash = await hash(state);
    const row = await env.DB.prepare(`SELECT owner_session_nonce FROM ${stateTable} WHERE state_hash=? AND expires_at>? AND used_at IS NULL`)
      .bind(stateHash,Date.now()).first();
    if (!row?.owner_session_nonce) return html("TikTok connection rejected","The one-time security state is invalid, expired or already used. Start the connection again from the Owner dashboard.");
    const session = await getSession(request, env);
    if (!ownerOnly(session) || session.nonce !== row.owner_session_nonce) {
      return html("TikTok connection rejected","The Owner session that started this authorization is no longer valid. Sign in again and restart the TikTok connection.");
    }
    const consumed = await env.DB.prepare(`UPDATE ${stateTable} SET used_at=? WHERE state_hash=? AND used_at IS NULL AND expires_at>?`)
      .bind(Date.now(),stateHash,Date.now()).run();
    if (!consumed.meta?.changes) return html("TikTok connection rejected","The one-time security state could not be confirmed. Please start again.");
    try {
      const form = new URLSearchParams({client_key:String(clientKey),client_secret:String(clientSecret),
        code,grant_type:"authorization_code",redirect_uri:callbackUri});
      const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/",{
        method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:form.toString(),signal:AbortSignal.timeout(15000)});
      const tokenJson = await tokenResponse.json().catch(()=>({}));
      const token = tokenJson.data || tokenJson;
      if (!tokenResponse.ok || (tokenJson.error && tokenJson.error.code !== "ok") || !token.access_token || !token.refresh_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || "TikTok token exchange failed.");
      }
      const profileResponse = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",{
        headers:{Authorization:"Bearer "+token.access_token},signal:AbortSignal.timeout(12000)});
      const profileJson = await profileResponse.json().catch(()=>({}));
      const profile = profileJson.data?.user;
      if (!profileResponse.ok || profileJson.error?.code !== "ok" || !profile?.open_id) {
        throw new Error(profileJson.error?.message || "TikTok profile could not be verified.");
      }
      const access = await encryptMetaToken(token.access_token,env);
      const refresh = await encryptMetaToken(token.refresh_token,env);
      await env.DB.prepare(`INSERT INTO ${connectionTable}(open_id,display_name,avatar_url,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,granted_scopes,access_token_expires_at,refresh_token_expires_at,connection_status,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,'connected',CURRENT_TIMESTAMP)
        ON CONFLICT(open_id) DO UPDATE SET display_name=excluded.display_name,avatar_url=excluded.avatar_url,
        access_token_ciphertext=excluded.access_token_ciphertext,access_token_iv=excluded.access_token_iv,
        refresh_token_ciphertext=excluded.refresh_token_ciphertext,refresh_token_iv=excluded.refresh_token_iv,
        granted_scopes=excluded.granted_scopes,access_token_expires_at=excluded.access_token_expires_at,
        refresh_token_expires_at=excluded.refresh_token_expires_at,connection_status='connected',updated_at=CURRENT_TIMESTAMP`)
        .bind(String(profile.open_id),String(profile.display_name||""),String(profile.avatar_url||""),access.ciphertext,access.iv,
          refresh.ciphertext,refresh.iv,String(token.scope||""),token.expires_in?new Date(Date.now()+Number(token.expires_in)*1000).toISOString():null,
          token.refresh_expires_in?new Date(Date.now()+Number(token.refresh_expires_in)*1000).toISOString():null).run();
      return html("TikTok connected","TikTok account verified and OAuth tokens encrypted securely. No video was posted or uploaded.");
    } catch (error) {
      return html("TikTok connection could not be verified",String(error?.message||error).slice(0,300));
    }
  }
  return new Response("Method not allowed.",{status:405});
}

