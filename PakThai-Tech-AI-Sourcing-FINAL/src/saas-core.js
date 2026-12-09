import { sendAccountSecurityEmail } from "./gmail-oauth.js";

const PLAN_SEEDS = [
  { key:"owner_internal", name:"PakThai Tech Internal", type:"internal", price:0, limits:{accounts:999999,posts:999999,drafts:999999,users:1,workspaces:1,scheduled_days:365}, features:{checkout:false,analytics_days:365,bulk_upload:true,team_roles:true,client_workspaces:false,ai_credits:0,sponsored_placements:false,ad_free:true} },
  { key:"free", name:"Free", type:"public", price:0, limits:{accounts:5,posts:60,drafts:30,users:1,workspaces:1,scheduled_days:30,daily_posts:5,media_storage_mb:500}, features:{checkout:false,analytics_days:7,bulk_upload:false,team_roles:false,client_workspaces:false,ai_credits:0,sponsored_placements:true,ad_free:false} },
  { key:"starter", name:"Starter", type:"public", price:99900, limits:{accounts:10,posts:300,drafts:200,users:2,workspaces:2,scheduled_days:90,daily_posts:30,media_storage_mb:5000}, features:{checkout:true,analytics_days:30,bulk_upload:true,team_roles:true,client_workspaces:false,ai_credits:100,sponsored_placements:false,ad_free:true} },
  { key:"growth", name:"Growth", type:"public", price:249900, limits:{accounts:25,posts:1000,drafts:1000,users:5,workspaces:5,scheduled_days:180,daily_posts:100,media_storage_mb:25000}, features:{checkout:true,analytics_days:90,bulk_upload:true,team_roles:true,client_workspaces:true,ai_credits:500,sponsored_placements:false,ad_free:true} },
  { key:"agency", name:"Agency", type:"public", price:699900, limits:{accounts:100,posts:5000,drafts:5000,users:10,workspaces:20,scheduled_days:365,daily_posts:250,media_storage_mb:100000}, features:{checkout:true,analytics_days:365,bulk_upload:true,team_roles:true,client_workspaces:true,ai_credits:2000,sponsored_placements:false,ad_free:true} }
];
const PLATFORMS = new Set(["facebook","instagram","tiktok","youtube","threads","google_business","linkedin","pinterest","bluesky","mastodon","telegram","reddit","x"]);
const enc = new TextEncoder();
const SAAS_COOKIE = "pakthai_saas_session";
const SAAS_SESSION_SECONDS = 60 * 60 * 24 * 14;

function b64url(bytes) {
  let binary="";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function fromB64url(value) {
  const raw=String(value).replace(/-/g,"+").replace(/_/g,"/");
  const binary=atob(raw+"=".repeat((4-raw.length%4)%4));
  return Uint8Array.from(binary,c=>c.charCodeAt(0));
}
async function digest(value) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value))));
}
async function passwordHash(password,salt=b64url(crypto.getRandomValues(new Uint8Array(16)))) {
  const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:120000,hash:"SHA-256"},key,256);
  return salt+"."+b64url(new Uint8Array(bits));
}
async function passwordVerify(password,stored) {
  if (!stored || !String(stored).includes(".")) return false;
  return (await passwordHash(password,String(stored).split(".")[0]))===stored;
}
async function hmac(value,secret) {
  const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value)));
}
function constantEqual(a,b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length!==b.length) return false;
  let diff=0; for(let i=0;i<a.length;i++) diff|=a[i]^b[i]; return diff===0;
}
function json(data,status=200,headers={}) {
  return Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin",...headers}});
}
function cookie(request) {
  const raw=request.headers.get("Cookie")||"";
  const item=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(SAAS_COOKIE+"="));
  if(!item)return "";
  try{return decodeURIComponent(item.slice(SAAS_COOKIE.length+1));}catch{return "";}
}
function cookieHeader(value,maxAge) {
  return SAAS_COOKIE+"="+encodeURIComponent(value)+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+maxAge;
}
function originOk(request,url) {
  return request.headers.get("Origin")===url.origin;
}
async function parseBody(request,max=4096) {
  const raw=await request.text();
  if(raw.length>max)return {error:"Request body is too large.",status:413};
  try {const body=JSON.parse(raw);return body&&typeof body==="object"&&!Array.isArray(body)?{body}:{error:"Valid JSON is required.",status:400};}
  catch{return {error:"Valid JSON is required.",status:400};}
}
async function rateLimit(db,request,action,limit=8) {
  const ip=String(request.headers.get("CF-Connecting-IP")||"unknown").split(",")[0].trim();
  const key=await digest(ip+"|"+action);
  const now=Date.now(),window=15*60*1000;
  const row=await db.prepare(`INSERT INTO saas_auth_rate_limits(rate_key,window_start,attempts) VALUES(?,?,1)
    ON CONFLICT(rate_key) DO UPDATE SET
      attempts=CASE WHEN saas_auth_rate_limits.window_start+?<=excluded.window_start THEN 1 ELSE saas_auth_rate_limits.attempts+1 END,
      window_start=CASE WHEN saas_auth_rate_limits.window_start+?<=excluded.window_start THEN excluded.window_start ELSE saas_auth_rate_limits.window_start END
    RETURNING attempts`).bind(key,now,window,window).first();
  return Number(row?.attempts||0)>limit;
}
async function issueSaasSession(userId,tenantId,secret) {
  const now=Math.floor(Date.now()/1000);
  const payload=b64url(enc.encode(JSON.stringify({userId,tenantId,iat:now,exp:now+SAAS_SESSION_SECONDS,nonce:crypto.randomUUID()})));
  return payload+"."+b64url(await hmac(payload,secret));
}
async function getSaasSession(request,env) {
  const secret=String(env.SESSION_SIGNING_SECRET||"");
  if(secret.length<32)return null;
  const parts=cookie(request).split(".");
  if(parts.length!==2)return null;
  let supplied; try{supplied=fromB64url(parts[1]);}catch{return null;}
  if(!constantEqual(await hmac(parts[0],secret),supplied))return null;
  try {
    const data=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    if(!data.userId||!data.tenantId||!Number.isFinite(data.exp)||data.exp<=Math.floor(Date.now()/1000))return null;
    const row=await env.DB.prepare(`SELECT u.id,u.email,u.status,m.role,t.id AS tenant_id,t.display_name,t.status AS tenant_status
      FROM saas_users u JOIN saas_memberships m ON m.user_id=u.id
      JOIN saas_tenants t ON t.id=m.tenant_id
      WHERE u.id=? AND t.id=? AND u.status='active' AND u.email_verified_at IS NOT NULL
      AND m.status='active' AND t.status='active' LIMIT 1`).bind(data.userId,data.tenantId).first();
    return row?{user_id:row.id,email:row.email,tenant_id:row.tenant_id,tenant_name:row.display_name,role:row.role,exp:data.exp,nonce:data.nonce}:null;
  } catch{return null;}
}

