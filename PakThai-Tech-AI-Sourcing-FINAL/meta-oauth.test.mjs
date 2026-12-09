import test from "node:test";
import assert from "node:assert/strict";
import { encryptMetaToken, decryptMetaToken, handleMetaOAuth } from "./src/meta-oauth.js";

function key() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

test("Meta OAuth tokens are encrypted at rest and decrypt only with the same key", async () => {
  const env = { META_TOKEN_ENCRYPTION_KEY: key() };
  const encrypted = await encryptMetaToken("EAAB-test-access-token", env);
  assert.notEqual(encrypted.ciphertext, "EAAB-test-access-token");
  assert.equal(await decryptMetaToken(encrypted, env), "EAAB-test-access-token");
  await assert.rejects(() => decryptMetaToken(encrypted, { META_TOKEN_ENCRYPTION_KEY: key() }));
});

test("Meta token encryption rejects missing or incorrectly sized encryption keys", async () => {
  await assert.rejects(() => encryptMetaToken("token", {}), /not configured/);
  await assert.rejects(() => encryptMetaToken("token", { META_TOKEN_ENCRYPTION_KEY: Buffer.from("short").toString("base64url") }), /exactly 32 bytes/);
});

test("Meta OAuth handler ignores unrelated routes", async () => {
  const result = await handleMetaOAuth(new Request("https://example.test/owner"), {});
  assert.equal(result, null);
});
