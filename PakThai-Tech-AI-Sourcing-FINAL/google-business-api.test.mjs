import test from "node:test";
import assert from "node:assert/strict";
import { encryptMetaToken } from "./src/meta-oauth.js";
import { refreshGoogleBusinessAccessToken, listGoogleBusinessAccountsAndLocations, createGoogleBusinessLocalPost } from "./src/google-business-api.js";

const env = {
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64url")
};

test("Google Business access tokens refresh from encrypted offline credentials", async () => {
  const encrypted = await encryptMetaToken("refresh-token", env);
  const result = await refreshGoogleBusinessAccessToken(env, {
    refresh_token_ciphertext: encrypted.ciphertext,
    refresh_token_iv: encrypted.iv
  }, async (url, init) => {
    assert.equal(String(url), "https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(init.body);
    assert.equal(body.get("refresh_token"), "refresh-token");
    assert.equal(body.get("grant_type"), "refresh_token");
    return Response.json({ access_token: "short-lived-access", expires_in: 3600 });
  });
  assert.equal(result.accessToken, "short-lived-access");
  assert.equal(result.expiresIn, 3600);
});

test("Google Business location discovery lists accounts then exact locations", async () => {
  const calls = [];
  const result = await listGoogleBusinessAccountsAndLocations("access", async url => {
    calls.push(String(url));
    if (String(url).endsWith("/v1/accounts")) return Response.json({ accounts: [{ name: "accounts/123", accountName: "PakThai" }] });
    assert.match(String(url), /accounts%2F123|accounts\/123/);
    assert.match(String(url), /readMask=name%2Ctitle%2CstoreCode%2CwebsiteUri%2Cmetadata/);
    return Response.json({ locations: [{ name: "locations/456", title: "PakThai TECH", websiteUri: "https://pakthai-tech-store.pages.dev/", metadata: { canOperateLocalPost: true } }] });
  });
  assert.equal(calls.length, 2);
  assert.equal(result.accounts_count, 1);
  assert.equal(result.locations[0].resource_name, "accounts/123/locations/456");
  assert.equal(result.locations[0].can_operate_local_post, true);
});

test("Google Business local post uses the official v4 endpoint and validated catalog media", async () => {
  let request;
  const result = await createGoogleBusinessLocalPost({
    accessToken: "access",
    locationName: "accounts/123/locations/456",
    summary: "PakThai TECH verified catalog update",
    mediaUrl: "https://cdn.shopify.com/s/files/1/0000/0000/files/item.jpg",
    actionUrl: "https://pakthai-tech-store.pages.dev/products/item",
    fetchImpl: async (url, init) => {
      request = { url: String(url), init, body: JSON.parse(init.body) };
      return Response.json({ name: "accounts/123/locations/456/localPosts/789", state: "LIVE" });
    }
  });
  assert.equal(result.id, "accounts/123/locations/456/localPosts/789");
  assert.match(request.url, /mybusiness\.googleapis\.com\/v4\/accounts\/123\/locations\/456\/localPosts$/);
  assert.equal(request.body.topicType, "STANDARD");
  assert.equal(request.body.media[0].mediaFormat, "PHOTO");
  assert.equal(request.body.callToAction.actionType, "LEARN_MORE");
});

test("Google Business publisher rejects non-catalog media and foreign action URLs", async () => {
  await assert.rejects(createGoogleBusinessLocalPost({
    accessToken: "access",
    locationName: "accounts/123/locations/456",
    summary: "Test",
    mediaUrl: "https://example.com/image.jpg",
    fetchImpl: async () => { throw new Error("must not call network"); }
  }), /exact public Shopify catalog image/);
  await assert.rejects(createGoogleBusinessLocalPost({
    accessToken: "access",
    locationName: "accounts/123/locations/456",
    summary: "Test",
    actionUrl: "https://example.com/",
    fetchImpl: async () => { throw new Error("must not call network"); }
  }), /PakThai Tech Store/);
});
