import test from "node:test";
import assert from "node:assert/strict";
import worker from "./src/preview-worker.js";

const env = {
  DB: {
    prepare(sql) {
      assert.match(sql, /FROM products/);
      return { all: async () => ({ results: [{ id: 1, handle: "sample", title: "Sample Product", category: "Hardware", price_pkr: 1000, available: 1, image_url: "" }] }) };
    }
  }
};

async function get(path) {
  return worker.fetch(new Request("https://preview.example" + path), env);
}

test("brand homepage renders", async () => {
  const r = await get("/");
  assert.equal(r.status, 200);
  assert.match(await r.text(), /PAKTHAI TECH/);
});

test("terms and privacy links resolve on preview host", async () => {
  const terms = await get("/terms-of-use");
  const privacy = await get("/privacy-policy");
  assert.equal(terms.status, 200);
  assert.equal(privacy.status, 200);
  assert.match(await terms.text(), /Terms of Use/i);
  assert.match(await privacy.text(), /Privacy Policy/i);
});

test("private sourcing sign-in remains on the main worker", async () => {
  const r = await get("/owner?source=brand");
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "https://pakthai-ai-sourcing.pakthaitech.workers.dev/owner?source=brand");
});

test("catalogue API returns product data", async () => {
  const r = await get("/api/catalog");
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.products[0].title, "Sample Product");
});
