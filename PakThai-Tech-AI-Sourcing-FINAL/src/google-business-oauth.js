import { getSession } from "./auth-session.js";
import { encryptMetaToken } from "./meta-oauth.js";
import { refreshGoogleBusinessAccessToken, listGoogleBusinessAccountsAndLocations } from "./google-business-api.js";
const BASE="https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const REDIRECT_URI=BASE+"/oauth/google-business/callback";
const AUTH_URL="https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL="https://oauth2.googleapis.com/token";
const SCOPE="https://www.googleapis.com/auth/business.manage";
const enc=new TextEncoder();
const b64url=b=>btoa(String.fromCharCode(...b)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
async function hash(v){return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v))))}
function ownerOnly(s){return s?.role==="owner"&&typeof s.nonce==="string"&&s.nonce.length>=16}
function html(title,message){const safe=String(message).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));return new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width'><title>"+title+"</title></head><body style='font:16px system-ui;max-width:650px;margin:50px auto;padding:20px'><h2>"+title+"</h2><p>"+safe+"</p><p>You may close this tab and return to PakThai Tech.</p></body></html>",{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}})}
async function ensure(db){await db.batch([
db.prepare(`CREATE TABLE IF NOT EXISTS google_business_oauth_states(state_hash TEXT PRIMARY KEY,owner_session_nonce TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
db.prepare(`CREATE TABLE IF NOT EXISTS google_business_connections(id INTEGER PRIMARY KEY CHECK(id=1),refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,granted_scopes TEXT NOT NULL DEFAULT '',connection_status TEXT NOT NULL DEFAULT 'oauth_authorized',accounts_count INTEGER NOT NULL DEFAULT 0,api_error TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
db.prepare(`CREATE TABLE IF NOT EXISTS google_business_locations(resource_name TEXT PRIMARY KEY,location_name TEXT NOT NULL,title TEXT NOT NULL DEFAULT '',website_uri TEXT NOT NULL DEFAULT '',can_operate_local_post INTEGER NOT NULL DEFAULT 0,selected INTEGER NOT NULL DEFAULT 0,synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`)
])}
export async function handleGoogleBusinessOAuth(request,env){
const url=new URL(request.url),path=url.pathname;
if(!["/oauth/google-business/start","/oauth/google-business/callback","/api/google-business/status","/api/google-business/locations","/api/google-business/select-location"].includes(path))return null;
if(!env.DB)return new Response("Database unavailable.",{status:503});
await ensure(env.DB);
if(path==="/api/google-business/status"){
const s=await getSession(request,env);if(!ownerOnly(s))return Response.json({ok:false,error:"Owner login required."},{status:403});
const row=await env.DB.prepare("SELECT granted_scopes,connection_status,accounts_count,api_error,updated_at FROM google_business_connections WHERE id=1").first();
const selected=await env.DB.prepare("SELECT location_name,title,website_uri,can_operate_local_post FROM google_business_locations WHERE selected=1 ORDER BY synced_at DESC LIMIT 1").first();
return Response.json({ok:true,connected:row?.connection_status==="connected",connection_status:row?.connection_status||"not_connected",accounts_count:Number(row?.accounts_count||0),granted_scopes:row?.granted_scopes||"",selected_location:selected||null,client_configured:!!env.GOOGLE_CLIENT_ID&&!!env.GOOGLE_CLIENT_SECRET,api_error:row?.api_error||null,note:"Google OAuth consent is separate from Google Business Profile API project approval. API calls remain unavailable until Google approves the Cloud project and the required APIs are enabled."},{headers:{"cache-control":"no-store"}});
}
if(path==="/api/google-business/locations"&&request.method==="GET"){
const s=await getSession(request,env);if(!ownerOnly(s))return Response.json({ok:false,error:"Owner login required."},{status:403});
const connection=await env.DB.prepare("SELECT refresh_token_ciphertext,refresh_token_iv FROM google_business_connections WHERE id=1").first();
if(!connection)return Response.json({ok:false,error:"Connect the Google account first."},{status:409});
try{
const auth=await refreshGoogleBusinessAccessToken(env,connection);
const found=await listGoogleBusinessAccountsAndLocations(auth.accessToken);
const now=new Date().toISOString();
await env.DB.prepare("DELETE FROM google_business_locations").run();
for(const location of found.locations){
await env.DB.prepare("INSERT INTO google_business_locations(resource_name,location_name,title,website_uri,can_operate_local_post,selected,synced_at) VALUES(?,?,?,?,?,0,?)").bind(location.resource_name,location.location_name,location.title,location.website_uri,location.can_operate_local_post?1:0,now).run();
}
const preferred=found.locations.filter(x=>/pakthai\\s*tech/i.test(x.title)||x.website_uri==="https://pakthai-tech-store.pages.dev/");
const pick=preferred.length===1?preferred[0]:(found.locations.length===1?found.locations[0]:null);
if(pick)await env.DB.prepare("UPDATE google_business_locations SET selected=1 WHERE resource_name=?").bind(pick.resource_name).run();
await env.DB.prepare("UPDATE google_business_connections SET connection_status='connected',accounts_count=?,api_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(found.accounts_count).run();
return Response.json({ok:true,accounts_count:found.accounts_count,locations:found.locations.map(x=>({resource_name:x.resource_name,title:x.title,website_uri:x.website_uri,can_operate_local_post:x.can_operate_local_post,selected:x.resource_name===pick?.resource_name})),selected_location:pick?.resource_name||null,auto_selection_reason:pick?(preferred.length===1?"PakThai Tech name/website match":"Only one accessible location"):"Multiple locations require one Owner selection."},{headers:{"cache-control":"no-store"}});
}catch(e){
const message=String(e.message||e).slice(0,220);
await env.DB.prepare("UPDATE google_business_connections SET connection_status='api_access_pending',api_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(message).run();
return Response.json({ok:false,connection_status:"api_access_pending",error:message},{status:e.httpStatus||502});
}
}
if(path==="/api/google-business/select-location"&&request.method==="POST"){
const s=await getSession(request,env);if(!ownerOnly(s))return Response.json({ok:false,error:"Owner login required."},{status:403});
let body;try{body=await request.json()}catch{return Response.json({ok:false,error:"Valid JSON required."},{status:400})}
const resource=String(body?.resource_name||"");
const found=await env.DB.prepare("SELECT resource_name FROM google_business_locations WHERE resource_name=? AND synced_at>datetime('now','-30 days')").bind(resource).first();
if(!found)return Response.json({ok:false,error:"Choose only a recently discovered Google Business Profile location."},{status:400});
await env.DB.batch([env.DB.prepare("UPDATE google_business_locations SET selected=0"),env.DB.prepare("UPDATE google_business_locations SET selected=1 WHERE resource_name=?").bind(resource)]);
return Response.json({ok:true,selected_location:resource});
}
if(path.endsWith("/start")){
const s=await getSession(request,env);if(!ownerOnly(s))return new Response("Owner login required.",{status:403});
if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return new Response("Google OAuth credentials are not configured.",{status:503});
try{await encryptMetaToken("google-business-key-check",env)}catch(e){return new Response(String(e.message||e),{status:503})}
const state=b64url(crypto.getRandomValues(new Uint8Array(32)));
await env.DB.prepare("INSERT INTO google_business_oauth_states(state_hash,owner_session_nonce,expires_at) VALUES(?,?,?)").bind(await hash(state),s.nonce,Date.now()+600000).run();
const p=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:REDIRECT_URI,response_type:"code",scope:SCOPE,access_type:"offline",prompt:"consent",include_granted_scopes:"true",state});
return Response.redirect(AUTH_URL+"?"+p.toString(),302);
}
if(path.endsWith("/callback")){
if(url.searchParams.has("error"))return html("Google Business Profile authorization not completed",url.searchParams.get("error_description")||url.searchParams.get("error"));
const state=url.searchParams.get("state"),code=url.searchParams.get("code");if(!state||!code||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return html("Google Business Profile connection failed","Required OAuth response or Google credentials are missing.");
const h=await hash(state),saved=await env.DB.prepare("SELECT owner_session_nonce FROM google_business_oauth_states WHERE state_hash=? AND expires_at>? AND used_at IS NULL").bind(h,Date.now()).first();
if(!saved?.owner_session_nonce)return html("Google Business Profile connection rejected","Security state is invalid, expired or already used. Start again from the Owner dashboard.");
const used=await env.DB.prepare("UPDATE google_business_oauth_states SET used_at=? WHERE state_hash=? AND used_at IS NULL AND expires_at>?").bind(Date.now(),h,Date.now()).run();if(!used.meta?.changes)return html("Google Business Profile connection rejected","Security state was already used. Start again from the Owner dashboard.");
try{
const body=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,code,grant_type:"authorization_code",redirect_uri:REDIRECT_URI});
const tr=await fetch(TOKEN_URL,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body,signal:AbortSignal.timeout(12000)}),token=await tr.json().catch(()=>({}));
if(!tr.ok||!token.access_token||!token.refresh_token)throw new Error(String(token.error_description||token.error||"Google did not return an offline refresh token.").slice(0,220));
const scopes=String(token.scope||"").split(/\s+/).filter(Boolean);if(!scopes.includes(SCOPE))throw new Error("Google did not grant the required business.manage scope.");
const encrypted=await encryptMetaToken(token.refresh_token,env);
await env.DB.prepare(`INSERT INTO google_business_connections(id,refresh_token_ciphertext,refresh_token_iv,granted_scopes,connection_status,accounts_count,api_error,updated_at)
VALUES(1,?,?,?,'oauth_authorized',0,NULL,CURRENT_TIMESTAMP)
ON CONFLICT(id) DO UPDATE SET refresh_token_ciphertext=excluded.refresh_token_ciphertext,refresh_token_iv=excluded.refresh_token_iv,granted_scopes=excluded.granted_scopes,connection_status='oauth_authorized',accounts_count=0,api_error=NULL,updated_at=CURRENT_TIMESTAMP`).bind(encrypted.ciphertext,encrypted.iv,scopes.join(" ")).run();
try{
const auth=await refreshGoogleBusinessAccessToken(env,{refresh_token_ciphertext:encrypted.ciphertext,refresh_token_iv:encrypted.iv});
const found=await listGoogleBusinessAccountsAndLocations(auth.accessToken);
const now=new Date().toISOString();
await env.DB.prepare("DELETE FROM google_business_locations").run();
for(const location of found.locations){
await env.DB.prepare("INSERT INTO google_business_locations(resource_name,location_name,title,website_uri,can_operate_local_post,selected,synced_at) VALUES(?,?,?,?,?,0,?)").bind(location.resource_name,location.location_name,location.title,location.website_uri,location.can_operate_local_post?1:0,now).run();
}
const preferred=found.locations.filter(x=>/pakthai\\s*tech/i.test(x.title)||x.website_uri==="https://pakthai-tech-store.pages.dev/");
const pick=preferred.length===1?preferred[0]:(found.locations.length===1?found.locations[0]:null);
if(pick)await env.DB.prepare("UPDATE google_business_locations SET selected=1 WHERE resource_name=?").bind(pick.resource_name).run();
await env.DB.prepare("UPDATE google_business_connections SET connection_status='connected',accounts_count=?,api_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(found.accounts_count).run();
return html("Google Business Profile connected",found.accounts_count+" account(s), "+found.locations.length+" location(s) discovered. "+(pick?"PakThai Tech location selected. ":"Location selection is pending. ")+"No post or listing change was made.");
}catch(apiError){
const reason=String(apiError.message||apiError).slice(0,220);
await env.DB.prepare("UPDATE google_business_connections SET connection_status='api_access_pending',api_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(reason).run();
return html("Google account authorized — API approval still needed","Your Google consent and encrypted refresh token are saved. Business Profile API access is blocked: "+reason+" Request Business Profile API access for the Cloud project and enable the required APIs after approval.");
}
}catch(e){return html("Google Business Profile connection could not be verified",String(e.message||e).slice(0,260))}
}
return new Response("Method not allowed.",{status:405});
}
