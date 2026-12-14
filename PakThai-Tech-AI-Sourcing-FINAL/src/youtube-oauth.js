import { getSession } from "./auth-session.js";
import { encryptMetaToken, decryptMetaToken } from "./meta-oauth.js";
import { handleYouTubeUpload } from "./youtube-upload.js";
import { handleYouTubeVideoBuilder } from "./youtube-video-builder.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const REDIRECT_URI = BASE + "/oauth/youtube/callback";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const YOUTUBE_UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const YOUTUBE_EDIT_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const enc = new TextEncoder();

function b64url(bytes) {
  let raw = "";
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/=/g, "").replaceAll("+", "-").replaceAll("/", "_");
}
async function hash(value) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value))));
}
function ownerOnly(session) {
  return session?.role === "owner" && typeof session.nonce === "string" && session.nonce.length >= 16;
}
function html(title, message, status = 200) {
  const safeTitle = String(title).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  const safeMessage = String(message).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  return new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width'><title>" + safeTitle +
    "</title></head><body style='font:16px system-ui;max-width:650px;margin:50px auto;padding:20px'><h2>" + safeTitle +
    "</h2><p>" + safeMessage + "</p><p>You may close this tab and return to PakThai Tech.</p></body></html>", {
      status, headers: { "content-type":"text/html; charset=utf-8", "cache-control":"no-store",
        "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY", "Referrer-Policy":"no-referrer" }
    });
}
async function ensureTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_oauth_states(
      state_hash TEXT PRIMARY KEY, owner_session_nonce TEXT NOT NULL, expires_at INTEGER NOT NULL,
      used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS youtube_social_connections(
      id INTEGER PRIMARY KEY CHECK(id=1), refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL,
      granted_scopes TEXT NOT NULL DEFAULT '', access_token_expires_at TEXT,
      connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
  ]);
}
async function consumeState(db, state) {
  if (!state || state.length > 200) return null;
  const stateHash = await hash(state);
  const row = await db.prepare("SELECT owner_session_nonce FROM youtube_oauth_states WHERE state_hash=? AND expires_at>? AND used_at IS NULL")
    .bind(stateHash, Date.now()).first();
  if (!row?.owner_session_nonce) return null;
  const consumed = await db.prepare("UPDATE youtube_oauth_states SET used_at=? WHERE state_hash=? AND used_at IS NULL AND expires_at>?")
    .bind(Date.now(), stateHash, Date.now()).run();
  return consumed.meta?.changes ? row : null;
}



