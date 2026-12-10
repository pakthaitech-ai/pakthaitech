import { decryptMetaToken } from "./meta-oauth.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ACCOUNT_URL = "https://mybusinessaccountmanagement.googleapis.com/v1/accounts";
const LOCATION_URL = "https://mybusinessbusinessinformation.googleapis.com/v1";

async function parseGoogle(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    const message = data.error?.message || data.error_description || fallback + " (HTTP " + response.status + ").";
    throw Object.assign(new Error(String(message).slice(0, 220)), { httpStatus: response.status });
  }
  return data;
}

function validResourcePart(value, prefix) {
  const text = String(value || "");
  if (!text.startsWith(prefix + "/")) return false;
  return /^[A-Za-z0-9_-]+$/.test(text.slice(prefix.length + 1));
}

export async function refreshGoogleBusinessAccessToken(env, connection, fetchImpl = fetch) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !connection?.refresh_token_ciphertext || !connection?.refresh_token_iv) {
    throw new Error("Google Business Profile OAuth credentials or encrypted refresh token are missing.");
  }
  const refreshToken = await decryptMetaToken({ ciphertext: connection.refresh_token_ciphertext, iv: connection.refresh_token_iv }, env);
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    }),
    signal: AbortSignal.timeout(12000)
  });
  const token = await parseGoogle(response, "Google access-token refresh failed.");
  if (!token.access_token) throw new Error("Google did not return a refreshed access token.");
  return { accessToken: token.access_token, expiresIn: Number(token.expires_in || 3600) };
}

export async function listGoogleBusinessAccountsAndLocations(accessToken, fetchImpl = fetch) {
  if (!accessToken) throw new Error("A Google Business Profile access token is required.");
  const headers = { Authorization: "Bearer " + accessToken };
  const accountData = await parseGoogle(await fetchImpl(ACCOUNT_URL, { headers, signal: AbortSignal.timeout(12000) }), "Google Business accounts could not be listed.");
  const accounts = Array.isArray(accountData.accounts) ? accountData.accounts : [];
  const locations = [];
  for (const account of accounts.slice(0, 20)) {
    if (!validResourcePart(account.name, "accounts")) continue;
    const url = new URL(LOCATION_URL + "/" + account.name + "/locations");
    url.search = new URLSearchParams({ readMask: "name,title,storeCode,websiteUri,metadata", pageSize: "100" }).toString();
    const data = await parseGoogle(await fetchImpl(url.toString(), { headers, signal: AbortSignal.timeout(12000) }), "Google Business locations could not be listed.");
    for (const location of Array.isArray(data.locations) ? data.locations : []) {
      if (!validResourcePart(location.name, "locations")) continue;
      locations.push({
        account_name: account.name,
        account_label: String(account.accountName || account.name).slice(0, 160),
        resource_name: account.name + "/" + location.name,
        location_name: location.name,
        title: String(location.title || "").slice(0, 200),
        website_uri: String(location.websiteUri || "").slice(0, 500),
        can_operate_local_post: location.metadata?.canOperateLocalPost === true
      });
    }
  }
  return { accounts_count: accounts.length, locations };
}

export async function createGoogleBusinessLocalPost({ accessToken, locationName, summary, mediaUrl, actionUrl, fetchImpl = fetch }) {
  if (!accessToken) throw new Error("Google Business Profile access token is required.");
  const parts = String(locationName || "").split("/");
  if (parts.length !== 4 || parts[0] !== "accounts" || parts[2] !== "locations" ||
      !/^[A-Za-z0-9_-]+$/.test(parts[1]) || !/^[A-Za-z0-9_-]+$/.test(parts[3])) {
    throw new Error("A verified Google Business Profile location is required.");
  }
  const text = String(summary || "").trim();
  if (!text || text.length > 1500) throw new Error("Google Business Profile post text must contain 1–1500 characters.");
  const body = { languageCode: "en", summary: text, topicType: "STANDARD" };
  if (mediaUrl) {
    const image = new URL(mediaUrl);
    if (image.protocol !== "https:" || image.hostname !== "cdn.shopify.com" || !image.pathname.startsWith("/s/files/")) {
      throw new Error("Google Business Profile accepts only the exact public Shopify catalog image.");
    }
    body.media = [{ mediaFormat: "PHOTO", sourceUrl: image.href }];
  }
  if (actionUrl) {
    const link = new URL(actionUrl);
    if (link.protocol !== "https:" || link.hostname !== "pakthai-tech-store.pages.dev") throw new Error("Google Business Profile action link must point to the PakThai Tech Store.");
    body.callToAction = { actionType: "LEARN_MORE", url: link.href };
  }
  const endpoint = "https://mybusiness.googleapis.com/v4/" + locationName + "/localPosts";
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const data = await parseGoogle(response, "Google Business Profile local post creation failed.");
  if (!data.name) throw new Error("Google accepted no identifiable local post resource.");
  return { id: String(data.name), state: String(data.state || "LOCAL_POST_STATE_UNSPECIFIED") };
}
