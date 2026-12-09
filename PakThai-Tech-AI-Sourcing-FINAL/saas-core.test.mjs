import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { ensureSaasSchema, listPublicSaasPlans, reserveTenantUsage, getTenantEntitlement } from "./src/saas-core.js";

function d1(db) {
  return {
    prepare(sql) {
      let values=[];
      const statement={
        bind(...args) { values=args; return statement; },
        async run() { const r=db.prepare(sql).run(...values); return {meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid||0)}}; },
        async first() { return db.prepare(sql).get(...values)||null; },
        async all() { return {results:db.prepare(sql).all(...values)}; }
      };
      return statement;
    },
    async batch(statements) { return statements.map(s=>db.prepare(s.sql).run(...(s.values||[]))); }
  };
}

async function setup() {
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  const adapter={
    prepare(sql) {
      let values=[];
      const statement={
        sql,values,
        bind(...args) { values=args; statement.values=args; return statement; },
        async run() { const r=sqlite.prepare(sql).run(...values); return {meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid||0)}}; },
        async first() { return sqlite.prepare(sql).get(...values)||null; },
        async all() { return {results:sqlite.prepare(sql).all(...values)}; }
      }; return statement;
    },
    async batch(statements) { return statements.map(s=>sqlite.prepare(s.sql).run(...(s.values||[]))); }
  };
  await ensureSaasSchema(adapter);
  return {sqlite,db:adapter};
}

test("SaaS schema seeds configurable public plans and internal owner plan", async()=>{
  const {db}=await setup();
  const plans=await listPublicSaasPlans(db);
  assert.deepEqual(plans.map(p=>p.key),["free","starter","growth","agency"]);
  assert.equal(plans[0].limits.accounts,5);
  assert.equal(plans[0].limits.posts,60);
  assert.equal(plans[0].price_minor,0);
  assert.equal(plans[0].features.sponsored_placements,true);
  assert.equal(plans[0].features.ad_free,false);
  assert.equal(plans[1].features.sponsored_placements,false);
  assert.equal(plans[1].features.ad_free,true);
});

test("tenant usage is isolated, quota-limited and idempotent", async()=>{
  const {db}=await setup();
  await db.prepare("INSERT INTO saas_tenants(id,display_name,tenant_type) VALUES('tenant-a','A','customer'),('tenant-b','B','customer')").run();
  await db.prepare("INSERT INTO saas_subscriptions(id,tenant_id,plan_key,status) VALUES('sub-a','tenant-a','free','active'),('sub-b','tenant-b','free','active')").run();
  const first=await reserveTenantUsage(db,{tenantId:"tenant-a",metric:"posts",quantity:59,periodKey:"2026-11",idempotencyKey:"batch-1"});
  assert.equal(first.ok,true);
  const duplicate=await reserveTenantUsage(db,{tenantId:"tenant-a",metric:"posts",quantity:59,periodKey:"2026-11",idempotencyKey:"batch-1"});
  assert.equal(duplicate.duplicate,true);
  const denied=await reserveTenantUsage(db,{tenantId:"tenant-a",metric:"posts",quantity:2,periodKey:"2026-11",idempotencyKey:"batch-2"});
  assert.equal(denied.ok,false);
  assert.equal(denied.status,429);
  const otherTenant=await reserveTenantUsage(db,{tenantId:"tenant-b",metric:"posts",quantity:60,periodKey:"2026-11",idempotencyKey:"other"});
  assert.equal(otherTenant.ok,true);
});

test("PakThai internal owner entitlement is exempt from metering", async()=>{
  const {db}=await setup();
  await db.prepare("INSERT INTO saas_tenants(id,display_name,tenant_type) VALUES('pakthai-owner','PakThai Tech','owner_internal')").run();
  await db.prepare("INSERT INTO saas_subscriptions(id,tenant_id,plan_key,status) VALUES('sub-owner','pakthai-owner','owner_internal','internal')").run();
  const entitlement=await getTenantEntitlement(db,"pakthai-owner");
  assert.equal(entitlement.is_internal,true);
  const usage=await reserveTenantUsage(db,{tenantId:"pakthai-owner",metric:"posts",quantity:100000,periodKey:"2026-11",idempotencyKey:"owner-run"});
  assert.equal(usage.ok,true);
  assert.equal(usage.exempt,true);
  const rows=await db.prepare("SELECT COUNT(*) AS n FROM saas_usage_ledger").first();
  assert.equal(Number(rows.n),0);
});

test("inactive or unknown tenant cannot reserve usage", async()=>{
  const {db}=await setup();
  const missing=await reserveTenantUsage(db,{tenantId:"unknown",metric:"posts",quantity:1,periodKey:"2026-11",idempotencyKey:"x"});
  assert.equal(missing.ok,false);
  assert.equal(missing.status,403);
});