async function publishApprovedYouTubeBatch(request, env) {
  const session = await getSession(request, env);
  if (!ownerOnly(session)) return Response.json({ok:false,error:"Owner login required."},{status:403,headers:{"cache-control":"no-store"}});
  if (request.headers.get("Origin") !== BASE) return Response.json({ok:false,error:"Same-origin request required."},{status:403,headers:{"cache-control":"no-store"}});
  if (request.method !== "POST") return Response.json({ok:false,error:"POST required."},{status:405,headers:{"cache-control":"no-store"}});
  const body = await request.json().catch(()=>null);
  const approvedIds = [644,651,658,665,672];
  if (!body || body.confirm !== "PUBLISH_APPROVED_PAKTHAI_FIVE" || JSON.stringify(body.post_ids) !== JSON.stringify(approvedIds)) {
    return Response.json({ok:false,error:"Exact Owner confirmation and approved five post IDs are required."},{status:400,headers:{"cache-control":"no-store"}});
  }
  if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.META_TOKEN_ENCRYPTION_KEY) {
    return Response.json({ok:false,error:"YouTube connection configuration is incomplete."},{status:503,headers:{"cache-control":"no-store"}});
  }
  const rows = await env.DB.prepare("SELECT id,platform,status,platform_post_id,permalink,media_status FROM social_posts WHERE id IN (644,651,658,665,672) AND platform='youtube' ORDER BY id").all();
  const posts = rows.results || [];
  if (posts.length !== 5 || posts.some(p => p.status !== "draft" || p.media_status !== "uploaded_private" || !p.platform_post_id || !p.permalink)) {
    return Response.json({ok:false,error:"Safety check failed: all five must be existing uploaded_private YouTube drafts with real IDs and permalinks.",posts},{status:409,headers:{"cache-control":"no-store"}});
  }
  const connection = await env.DB.prepare("SELECT * FROM youtube_social_connections WHERE id=1 AND connection_status='connected'").first();
  if (!connection || (!String(connection.granted_scopes||"").split(/\s+/).includes(YOUTUBE_UPLOAD_SCOPE) || !String(connection.granted_scopes||"").split(/\s+/).includes(YOUTUBE_EDIT_SCOPE))) {
    return Response.json({ok:false,error:"YouTube needs both youtube.upload and youtube.force-ssl permissions. Reconnect Google from the dashboard."},{status:403,headers:{"cache-control":"no-store"}});
  }
  let refreshToken;
  try {
    refreshToken = await decryptMetaToken({ciphertext:connection.refresh_token_ciphertext,iv:connection.refresh_token_iv},env);
  } catch (_) {
    return Response.json({ok:false,error:"Stored YouTube refresh token could not be decrypted."},{status:503,headers:{"cache-control":"no-store"}});
  }
  const tokenResponse = await fetch(TOKEN_URL,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","cache-control":"no-cache"},body:new URLSearchParams({client_id:String(env.GOOGLE_CLIENT_ID),client_secret:String(env.GOOGLE_CLIENT_SECRET),refresh_token:refreshToken,grant_type:"refresh_token"}).toString(),signal:AbortSignal.timeout(15000)});
  const token = await tokenResponse.json().catch(()=>({}));
  if (!tokenResponse.ok || !token.access_token) {
    if (token.error === "invalid_grant") await env.DB.prepare("UPDATE youtube_social_connections SET connection_status='reauthorization_required',updated_at=CURRENT_TIMESTAMP WHERE id=1").run();
    return Response.json({ok:false,error:"Google token refresh failed: "+String(token.error||tokenResponse.status)},{status:502,headers:{"cache-control":"no-store"}});
  }
  const results = [];
  for (const post of posts) {
    const videoId = String(post.platform_post_id);
    try {
      const update = await fetch("https://www.googleapis.com/youtube/v3/videos?part=status",{method:"PUT",headers:{Authorization:"Bearer "+token.access_token,"Content-Type":"application/json"},body:JSON.stringify({id:videoId,status:{privacyStatus:"public",selfDeclaredMadeForKids:false}}),signal:AbortSignal.timeout(20000)});
      const updateData = await update.json().catch(()=>({}));
      if (!update.ok) throw new Error("videos.update HTTP "+update.status+": "+String(updateData.error?.message||"Google rejected update"));
      const verify = await fetch("https://www.googleapis.com/youtube/v3/videos?part=status&id="+encodeURIComponent(videoId),{headers:{Authorization:"Bearer "+token.access_token},signal:AbortSignal.timeout(15000)});
      const verifyData = await verify.json().catch(()=>({}));
      const verified = verify.ok && verifyData.items?.[0]?.status?.privacyStatus === "public";
      if (!verified) throw new Error("YouTube did not verify privacyStatus=public");
      await env.DB.prepare("UPDATE social_posts SET status='published',media_status='published',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND platform='youtube' AND platform_post_id=? AND media_status='uploaded_private'").bind(post.id,videoId).run();
      await env.DB.prepare("UPDATE youtube_video_builder_jobs SET status='published',lease_until=0,retry_after=0,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE post_id=?").bind(post.id).run();
      results.push({post_id:post.id,video_id:videoId,privacy_status:"public",verified:true,permalink:post.permalink});
    } catch (error) {
      results.push({post_id:post.id,video_id:videoId,verified:false,error:String(error?.message||error).slice(0,220),permalink:post.permalink});
    }
  }
  return Response.json({ok:results.every(x=>x.verified),results,published:results.filter(x=>x.verified).length,total:5},{headers:{"cache-control":"no-store","Pragma":"no-cache"}});
}

