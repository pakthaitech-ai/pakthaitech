import assert from "node:assert/strict";
import test from "node:test";
import worker from "../../src/worker.js";

const env = {
  OWNER_LOGIN_PASSWORD: "engine-monitor-test-password",
  SESSION_SIGNING_SECRET: "engine-monitor-signing-secret-at-least-32-characters",
  DB: {
    prepare(sql) {
      const query = {
        bind() { return query; },
        async all() { return { results: [] }; },
        async first() { return sql.includes("COUNT(*)") ? { n: 0 } : null; },
        async run() { return { meta: { changes: 0, last_row_id: 0 } }; }
      };
      return query;
    },
    async batch() { return []; }
  }
};

test("engine monitor is Owner-protected and reports safe read-only status fields", async () => {
  const denied = await worker.fetch(new Request("https://worker.test/api/dashboard"), env);
  assert.equal(denied.status, 401, "dashboard must remain private without an Owner session");

  const login = await worker.fetch(new Request("https://worker.test/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];

  const response = await worker.fetch(new Request("https://worker.test/api/dashboard", {
    headers: { cookie }
  }), env);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.engine_monitor.catalog_sync.status, "not_run");
  assert.equal(data.engine_monitor.ai_screening.status, "not_run");
  assert.equal(data.engine_monitor.buyer_screening.status, "not_run");
  assert.equal(data.engine_monitor.market_discovery.thailand.status, "not_run");
  assert.equal(data.engine_monitor.market_discovery.south_korea.status, "not_run");
  assert.equal(data.engine_monitor.business_readiness.buyers, 0);
  assert.equal(data.engine_monitor.business_readiness.buyer_prospects, 0);
  assert.equal(data.engine_monitor.business_readiness.opportunities, 0);
  assert.equal(data.engine_monitor.business_readiness.note, "Prospects are unverified leads; buyers, requirements, sellers and opportunities are separate real business records.");
  assert.equal(JSON.stringify(data).includes("SESSION_SIGNING_SECRET"), false);
});


test("FX reference metadata is validated and Owner approval remains required", async () => {
  const login = await worker.fetch(new Request("https://worker.test/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "owner", password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const invalid = await worker.fetch(new Request("https://worker.test/api/settings", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ settings: { thb_to_pkr: 8.1532, krw_to_pkr: 0.2092, fx_reference_date: "2026-12-10", fx_reference_source: "" } })
  }), env);
  assert.equal(invalid.status, 400);
  const invalidDate = await worker.fetch(new Request("https://worker.test/api/settings", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ settings: { fx_reference_date: "2026-02-30", fx_reference_source: "SBP Mark-to-Market Revaluation (READY)" } })
  }), env);
  assert.equal(invalidDate.status, 400);
  const valid = await worker.fetch(new Request("https://worker.test/api/settings", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ settings: { thb_to_pkr: 8.1532, krw_to_pkr: 0.2092, fx_reference_date: "2026-12-10", fx_reference_source: "SBP Mark-to-Market Revaluation (READY)" } })
  }), env);
  assert.equal(valid.status, 200);
  const data = await valid.json();
  assert.equal(data.owner_approval_required, true);
});

test("Master Plan feature center exposes status buttons for U1-U6", async () => {
  const response = await worker.fetch(new Request("https://worker.test/owner"), env);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes("Master Plan - Feature Control Center"));
  for (const id of ["U1", "U2", "U4", "U5", "U6"]) {
    assert.ok(html.includes('openUpgradeFeature(&quot;' + id + '&quot;)'), "missing feature button " + id);
  }
  assert.ok(html.includes("function openUpgradeFeature(id)"));
  assert.ok(html.includes("PARTIAL - HEURISTIC DEPLOYED"));
  assert.ok(html.includes("U3 - Store Analytics"));
  assert.ok(html.includes("function loadStoreAnalytics()"));
  assert.ok(html.includes("AGGREGATE TRACKING IMPLEMENTED"));
  assert.ok(html.includes("LIVE PAGE VIEW VERIFIED - FUNNEL EVENTS PENDING"));
  assert.ok(html.includes("action:()=>loadStoreAnalytics()"));
});


test("Voice Assistant reads live WhatsApp and Owner Browser Push status without sending messages", async () => {
  const response = await worker.fetch(new Request("https://worker.test/owner"), env);
  const html = await response.text();
  assert.ok(html.includes("/api/notifications/whatsapp-diagnostics"));
  assert.ok(html.includes("/api/browser-push/config"));
  assert.ok(html.includes("replace(/\\s+/g,' ').trim()"), "voice command must preserve the whitespace regex after template rendering");
  assert.ok(html.includes("notification was visibly received on this browser"));
  assert.ok(html.includes("automatic sending stays paused"));
});


test("evidence priority scores are visible for buyer and market discovery", async () => {
  const response = await worker.fetch(new Request("https://worker.test/owner"), env);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes("function leadEvidenceScore(x,kind,all)"));
  assert.ok(html.includes("leadEvidenceBadge(x,\'buyer\',a)"));
  assert.ok(html.includes("leadEvidenceBadge(x,\'market\',a)"));
  assert.ok(html.includes("<th>Evidence score</th>"));
  assert.ok(html.includes("not proof that a buyer/seller is verified"));
});

test('U4 status accurately reports source-verified technical specs and advanced filters', async () => {
  const response = await worker.fetch(new Request('https://worker.test/owner'), env);
  const html = await response.text();
  assert.ok(html.includes('DEPLOYED - SOURCE-VERIFIED TECHNICAL SPECS &amp; FILTERS'));
  assert.ok(html.includes('Missing specifications are never inferred.'));
});

test('U6 lead-to-order timeline is Owner-only, read-only and exposed in Seller History', async () => {
  const denied = await worker.fetch(new Request('https://worker.test/api/lead-order-timeline'), env);
  assert.equal(denied.status, 401);
  const login = await worker.fetch(new Request('https://worker.test/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role: 'owner', password: env.OWNER_LOGIN_PASSWORD })
  }), env);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const response = await worker.fetch(new Request('https://worker.test/api/lead-order-timeline', { headers: { cookie } }), env);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.deepEqual(data.timeline, []);
  assert.deepEqual(data.counts, { inquiries: 0, quotations: 0, orders: 0, purchases: 0, deliveries: 0 });
  const page = await worker.fetch(new Request('https://worker.test/owner'), env);
  const html = await page.text();
  assert.ok(html.includes('Lead-to-Order Timeline (U6)'));
  assert.ok(html.includes('function loadLeadOrderTimeline()'));
  assert.ok(html.includes('READ-ONLY TIMELINE DEPLOYED'));
  assert.ok(html.includes('Linked IDs'));
  assert.ok(html.includes('PARTIAL - DATED SBP FX REFERENCE SET'));
  assert.ok(html.includes('SBP READY reference dated 10 Dec 2026: THB 8.1532 and KRW 0.2092 PKR.'));
  assert.ok(html.includes('id="fxReferenceDate"'));
  assert.ok(html.includes('id="fxReferenceSource"'));
  assert.ok(html.includes('values.fx_reference_date=fxDate;values.fx_reference_source=fxSource'));
  assert.ok(html.includes('fx_reference_source'));
});