export async function ensureSaasSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_tenants (
      id TEXT PRIMARY KEY, display_name TEXT NOT NULL,
      tenant_type TEXT NOT NULL CHECK(tenant_type IN ('owner_internal','customer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','deleting','deleted')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
      email_verified_at TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','locked','deleted')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_login_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_memberships (
      tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(tenant_id,user_id),
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(user_id) REFERENCES saas_users(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_plan_catalog (
      plan_key TEXT PRIMARY KEY, display_name TEXT NOT NULL, plan_type TEXT NOT NULL CHECK(plan_type IN ('internal','public')),
      price_minor INTEGER NOT NULL DEFAULT 0 CHECK(price_minor>=0), currency TEXT NOT NULL DEFAULT 'PKR',
      interval_unit TEXT CHECK(interval_unit IN ('month','year') OR interval_unit IS NULL),
      limits_json TEXT NOT NULL, features_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_subscriptions (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL UNIQUE, plan_key TEXT NOT NULL,
      provider TEXT, provider_customer_id TEXT, provider_subscription_id TEXT UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('internal','trialing','active','past_due','cancelled','expired','incomplete')),
      current_period_start TEXT, current_period_end TEXT, cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(plan_key) REFERENCES saas_plan_catalog(plan_key)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_usage_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT NOT NULL, metric_key TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity>0), period_key TEXT NOT NULL, idempotency_key TEXT NOT NULL,
      metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(tenant_id,metric_key,period_key,idempotency_key), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_payment_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, provider TEXT NOT NULL, provider_event_id TEXT NOT NULL,
      tenant_id TEXT, event_type TEXT NOT NULL, verified_at TEXT NOT NULL, processed_at TEXT,
      processing_status TEXT NOT NULL DEFAULT 'received' CHECK(processing_status IN ('received','processed','ignored','failed')),
      payload_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(provider,provider_event_id), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_platform_connections (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube','threads','google_business','linkedin','pinterest','bluesky','mastodon','telegram','reddit','x')),
      external_account_id TEXT NOT NULL, external_account_label TEXT, token_ciphertext TEXT NOT NULL,
      token_key_version INTEGER NOT NULL DEFAULT 1, granted_scopes TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected'
        CHECK(connection_status IN ('connected','expired','revoked','needs_review','error')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(tenant_id,platform,external_account_id), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT, actor_user_id TEXT,
      action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT,
      outcome TEXT NOT NULL CHECK(outcome IN ('success','denied','failure')),
      metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(actor_user_id) REFERENCES saas_users(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_email_tokens (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('verify_email','password_reset')),
      expires_at INTEGER NOT NULL, used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES saas_users(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_auth_rate_limits (
      rate_key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_oauth_states (
      state_hash TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, platform TEXT NOT NULL, redirect_uri TEXT NOT NULL,
      pkce_verifier_ciphertext TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS saas_social_posts (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, platform TEXT NOT NULL,
      content TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','queued','published','failed','cancelled')),
      scheduled_at TEXT, published_at TEXT, provider_post_id TEXT, error_code TEXT,
      created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(created_by) REFERENCES saas_users(id)
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_memberships_user ON saas_memberships(user_id,status)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_usage_period ON saas_usage_ledger(tenant_id,metric_key,period_key)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_connections_tenant ON saas_platform_connections(tenant_id,platform,connection_status)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_posts_tenant_date ON saas_social_posts(tenant_id,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_tokens_expiry ON saas_email_tokens(expires_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_saas_oauth_expiry ON saas_oauth_states(expires_at)")
  ]);
  for (const p of PLAN_SEEDS) {
    await db.prepare(`INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES(?,?,?,?,'PKR',?,?,?,1) ON CONFLICT(plan_key) DO NOTHING`)
      .bind(p.key,p.name,p.type,p.price,p.type==="internal"?null:"month",JSON.stringify(p.limits),JSON.stringify(p.features)).run();
  }
  return {ok:true,tables:13,plans_seeded:PLAN_SEEDS.length};
}

export async function listPublicSaasPlans(db) {
  const rows=await db.prepare("SELECT plan_key,display_name,price_minor,currency,interval_unit,limits_json,features_json FROM saas_plan_catalog WHERE plan_type='public' AND active=1 ORDER BY price_minor").all();
  return (rows.results||[]).map(row=>({key:row.plan_key,name:row.display_name,price_minor:Number(row.price_minor),currency:row.currency,interval:row.interval_unit,limits:JSON.parse(row.limits_json),features:JSON.parse(row.features_json)}));
}

export async function getTenantEntitlement(db,tenantId) {
  if(typeof tenantId!=="string"||!tenantId.trim()||tenantId.length>128)return null;
  const row=await db.prepare(`SELECT t.id,t.tenant_type,t.status AS tenant_status,s.plan_key,s.status AS subscription_status,p.limits_json,p.features_json,p.price_minor,p.currency
    FROM saas_tenants t JOIN saas_subscriptions s ON s.tenant_id=t.id JOIN saas_plan_catalog p ON p.plan_key=s.plan_key WHERE t.id=? LIMIT 1`).bind(tenantId).first();
  if(!row||row.tenant_status!=="active")return null;
  const internal=row.tenant_type==="owner_internal"&&row.plan_key==="owner_internal"&&row.subscription_status==="internal";
  const paid=["active","trialing"].includes(row.subscription_status);
  if(!internal&&!paid&&row.plan_key!=="free")return null;
  return {tenant_id:row.id,plan_key:row.plan_key,is_internal:internal,limits:JSON.parse(row.limits_json),features:JSON.parse(row.features_json)};
}

export async function reserveTenantUsage(db,{tenantId,metric,quantity=1,periodKey,idempotencyKey}) {
  if(![tenantId,metric,periodKey,idempotencyKey].every(x=>typeof x==="string"&&x.length>0&&x.length<=160))return {ok:false,error:"Invalid usage reservation."};
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100000)return {ok:false,error:"Invalid quantity."};
  const entitlement=await getTenantEntitlement(db,tenantId);
  if(!entitlement)return {ok:false,error:"Active tenant entitlement required.",status:403};
  if(entitlement.is_internal)return {ok:true,exempt:true,plan_key:entitlement.plan_key};
  const limit=Number(entitlement.limits[metric]);
  if(!Number.isSafeInteger(limit)||limit<0)return {ok:false,error:"Metric is not available on this plan.",status:403};
  const result=await db.prepare(`INSERT INTO saas_usage_ledger(tenant_id,metric_key,quantity,period_key,idempotency_key)
    SELECT ?,?,?,?,? WHERE COALESCE((SELECT SUM(quantity) FROM saas_usage_ledger WHERE tenant_id=? AND metric_key=? AND period_key=?),0)+? <= ?
    ON CONFLICT(tenant_id,metric_key,period_key,idempotency_key) DO NOTHING`).bind(tenantId,metric,quantity,periodKey,idempotencyKey,tenantId,metric,periodKey,quantity,limit).run();
  if(Number(result.meta?.changes||0)===1)return {ok:true,reserved:true,limit};
  const existing=await db.prepare("SELECT quantity FROM saas_usage_ledger WHERE tenant_id=? AND metric_key=? AND period_key=? AND idempotency_key=?").bind(tenantId,metric,periodKey,idempotencyKey).first();
  if(existing)return {ok:true,reserved:false,duplicate:true,quantity:Number(existing.quantity),limit};
  const used=await db.prepare("SELECT COALESCE(SUM(quantity),0) AS total FROM saas_usage_ledger WHERE tenant_id=? AND metric_key=? AND period_key=?").bind(tenantId,metric,periodKey).first();
  return {ok:false,error:"Plan usage limit reached.",status:429,used:Number(used?.total||0),limit};
}

function pageHtml() {
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PakThai Social — Publishing workspace</title><style>
 body{font-family:Inter,system-ui,Arial,sans-serif;background:#f5f7fb;color:#172033;margin:0}main{max-width:960px;margin:40px auto;padding:20px}h1{margin-bottom:6px}.muted{color:#65718a}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}.card{background:white;border:1px solid #e0e5ee;border-radius:14px;padding:18px}input,textarea,select,button{box-sizing:border-box;width:100%;padding:11px;margin:6px 0 12px;border:1px solid #ccd4e1;border-radius:8px;font:inherit}button{background:#172d52;color:white;font-weight:700;cursor:pointer}button.secondary{background:white;color:#172d52}pre{white-space:pre-wrap;overflow-wrap:anywhere}.hidden{display:none}.plan{border-bottom:1px solid #e8edf4;padding:10px 0}small{color:#65718a}</style></head><body><main><h1>PakThai Social</h1><p class="muted">One workspace for your social publishing. Start free with 5 connected accounts and 60 platform-posts each month.</p><div id="message" role="status"></div><section id="auth" class="grid"><form id="signup" class="card"><h2>Create free account</h2><label>Business / workspace name</label><input name="name" required maxlength="100"><label>Email</label><input name="email" type="email" required maxlength="254"><label>Password (12+ characters)</label><input name="password" type="password" required minlength="12" maxlength="128"><button disabled>Create free account (not open yet)</button></form><form id="login" class="card"><h2>Sign in</h2><label>Email</label><input name="email" type="email" required><label>Password</label><input name="password" type="password" required><button>Sign in</button><small>Email verification is required before first login.</small></form></section><section id="app" class="hidden"><div class="card"><h2 id="welcome">Your workspace</h2><button id="logout" class="secondary">Sign out</button><div id="stats"></div></div><aside id="sponsor" class="card hidden" aria-label="Sponsored promotion"><small>SPONSORED · PAKTHAI TECH</small><h2>Discover technology deals and PC upgrades</h2><p class="muted">Explore the PakThai Tech Store for current products, listings and PC components.</p><a href="https://pakthai-tech-store.pages.dev/" target="_blank" rel="noopener noreferrer">Visit PakThai Tech Store →</a></aside><div class="grid"><form id="newpost" class="card"><h2>New draft</h2><label>Platform</label><select name="platform"><option>facebook</option><option>instagram</option><option>tiktok</option><option>youtube</option><option>threads</option><option>google_business</option><option>linkedin</option><option>pinterest</option><option>bluesky</option><option>mastodon</option><option>telegram</option></select><label>Caption / post text</label><textarea name="content" rows="5" maxlength="5000" required></textarea><button>Save draft</button></form><div class="card"><h2>Recent drafts</h2><div id="posts"></div><small>Publishing and account OAuth are being prepared. Drafts are private to your workspace.</small></div></div></section><section class="card"><h2>Plans</h2><div id="plans">Loading plans…</div></section></main><script>
 const $=s=>document.querySelector(s), msg=t=>$('#message').textContent=t;
 async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin'});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Request failed');return j;}
 async function refresh(){const m=await api('/api/saas/auth/me');if(!m.authenticated){$('#auth').classList.remove('hidden');$('#app').classList.add('hidden');return;}$('#auth').classList.add('hidden');$('#app').classList.remove('hidden');$('#welcome').textContent='Welcome, '+m.workspace;const d=await api('/api/saas/dashboard');$('#stats').textContent='Plan: '+d.plan.name+' · Accounts: '+d.connections+'/'+d.limits.accounts+' · Drafts: '+d.drafts+'/'+d.limits.drafts+' · Posts/month: '+d.posts+'/'+d.limits.posts;$('#sponsor').classList.toggle('hidden',!d.plan.features?.sponsored_placements);const p=await api('/api/saas/posts');$('#posts').innerHTML=p.posts.map(x=>'<div class="plan"><b>'+x.platform+'</b> · '+x.status+'<p></p></div>').join('')||'No drafts yet';}
 $('#signup').onsubmit=async e=>{e.preventDefault();try{const d=Object.fromEntries(new FormData(e.target));await api('/api/saas/auth/signup',d);msg('Account created. Check your email for the verification link.');e.target.reset();}catch(x){msg(x.message)}};
 $('#login').onsubmit=async e=>{e.preventDefault();try{const d=Object.fromEntries(new FormData(e.target));await api('/api/saas/auth/login',d);msg('Signed in.');await refresh();}catch(x){msg(x.message)}};
 $('#logout').onclick=async()=>{try{await api('/api/saas/auth/logout',{});await refresh();}catch(x){msg(x.message)}};
 $('#newpost').onsubmit=async e=>{e.preventDefault();try{await api('/api/saas/posts',Object.fromEntries(new FormData(e.target)));msg('Draft saved.');e.target.reset();await refresh();}catch(x){msg(x.message)}};
 async function loadPlans(){try{const p=await api('/api/saas/plans');$('#signup button').disabled=!p.public_signup_enabled;$('#signup button').textContent=p.public_signup_enabled?'Create free account':'Public signup opens after beta approval';$('#plans').innerHTML=p.plans.map(x=>'<div class="plan"><b>'+x.name+'</b> · '+(x.price_minor===0?'Free':'PKR '+(x.price_minor/100).toLocaleString()+'/month')+'<br><small>'+x.limits.accounts+' accounts · '+x.limits.posts+' posts/month</small></div>').join('');}catch(e){$('#plans').textContent=e.message;}}
 loadPlans();refresh().catch(e=>msg(e.message));
 </script></body></html>`;
}
function verifyHtml(token) {
 const safe=String(token||"").replace(/[^A-Za-z0-9_-]/g,"");
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verify PakThai Social account</title></head><body style="font-family:Arial,sans-serif;max-width:600px;margin:50px auto;padding:20px"><h1>Verify your email</h1><p id="m">Confirming your email address…</p><script>fetch('/api/saas/auth/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:'${safe}'})}).then(async r=>{const j=await r.json();document.getElementById('m').textContent=j.message||j.error||'Verification complete';}).catch(()=>document.getElementById('m').textContent='Verification could not be completed.');</script></body></html>`;
}

export async function handleSaasPublicRoute(request,env) {
 const url=new URL(request.url),path=url.pathname;
 if(path==="/saas"&&request.method==="GET")return new Response(pageHtml(),{headers:{"content-type":"text/html;charset=UTF-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'"}});
 if(path==="/saas/verify"&&request.method==="GET")return new Response(verifyHtml(url.searchParams.get("token")),{headers:{"content-type":"text/html;charset=UTF-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; connect-src 'self'"}});
 if(path==="/api/saas/plans"&&request.method==="GET"){
   const plans=PLAN_SEEDS.filter(p=>p.type==="public").map(p=>({key:p.key,name:p.name,price_minor:p.price,currency:"PKR",interval:p.type==="internal"?null:"month",limits:p.limits,features:p.features}));
   return json({ok:true,currency:"PKR",billing_live:false,public_signup_enabled:String(env.SAAS_PUBLIC_SIGNUP_ENABLED||"").toLowerCase()==="true",plans},200,{"Cache-Control":"public, max-age=300"});
 }
 if(path==="/api/saas/auth/signup"&&request.method==="POST"&&String(env.SAAS_PUBLIC_SIGNUP_ENABLED||"").toLowerCase()!=="true")return json({ok:false,error:"Public registration is not open yet."},403);
 if(path!=="/api/saas/plans"&&!path.startsWith("/api/saas/auth/")&&!path.startsWith("/api/saas/dashboard")&&!path.startsWith("/api/saas/posts")&&!path.startsWith("/api/saas/connections"))return null;
 if(!env.DB)return json({ok:false,error:"SaaS database is unavailable."},503);
 if(path==="/api/saas/plans"&&request.method==="GET"){
   const plans=await listPublicSaasPlans(env.DB);
   return json({ok:true,currency:"PKR",billing_live:false,public_signup_enabled:String(env.SAAS_PUBLIC_SIGNUP_ENABLED||"").toLowerCase()==="true",plans},200,{"Cache-Control":"public, max-age=300"});
 }
 if(path==="/api/saas/auth/signup"&&request.method==="POST"){
   if(String(env.SAAS_PUBLIC_SIGNUP_ENABLED||"").toLowerCase()!=="true")return json({ok:false,error:"Public registration is not open yet."},403);
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   if(await rateLimit(env.DB,request,"signup",4))return json({ok:false,error:"Too many signup attempts. Try again in 15 minutes."},429,{"Retry-After":"900"});
   const parsed=await parseBody(request);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
   const name=String(parsed.body.name||"").trim(),email=String(parsed.body.email||"").trim().toLowerCase(),password=String(parsed.body.password||"");
   if(!name||name.length>100||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<12||password.length>128)return json({ok:false,error:"Enter a workspace name, valid email and password of 12–128 characters."},400);
   if(String(env.SESSION_SIGNING_SECRET||"").length<32)return json({ok:false,error:"Customer authentication is not securely configured yet."},503);
   const existing=await env.DB.prepare("SELECT id FROM saas_users WHERE email=?").bind(email).first();
   if(existing)return json({ok:false,error:"An account already exists for this email. Sign in or use account recovery."},409);
   const userId=crypto.randomUUID(),tenantId=crypto.randomUUID(),subId=crypto.randomUUID(),token=b64url(crypto.getRandomValues(new Uint8Array(32))),tokenHash=await digest(token),now=Date.now();
   const verifyUrl=url.origin+"/saas/verify?token="+encodeURIComponent(token);
   try{
     await env.DB.batch([
       env.DB.prepare("INSERT INTO saas_users(id,email,password_hash,status) VALUES(?,?,?,'pending')").bind(userId,email,await passwordHash(password)),
       env.DB.prepare("INSERT INTO saas_tenants(id,display_name,tenant_type,status) VALUES(?,?,'customer','active')").bind(tenantId,name),
       env.DB.prepare("INSERT INTO saas_memberships(tenant_id,user_id,role,status) VALUES(?,?,'owner','active')").bind(tenantId,userId),
       env.DB.prepare("INSERT INTO saas_subscriptions(id,tenant_id,plan_key,status) VALUES(?,?,'free','active')").bind(subId,tenantId),
       env.DB.prepare("INSERT INTO saas_email_tokens(token_hash,user_id,purpose,expires_at) VALUES(?,?,'verify_email',?)").bind(tokenHash,userId,now+24*60*60*1000)
     ]);
     await sendAccountSecurityEmail(env,email,"Verify your PakThai Social account","Welcome to PakThai Social. Verify your email within 24 hours using this one-time link:\n"+verifyUrl+"\n\nIf you did not create this account, ignore this email.");
   }catch(e){
     await env.DB.batch([
       env.DB.prepare("DELETE FROM saas_email_tokens WHERE token_hash=?").bind(tokenHash),
       env.DB.prepare("DELETE FROM saas_subscriptions WHERE tenant_id=?").bind(tenantId),
       env.DB.prepare("DELETE FROM saas_memberships WHERE tenant_id=?").bind(tenantId),
       env.DB.prepare("DELETE FROM saas_tenants WHERE id=?").bind(tenantId),
       env.DB.prepare("DELETE FROM saas_users WHERE id=?").bind(userId)
     ]).catch(()=>{});
     return json({ok:false,error:"Account setup email could not be sent. Please try later; no account was activated."},503);
   }
   return json({ok:true,message:"Account created. Check your email for the verification link."},201);
 }
 if(path==="/api/saas/auth/verify"&&request.method==="POST"){
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   const parsed=await parseBody(request);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
   const token=String(parsed.body.token||"");if(token.length<30||token.length>200)return json({ok:false,error:"Verification link is invalid or expired."},400);
   const hash=await digest(token),row=await env.DB.prepare("SELECT user_id FROM saas_email_tokens WHERE token_hash=? AND purpose='verify_email' AND used_at IS NULL AND expires_at>?").bind(hash,Date.now()).first();
   if(!row)return json({ok:false,error:"Verification link is invalid, expired or already used."},400);
   const updated=await env.DB.prepare("UPDATE saas_users SET email_verified_at=CURRENT_TIMESTAMP,status='active' WHERE id=? AND status='pending'").bind(row.user_id).run();
   if(!updated.meta?.changes)return json({ok:false,error:"Account is already verified or unavailable."},409);
   await env.DB.prepare("UPDATE saas_email_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL").bind(Date.now(),hash).run();
   return json({ok:true,message:"Email verified. You can now sign in to PakThai Social."});
 }
 if(path==="/api/saas/auth/login"&&request.method==="POST"){
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   if(await rateLimit(env.DB,request,"login",8))return json({ok:false,error:"Too many login attempts. Try again in 15 minutes."},429,{"Retry-After":"900"});
   const parsed=await parseBody(request);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
   const email=String(parsed.body.email||"").trim().toLowerCase(),password=String(parsed.body.password||"");
   const row=await env.DB.prepare("SELECT id,email,password_hash,status,email_verified_at FROM saas_users WHERE email=?").bind(email).first();
   if(!row||row.status!=="active"||!row.email_verified_at||!await passwordVerify(password,row.password_hash))return json({ok:false,error:"Invalid login or email verification is incomplete."},401);
   const membership=await env.DB.prepare("SELECT m.tenant_id,t.display_name FROM saas_memberships m JOIN saas_tenants t ON t.id=m.tenant_id WHERE m.user_id=? AND m.status='active' AND t.status='active' ORDER BY m.created_at LIMIT 1").bind(row.id).first();
   if(!membership)return json({ok:false,error:"No active workspace is available."},403);
   const session=await issueSaasSession(row.id,membership.tenant_id,env.SESSION_SIGNING_SECRET);
   await env.DB.prepare("UPDATE saas_users SET last_login_at=CURRENT_TIMESTAMP WHERE id=?").bind(row.id).run();
   return json({ok:true,workspace:membership.display_name},200,{"Set-Cookie":cookieHeader(session,SAAS_SESSION_SECONDS)});
 }
 if(path==="/api/saas/auth/logout"&&request.method==="POST"){
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   return json({ok:true},200,{"Set-Cookie":cookieHeader("",0)});
 }
 if(path==="/api/saas/auth/me"&&request.method==="GET"){
   const session=await getSaasSession(request,env);
   return json({authenticated:!!session,workspace:session?.tenant_name||null,email:session?.email||null,role:session?.role||null});
 }
 const session=await getSaasSession(request,env);
 if(!session)return json({ok:false,error:"Customer sign-in required."},401);
 const entitlement=await getTenantEntitlement(env.DB,session.tenant_id);
 if(!entitlement)return json({ok:false,error:"Workspace entitlement is inactive."},403);
 if(path==="/api/saas/dashboard"&&request.method==="GET"){
   const [connections,drafts,period]=await Promise.all([
     env.DB.prepare("SELECT COUNT(*) AS n FROM saas_platform_connections WHERE tenant_id=? AND connection_status='connected'").bind(session.tenant_id).first(),
     env.DB.prepare("SELECT COUNT(*) AS n FROM saas_social_posts WHERE tenant_id=? AND status='draft'").bind(session.tenant_id).first(),
     env.DB.prepare("SELECT COALESCE(SUM(quantity),0) AS n FROM saas_usage_ledger WHERE tenant_id=? AND metric_key='posts' AND period_key=?").bind(session.tenant_id,new Date().toISOString().slice(0,7)).first()
   ]);
   const plan=(await listPublicSaasPlans(env.DB)).find(p=>p.key===entitlement.plan_key)||{key:entitlement.plan_key,name:"Internal"};
   return json({ok:true,workspace:session.tenant_name,plan,limits:entitlement.limits,connections:Number(connections?.n||0),drafts:Number(drafts?.n||0),posts:Number(period?.n||0)});
 }
 if(path==="/api/saas/connections"&&request.method==="GET"){
   const rows=await env.DB.prepare("SELECT id,platform,external_account_id,external_account_label,connection_status,token_expires_at,created_at FROM saas_platform_connections WHERE tenant_id=? ORDER BY created_at DESC").bind(session.tenant_id).all();
   return json({ok:true,connections:rows.results||[],oauth_ready:false});
 }
 if(path==="/api/saas/posts"&&request.method==="GET"){
   const rows=await env.DB.prepare("SELECT id,platform,content,status,scheduled_at,published_at,created_at,updated_at FROM saas_social_posts WHERE tenant_id=? ORDER BY created_at DESC LIMIT 100").bind(session.tenant_id).all();
   return json({ok:true,posts:rows.results||[]});
 }
 if(path==="/api/saas/posts"&&request.method==="POST"){
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   const parsed=await parseBody(request);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
   const platform=String(parsed.body.platform||"").toLowerCase(),content=String(parsed.body.content||"").trim();
   if(!PLATFORMS.has(platform)||!content||content.length>5000)return json({ok:false,error:"Choose a supported platform and enter text up to 5,000 characters."},400);
   const id=crypto.randomUUID();
   const inserted=await env.DB.prepare("INSERT INTO saas_social_posts(id,tenant_id,platform,content,status,created_by) SELECT ?,?,?,?,'draft',? WHERE (SELECT COUNT(*) FROM saas_social_posts WHERE tenant_id=? AND status='draft') < ?").bind(id,session.tenant_id,platform,content,session.user_id,session.tenant_id,Number(entitlement.limits.drafts||0)).run();
   if(!inserted.meta?.changes)return json({ok:false,error:"Draft limit reached for this plan."},429);
   return json({ok:true,id,status:"draft",publishing_enabled:false},201);
 }
 if(path.startsWith("/api/saas/posts/")&&request.method==="DELETE"){
   if(!originOk(request,url))return json({ok:false,error:"Same-origin request required."},403);
   const id=path.slice("/api/saas/posts/".length);
   if(!/^[0-9a-f-]{36}$/i.test(id))return json({ok:false,error:"Invalid draft ID."},400);
   const result=await env.DB.prepare("DELETE FROM saas_social_posts WHERE id=? AND tenant_id=? AND status IN ('draft','failed','cancelled')").bind(id,session.tenant_id).run();
   return result.meta?.changes?json({ok:true,deleted:true}):json({ok:false,error:"Draft not found or cannot be deleted."},404);
 }
 return json({ok:false,error:"Not found."},404);
}

function tokenEncryptionKey(env) {
  const raw=String(env.SOCIAL_TOKEN_ENCRYPTION_KEY||"");
  if(!raw)return null;
  try{const key=fromB64url(raw);return key.length===32?key:null;}catch{return null;}
}
async function encryptTokenPayload(env,value) {
  const raw=tokenEncryptionKey(env);
  if(!raw)throw new Error("Social token encryption key is not configured.");
  const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify(value))));
  return "v1."+b64url(iv)+"."+b64url(ciphertext);
}
async function decryptTokenPayload(env,value) {
  const raw=tokenEncryptionKey(env);
  if(!raw)throw new Error("Social token encryption key is not configured.");
  const [version,ivPart,cipherPart]=String(value||"").split(".");
  if(version!=="v1"||!ivPart||!cipherPart)throw new Error("Encrypted token format is invalid.");
  const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
  const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromB64url(ivPart)},key,fromB64url(cipherPart));
  return JSON.parse(new TextDecoder().decode(clear));
}

export async function storeSaasPlatformConnection(db,env,{tenantId,platform,externalAccountId,label="",token,scopes=[],expiresAt=null}) {
  if(!PLATFORMS.has(String(platform||""))||typeof externalAccountId!=="string"||!externalAccountId.trim()||externalAccountId.length>300)return {ok:false,error:"Invalid platform account details."};
  if(!token||typeof token!=="object"||typeof token.access_token!=="string"||!token.access_token||token.access_token.length>16000)return {ok:false,error:"A valid provider access token is required."};
  const entitlement=await getTenantEntitlement(db,tenantId);
  if(!entitlement)return {ok:false,error:"Active tenant entitlement required.",status:403};
  const existing=await db.prepare("SELECT id FROM saas_platform_connections WHERE tenant_id=? AND platform=? AND external_account_id=?").bind(tenantId,platform,externalAccountId).first();
  if(!existing){
    const count=await db.prepare("SELECT COUNT(*) AS n FROM saas_platform_connections WHERE tenant_id=? AND connection_status IN ('connected','needs_review')").bind(tenantId).first();
    if(Number(count?.n||0)>=Number(entitlement.limits.accounts||0))return {ok:false,error:"Connected-account limit reached for this plan.",status:429};
  }
  let encrypted;
  try{encrypted=await encryptTokenPayload(env,token);}catch(e){return {ok:false,error:e.message,status:503};}
  const id=existing?.id||crypto.randomUUID();
  await db.prepare(`INSERT INTO saas_platform_connections(id,tenant_id,platform,external_account_id,external_account_label,token_ciphertext,token_key_version,granted_scopes,token_expires_at,connection_status)
    VALUES(?,?,?,?,?,?,1,?,?, 'connected')
    ON CONFLICT(tenant_id,platform,external_account_id) DO UPDATE SET external_account_label=excluded.external_account_label,
    token_ciphertext=excluded.token_ciphertext,token_key_version=1,granted_scopes=excluded.granted_scopes,
    token_expires_at=excluded.token_expires_at,connection_status='connected',updated_at=CURRENT_TIMESTAMP`)
    .bind(id,tenantId,platform,externalAccountId,String(label||"").slice(0,200),encrypted,Array.isArray(scopes)?scopes.filter(x=>typeof x==="string").join(" ").slice(0,2000):"",expiresAt).run();
  return {ok:true,id,platform,external_account_id:externalAccountId,encrypted:true};
}

export async function createSaasOAuthState(db,env,{tenantId,platform,redirectUri}) {
  if(!PLATFORMS.has(String(platform||""))||typeof redirectUri!=="string"||!redirectUri.startsWith("https://")||redirectUri.length>500)return {ok:false,error:"Invalid OAuth request."};
  const entitlement=await getTenantEntitlement(db,tenantId);
  if(!entitlement)return {ok:false,error:"Active tenant entitlement required.",status:403};
  const state=b64url(crypto.getRandomValues(new Uint8Array(32)));
  const verifier=b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(verifier))));
  let encrypted;
  try{encrypted=await encryptTokenPayload(env,{verifier});}catch(e){return {ok:false,error:e.message,status:503};}
  const stateHash=await digest(state),expires=Date.now()+10*60*1000;
  await db.prepare("DELETE FROM saas_oauth_states WHERE expires_at<=? OR used_at IS NOT NULL").bind(Date.now()).run();
  await db.prepare("INSERT INTO saas_oauth_states(state_hash,tenant_id,platform,redirect_uri,pkce_verifier_ciphertext,expires_at) VALUES(?,?,?,?,?,?)")
    .bind(stateHash,tenantId,platform,redirectUri,encrypted,expires).run();
  return {ok:true,state,code_verifier:verifier,code_challenge:challenge,code_challenge_method:"S256",expires_at:expires};
}

export async function consumeSaasOAuthState(db,env,state) {
  if(typeof state!=="string"||state.length<30||state.length>200)return null;
  const hash=await digest(state);
  const row=await db.prepare("SELECT tenant_id,platform,redirect_uri,pkce_verifier_ciphertext FROM saas_oauth_states WHERE state_hash=? AND expires_at>? AND used_at IS NULL").bind(hash,Date.now()).first();
  if(!row)return null;
  const updated=await db.prepare("UPDATE saas_oauth_states SET used_at=? WHERE state_hash=? AND used_at IS NULL AND expires_at>?").bind(Date.now(),hash,Date.now()).run();
  if(!updated.meta?.changes)return null;
  try{
    const secret=await decryptTokenPayload(env,row.pkce_verifier_ciphertext);
    return {tenant_id:row.tenant_id,platform:row.platform,redirect_uri:row.redirect_uri,code_verifier:secret.verifier};
  }catch{return null;}
}