test("customer signup, email verification, login and tenant-isolated drafts", async()=>{
  const {sqlite,db}=await setup();
  sqlite.exec("CREATE TABLE gmail_oauth(id INTEGER PRIMARY KEY,refresh_token TEXT,updated_at TEXT)");
  sqlite.prepare("INSERT INTO gmail_oauth(id,refresh_token) VALUES(1,'mock-refresh')").run();
  const originalFetch=globalThis.fetch;
  let verificationToken="";
  globalThis.fetch=async(input,init={})=>{
    const u=String(input);
    if(u==="https://oauth2.googleapis.com/token")return new Response(JSON.stringify({access_token:"mock-access"}),{status:200,headers:{"content-type":"application/json"}});
    if(u==="https://gmail.googleapis.com/gmail/v1/users/me/messages/send"){
      const raw=JSON.parse(init.body).raw;
      const normalized=raw.replace(/-/g,"+").replace(/_/g,"/");
      const decoded=Buffer.from(normalized+"=".repeat((4-normalized.length%4)%4),"base64").toString("utf8");
      const match=decoded.match(/https:\/\/worker\.test\/saas\/verify\?token=([A-Za-z0-9_-]+)/);
      if(match)verificationToken=decodeURIComponent(match[1]);
      return new Response(JSON.stringify({id:"mock-message"}),{status:200,headers:{"content-type":"application/json"}});
    }
    throw new Error("Unexpected mocked network call: "+u);
  };
  try {
    const env={DB:db,SESSION_SIGNING_SECRET:"saas-test-secret-that-is-at-least-32-characters",GOOGLE_CLIENT_ID:"client",GOOGLE_CLIENT_SECRET:"secret",OUTBOUND_EMAIL_PROVIDER:"gmail",SAAS_PUBLIC_SIGNUP_ENABLED:"true"};
    const origin="https://worker.test";
    const signup=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/auth/signup",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({name:"Tenant A",email:"a@example.com",password:"strong-password-A1"})}),env);
    assert.equal(signup.status,201);
    assert.ok(verificationToken.length>30);
    const verify=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/auth/verify",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({token:verificationToken})}),env);
    assert.equal(verify.status,200);
    const login=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/auth/login",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({email:"a@example.com",password:"strong-password-A1"})}),env);
    assert.equal(login.status,200);
    const cookie=login.headers.get("Set-Cookie").split(";")[0];
    const create=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/posts",{method:"POST",headers:{Origin:origin,Cookie:cookie,"content-type":"application/json"},body:JSON.stringify({platform:"instagram",content:"Tenant A private draft"})}),env);
    assert.equal(create.status,201);
    const created=await create.json();
    const list=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/posts",{headers:{Cookie:cookie}}),env);
    assert.equal(list.status,200);
    const body=await list.json();
    assert.equal(body.posts.length,1);
    assert.equal(body.posts[0].content,"Tenant A private draft");
    const salt=randomBytes(16).toString("base64url");
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode("strong-password-B1"),"PBKDF2",false,["deriveBits"]);
    const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:120000,hash:"SHA-256"},key,256);
    const hash=salt+"."+Buffer.from(bits).toString("base64url");
    await db.prepare("INSERT INTO saas_users(id,email,password_hash,email_verified_at,status) VALUES(?,?,?,?,'active')").bind("user-b","b@example.com",hash,new Date().toISOString()).run();
    await db.prepare("INSERT INTO saas_tenants(id,display_name,tenant_type) VALUES('tenant-b','Tenant B','customer')").run();
    await db.prepare("INSERT INTO saas_memberships(tenant_id,user_id,role,status) VALUES('tenant-b','user-b','owner','active')").run();
    await db.prepare("INSERT INTO saas_subscriptions(id,tenant_id,plan_key,status) VALUES('sub-b','tenant-b','free','active')").run();
    const loginB=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/auth/login",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({email:"b@example.com",password:"strong-password-B1"})}),env);
    assert.equal(loginB.status,200);
    const cookieB=loginB.headers.get("Set-Cookie").split(";")[0];
    const listB=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/posts",{headers:{Cookie:cookieB}}),env);
    assert.deepEqual((await listB.json()).posts,[]);
    const deleteAFromB=await (await import("./src/saas-core.js")).handleSaasPublicRoute(new Request(origin+"/api/saas/posts/"+created.id,{method:"DELETE",headers:{Origin:origin,Cookie:cookieB}}),env);
    assert.equal(deleteAFromB.status,404);
  } finally {
    globalThis.fetch=originalFetch;
    sqlite.close();
  }
});


test("social OAuth state is one-time and provider tokens are encrypted and account-capped", async()=>{
  const {db}=await setup();
  await db.prepare("INSERT INTO saas_tenants(id,display_name,tenant_type) VALUES('tenant-oauth','OAuth tenant','customer')").run();
  await db.prepare("INSERT INTO saas_subscriptions(id,tenant_id,plan_key,status) VALUES('sub-oauth','tenant-oauth','free','active')").run();
  const env={SOCIAL_TOKEN_ENCRYPTION_KEY:randomBytes(32).toString("base64url")};
  const {storeSaasPlatformConnection,createSaasOAuthState,consumeSaasOAuthState}=await import("./src/saas-core.js");
  const state=await createSaasOAuthState(db,env,{tenantId:"tenant-oauth",platform:"instagram",redirectUri:"https://worker.test/oauth/instagram/callback"});
  assert.equal(state.ok,true);
  const consumed=await consumeSaasOAuthState(db,env,state.state);
  assert.equal(consumed.tenant_id,"tenant-oauth");
  assert.equal(consumed.code_verifier,state.code_verifier);
  assert.equal(await consumeSaasOAuthState(db,env,state.state),null);
  for(let i=1;i<=5;i++){
    const saved=await storeSaasPlatformConnection(db,env,{tenantId:"tenant-oauth",platform:"instagram",externalAccountId:"ig-"+i,token:{access_token:"plain-secret-token-"+i,refresh_token:"refresh-"+i},scopes:["instagram_business_content_publishing"]});
    assert.equal(saved.ok,true);
  }
  const over=await storeSaasPlatformConnection(db,env,{tenantId:"tenant-oauth",platform:"instagram",externalAccountId:"ig-6",token:{access_token:"another-token"}});
  assert.equal(over.ok,false);
  assert.equal(over.status,429);
  const stored=await db.prepare("SELECT token_ciphertext FROM saas_platform_connections WHERE tenant_id=? LIMIT 1").bind("tenant-oauth").first();
  assert.ok(!stored.token_ciphertext.includes("plain-secret-token"));
});