export async function handleYouTubeOAuth(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/api/youtube/upload-private") return handleYouTubeUpload(request, env);
  if (path === "/api/youtube/publish-approved-public") return publishApprovedYouTubeBatch(request, env);
  const videoBuilderResponse = await handleYouTubeVideoBuilder(request, env);
  if (videoBuilderResponse) return videoBuilderResponse;
  if (!["/oauth/youtube/start", "/oauth/youtube/callback", "/api/youtube/status"].includes(path)) return null;
  if (!env.DB) return new Response("Database unavailable.", { status:503, headers:{"cache-control":"no-store"} });
  await ensureTables(env.DB);

  if (path === "/api/youtube/status" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return Response.json({ok:false,error:"Owner login required."},{status:403,headers:{"cache-control":"no-store"}});
    const row = await env.DB.prepare("SELECT granted_scopes,access_token_expires_at,connection_status,updated_at FROM youtube_social_connections WHERE id=1").first();
    return Response.json({
      ok:true,
      client_id_configured:!!env.GOOGLE_CLIENT_ID,
      client_secret_configured:!!env.GOOGLE_CLIENT_SECRET,
      encryption_key_configured:!!env.META_TOKEN_ENCRYPTION_KEY,
      connected:!!row && row.connection_status === "connected",
      connection_status:row?.connection_status || "not_connected",
      granted_scopes:row?.granted_scopes || "",
      access_token_expires_at:row?.access_token_expires_at || null,
      updated_at:row?.updated_at || null,
      upload_scope_granted:String(row?.granted_scopes || "").split(/\s+/).includes(YOUTUBE_UPLOAD_SCOPE),
      edit_scope_granted:String(row?.granted_scopes || "").split(/\s+/).includes(YOUTUBE_EDIT_SCOPE),
      publishing_enabled:false,
      note:"Google OAuth connection only. Video upload is not enabled by this connection check and no video has been uploaded or published."
    },{headers:{"cache-control":"no-store","Pragma":"no-cache"}});
  }

  if (path === "/oauth/youtube/start" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!ownerOnly(session)) return new Response("Owner login required.",{status:403,headers:{"cache-control":"no-store"}});
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return new Response("Google OAuth credentials are not configured in Worker secrets.",{status:503,headers:{"cache-control":"no-store"}});
    try {
      // Validate the existing AES-GCM token-encryption key without exposing its value.
      await encryptMetaToken("youtube-oauth-key-check", env);
    } catch (error) {
      return new Response(String(error?.message || "Token encryption is not configured."),{status:503,headers:{"cache-control":"no-store"}});
    }
    const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare("INSERT INTO youtube_oauth_states(state_hash,owner_session_nonce,expires_at) VALUES(?,?,?)")
      .bind(await hash(state), session.nonce, Date.now()+10*60*1000).run();
    await env.DB.prepare("DELETE FROM youtube_oauth_states WHERE expires_at<=?").bind(Date.now()).run();
    const params = new URLSearchParams({
      client_id:String(env.GOOGLE_CLIENT_ID),
      redirect_uri:REDIRECT_URI,
      response_type:"code",
      scope:YOUTUBE_UPLOAD_SCOPE+" "+YOUTUBE_EDIT_SCOPE,
      access_type:"offline",
      prompt:"consent",
      state
    });
    return Response.redirect(AUTH_URL+"?"+params.toString(),302);
  }

  if (path === "/oauth/youtube/callback" && request.method === "GET") {
    // Google returns through a cross-site top-level navigation; Owner session cookies may be SameSite=Strict.
    // The short-lived, one-time state was created only by the Owner-only start route and is bound to that session nonce.
    const state = url.searchParams.get("state");
    if (!state) return html("YouTube connection rejected","OAuth state is missing. Sign in as Owner and start the connection again.",400);
    const saved = await consumeState(env.DB,state);
    if (!saved) return html("YouTube connection rejected","The one-time security state is invalid, expired or already used. Start the connection again from the Owner dashboard.",400);
    if (url.searchParams.has("error")) {
      return html("YouTube authorization not completed",url.searchParams.get("error_description") || url.searchParams.get("error"));
    }
    const code = url.searchParams.get("code");
    if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return html("YouTube connection failed","Required OAuth response or Google Worker credentials are missing.",400);
    }
    try {
      const tokenResponse = await fetch(TOKEN_URL,{
        method:"POST",
        headers:{"content-type":"application/x-www-form-urlencoded","cache-control":"no-cache"},
        body:new URLSearchParams({
          code,
          client_id:String(env.GOOGLE_CLIENT_ID),
          client_secret:String(env.GOOGLE_CLIENT_SECRET),
          redirect_uri:REDIRECT_URI,
          grant_type:"authorization_code"
        }).toString(),
        signal:AbortSignal.timeout(15000)
      });
      const token = await tokenResponse.json().catch(()=>({}));
      if (!tokenResponse.ok || !token.access_token) throw new Error("Google authorization-code exchange failed (HTTP "+tokenResponse.status+").");
      const scopes = String(token.scope || "").split(/\s+/).filter(Boolean);
      if (!scopes.includes(YOUTUBE_UPLOAD_SCOPE) || !scopes.includes(YOUTUBE_EDIT_SCOPE)) throw new Error("Google must grant youtube.upload and youtube.force-ssl permissions. No connection was saved.");
      if (!token.refresh_token) throw new Error("Google did not return an offline refresh token. Revoke this app's access in your Google Account and reconnect with consent.");
      const encrypted = await encryptMetaToken(token.refresh_token,env);
      const expiry = token.expires_in ? new Date(Date.now()+Number(token.expires_in)*1000).toISOString() : null;
      await env.DB.prepare(`INSERT INTO youtube_social_connections(id,refresh_token_ciphertext,refresh_token_iv,granted_scopes,access_token_expires_at,connection_status,updated_at)
        VALUES(1,?,?,?,?, 'connected',CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET refresh_token_ciphertext=excluded.refresh_token_ciphertext,
        refresh_token_iv=excluded.refresh_token_iv,granted_scopes=excluded.granted_scopes,
        access_token_expires_at=excluded.access_token_expires_at,connection_status='connected',updated_at=CURRENT_TIMESTAMP`)
        .bind(encrypted.ciphertext,encrypted.iv,scopes.join(" "),expiry).run();
      return html("YouTube connected","Google OAuth completed and the refresh token was encrypted. This confirms authorization only; no video was uploaded or published.");
    } catch (error) {
      return html("YouTube connection could not be verified",String(error?.message || error).slice(0,260),502);
    }
  }

  return new Response("Method not allowed.",{status:405,headers:{"cache-control":"no-store"}});
}
