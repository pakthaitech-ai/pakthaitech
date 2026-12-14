import test from "node:test";
import assert from "node:assert/strict";
import { generateSocialCopy } from "./src/social-content-factory.js";

const product = { title: "PakThai RTX Graphics Card", category: "Graphics Card", description: "Catalog description", handle: "pakthai-rtx" };
const fallback = [
  "facebook", "instagram", "x", "threads", "google_business", "tiktok", "youtube"
].map(platform => ({ platform, caption: "Fallback: PakThai RTX Graphics Card", description: "", video_script: "Fallback script", media_url: "", media_status: "ready" }));

function validPayload() {
  const caption = platform => platform + " spotlight: PakThai RTX Graphics Card. Check the live listing and confirm current availability, condition and final price.";
  return {
    facebook: { caption: caption("Facebook") },
    instagram: { caption: caption("Instagram") },
    threads: { caption: caption("Threads") },
    x: { caption: caption("X") },
    google_business: { caption: caption("Google Business") },
    tiktok: { caption: caption("TikTok"), video_script: "Show the exact PakThai RTX Graphics Card catalog image. Close with the store link." },
    youtube: { title: "PakThai RTX Graphics Card | PakThai Tech", description: "PakThai RTX Graphics Card. Check the current catalog listing.", video_script: "Show the exact catalog item and invite viewers to check the listing." }
  };
}

test("AI social copy creates distinct platform captions and video scripts", async () => {
  let model;
  const ai = { async run(name, input) { model = name; assert.match(input.messages[1].content, /Do not invent technical specifications/); return { response: JSON.stringify(validPayload()) }; } };
  const result = await generateSocialCopy(ai, product, fallback);
  assert.equal(model, "@cf/zai-org/glm-4.7-flash");
  assert.equal(result.length, 7);
  assert.match(result.find(x => x.platform === "instagram").caption, /^Instagram/);
  assert.match(result.find(x => x.platform === "tiktok").video_script, /exact PakThai RTX/);
  assert.match(result.find(x => x.platform === "youtube").description, /current catalog/);
});

test("AI social copy rejects unsupported stock, warranty and discount claims", async () => {
  const payload = validPayload();
  payload.facebook.caption += " In stock now with full warranty and discount.";
  const ai = { async run() { return { response: JSON.stringify(payload) }; } };
  const diagnostics = {};
  assert.equal(await generateSocialCopy(ai, product, fallback, diagnostics), null);
  assert.equal(diagnostics.reason, "unsupported_claim_facebook");
});

test("AI social copy repairs omitted exact product titles without discarding the AI pack", async () => {
  const payload = validPayload();
  payload.facebook.caption = "Explore this catalog listing and check current details.";
  payload.x.caption = "A concise component spotlight for your next build.";
  const ai = { async run() { return { response: JSON.stringify(payload) }; } };
  const diagnostics = {};
  const result = await generateSocialCopy(ai, product, fallback, diagnostics);
  assert.ok(result);
  assert.equal(diagnostics.reason, "ok");
  assert.deepEqual(diagnostics.repaired_title_fields, ["facebook", "x"]);
  assert.match(result.find(x => x.platform === "facebook").caption, /^PakThai RTX Graphics Card — /);
  assert.match(result.find(x => x.platform === "x").caption, /^PakThai RTX Graphics Card — /);
  assert.ok(result.find(x => x.platform === "x").caption.length <= 240);
});

test("AI social copy falls back cleanly when the model is unavailable", async () => {
  const ai = { async run() { throw new Error("AI unavailable"); } };
  const diagnostics = {};
  assert.equal(await generateSocialCopy(ai, product, fallback, diagnostics), null);
  assert.equal(diagnostics.reason, "model_invocation_failed");
});
