import test from "node:test";
import assert from "node:assert/strict";
import { runAIProspectScreening } from "../../src/ai-prospect-screening.js";

function makeEnv({ assessment, country = "Thailand", title = "Bangkok Computer Parts Distributor", prospects } = {}) {
  const writes = [];
  let linkedSellerId = null;
  const row = { id: 9, title, url: "https://supplier.example", domain: "supplier.example", snippet: "Computer components distributor", search_query: "IT supplier Bangkok", country, owner_notes: "", linked_seller_id: null };
  const inputRows = prospects || [row];
  const db = {
    prepare(sql) {
      let params = [];
      const stmt = {
        bind(...values) { params = values; return stmt; },
        async run() {
          writes.push({ sql, params });
          if (sql.includes("INSERT INTO sellers")) return { meta: { changes: 1, last_row_id: 41 } };
          if (sql.includes("UPDATE external_prospects SET linked_seller_id")) linkedSellerId = params[0];
          return { meta: { changes: 1 } };
        },
        async first() {
          if (sql.includes("SELECT id FROM sellers")) return null;
          if (sql.includes("COUNT(*) AS n")) return { n: 0 };
          return null;
        },
        async all() {
          if (sql.includes("FROM external_prospects") && sql.includes("SELECT id,title")) {
            const limit = Number(sql.match(/LIMIT\s+(\d+)/i)?.[1] || inputRows.length);
            return { results: inputRows.slice(0, limit).map(item => ({ ...item, linked_seller_id: item.linked_seller_id || linkedSellerId })) };
          }
          return { results: [] };
        }
      };
      return stmt;
    },
    async batch(stmts) { return Promise.all(stmts.map(s => s.run())); }
  };
  return {
    env: { DB: db, AI: { async run() { return { response: assessment }; } } },
    writes,
    get linkedSellerId() { return linkedSellerId; }
  };
}

test("AI high relevance creates only an idempotently linked pending seller candidate", async () => {
  const ctx = makeEnv({ assessment: "Relevance: high\nEvidence: The listing says computer parts distributor.\nMissing checks: identity, stock, price, export terms.\nSuggested next step: verify supplier details." });
  const result = await runAIProspectScreening(ctx.env);
  assert.equal(result.ok, true);
  assert.equal(result.processed, 1);
  assert.equal(result.pending_sellers_created, 1);
  const insert = ctx.writes.find(x => x.sql.includes("INSERT INTO sellers"));
  assert.ok(insert);
  assert.ok(insert.sql.includes("'pending'"));
  assert.equal(insert.params[0], "Bangkok Computer Parts Distributor");
  assert.equal(ctx.linkedSellerId, 41);
  assert.ok(insert.params.at(-1).includes("NOT a verified supplier"));
});

test("medium/low relevance does not create a seller record", async () => {
  const ctx = makeEnv({ assessment: "Relevance: medium\nEvidence: The name mentions technology but listing is unclear.\nMissing checks: supplier activity.\nSuggested next step: review source." });
  const result = await runAIProspectScreening(ctx.env);
  assert.equal(result.ok, true);
  assert.equal(result.pending_sellers_created, 0);
  assert.equal(ctx.writes.some(x => x.sql.includes("INSERT INTO sellers")), false);
});

test("high relevance with unsupported or missing country does not create a seller record", async () => {
  const ctx = makeEnv({ country: "", assessment: "Relevance: high\nEvidence: IT distributor.\nMissing checks: country, stock, prices.\nSuggested next step: establish country." });
  const result = await runAIProspectScreening(ctx.env);
  assert.equal(result.ok, true);
  assert.equal(result.pending_sellers_created, 0);
  assert.equal(ctx.writes.some(x => x.sql.includes("INSERT INTO sellers")), false);
});

test("deprecated/empty primary response falls back to the configured supported model", async () => {
  const ctx = makeEnv({ assessment: "" });
  const models = [];
  ctx.env.AI.run = async (model) => {
    models.push(model);
    if (models.length === 1) return { response: "" };
    return { response: "Relevance: high\nEvidence: Computer parts distributor.\nMissing checks: identity, stock, price, export terms.\nSuggested next step: verify supplier details." };
  };
  const result = await runAIProspectScreening(ctx.env);
  assert.deepEqual(models, ["@cf/google/gemma-4-26b-a4b-it", "@cf/qwen/qwen3.8-27b"]);
  assert.equal(result.ok, true);
  assert.equal(result.pending_sellers_created, 1);
});

test("seller screening caps each invocation at two prospects", async () => {
  const prospects = Array.from({ length: 5 }, (_, i) => ({
    id: i + 1, title: "Computer Parts Supplier " + i, url: "https://supplier" + i + ".example",
    domain: "supplier" + i + ".example", snippet: "Computer hardware supplier",
    search_query: "computer supplier", country: "Thailand", owner_notes: "", linked_seller_id: null
  }));
  const assessment = "Relevance: low\nEvidence: Not enough detail.\nMissing checks: business activity.\nSuggested next step: verify.";
  const ctx = makeEnv({ assessment, prospects });
  let calls = 0;
  ctx.env.AI.run = async () => { calls++; return { response: assessment }; };
  const result = await runAIProspectScreening(ctx.env);
  assert.equal(calls, 2);
  assert.equal(result.processed, 2);
});

test("seller screening stops fallback retries when the invocation subrequest limit is hit", async () => {
  const ctx = makeEnv({ assessment: "" });
  const models = [];
  ctx.env.AI.run = async model => { models.push(model); throw new Error("Too many subrequests by single Worker invocation."); };
  const result = await runAIProspectScreening(ctx.env);
  assert.deepEqual(models, ["@cf/google/gemma-4-26b-a4b-it"]);
  assert.equal(result.failed, 1);
  assert.match(result.last_error, /too many subrequests/i);
});

test("seller screening disables Gemma thinking and uses low fallback reasoning", async () => {
  const ctx = makeEnv({ assessment: "Relevance: low\nEvidence: Limited.\nMissing checks: verify.\nSuggested next step: owner review." });
  const calls = [];
  ctx.env.AI.run = async (model, options) => {
    calls.push({ model, options });
    return { response: calls.length === 1 ? "" : "Relevance: low\nEvidence: Limited.\nMissing checks: verify.\nSuggested next step: owner review." };
  };
  await runAIProspectScreening(ctx.env);
  assert.equal(calls[0].options.chat_template_kwargs.enable_thinking, false);
  assert.equal(calls[1].options.reasoning_effort, "low");
});
