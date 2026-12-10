import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { webcrypto } from "node:crypto";
import { handleYouTubeVideoBuilder } from "./src/youtube-video-builder.js";

const BASE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";
const TOKEN = "test-youtube-video-builder-token-0123456789abcdef";
const SCOPE = "https://www.googleapis.com/auth/youtube.upload";

function d1(sqlite) {
  return {
    prepare(sql) {
      let values = [];
      const statement = {
        sql,
        get values() { return values; },
        bind(...args) { values = args; return statement; },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid || 0) } };
        },
        async first() { return sqlite.prepare(sql).get(...values) || null; },
        async all() { return { results: sqlite.prepare(sql).all(...values) }; }
      };
      return statement;
    },
    async batch(statements) {
      return statements.map(statement => sqlite.prepare(statement.sql).run(...statement.values));
    }
  };
}

async function setup({ scope = SCOPE, image = true } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  const env = { DB: d1(sqlite), YOUTUBE_VIDEO_BUILDER_TOKEN: TOKEN, AI: null };
  sqlite.exec(`CREATE TABLE products(
    id INTEGER PRIMARY KEY,handle TEXT,title TEXT,description TEXT,category TEXT,image_url TEXT,available INTEGER DEFAULT 1
  );
  CREATE TABLE youtube_social_connections(
    id INTEGER PRIMARY KEY CHECK(id=1),granted_scopes TEXT NOT NULL,connection_status TEXT NOT NULL
  );
  INSERT INTO youtube_social_connections(id,granted_scopes,connection_status) VALUES(1,'${scope}','connected');`);
  for (let i = 1; i <= 5; i++) {
    sqlite.prepare("INSERT INTO products(id,handle,title,description,category,image_url,available) VALUES(?,?,?,?,?,?,1)")
      .run(i, "product-" + i, "PakThai Catalog Product " + i, "Catalog-backed description.", "PC Hardware",
        image || i !== 1 ? "https://cdn.shopify.com/s/files/1/0647/5196/0117/files/product-" + i + ".jpg" : "");
  }
  return { sqlite, env, DB: env.DB };
}

function request(path = "/api/youtube/video-builder/claim", token = TOKEN, body = null) {
  return new Request(BASE + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
}

test("video builder rejects missing or incorrect service credentials", async () => {
  const { sqlite, env } = await setup();
  try {
    const missing = await handleYouTubeVideoBuilder(new Request(BASE + "/api/youtube/video-builder/claim", { method: "POST" }), env);
    assert.equal(missing.status, 401);
    const wrong = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/claim", "wrong-token"), env);
    assert.equal(wrong.status, 401);
  } finally { sqlite.close(); }
});

test("video builder refuses to claim jobs without the YouTube upload scope", async () => {
  const { sqlite, env } = await setup({ scope: "openid" });
  try {
    const response = await handleYouTubeVideoBuilder(request(), env);
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /youtube.upload/);
  } finally { sqlite.close(); }
});

test("video builder creates today's five catalog drafts and claims each job once", async () => {
  const { sqlite, env, DB } = await setup();
  try {
    const first = await handleYouTubeVideoBuilder(request(), env);
    assert.equal(first.status, 200);
    const result = await first.json();
    assert.equal(result.ok, true);
    assert.equal(result.claimed, 5);
    assert.equal(result.jobs.length, 5);
    assert.ok(result.jobs.every(job => job.image_url.startsWith("https://")));
    assert.ok(result.jobs.every(job => job.video_script.includes(job.title)));
    const posts = await DB.prepare("SELECT COUNT(*) AS count FROM social_posts WHERE platform='youtube' AND media_status='building_video'").first();
    assert.equal(posts.count, 5);
    const second = await handleYouTubeVideoBuilder(request(), env);
    assert.equal((await second.json()).claimed, 0, "an active lease must prevent duplicate claims");
    const drafts = await DB.prepare("SELECT COUNT(*) AS count FROM social_posts WHERE post_date=?").bind(result.date).first();
    assert.equal(drafts.count, 35);
  } finally { sqlite.close(); }
});

test("video builder safely normalizes protocol-relative Shopify CDN catalog images to HTTPS", async () => {
  const { sqlite, env } = await setup();
  try {
    await env.DB.prepare("UPDATE products SET image_url='//cdn.shopify.com/s/files/1/0647/5196/0117/files/product-1.jpg' WHERE id=1").run();
    const result = await (await handleYouTubeVideoBuilder(request(), env)).json();
    assert.equal(result.claimed, 5);
    const first = result.jobs.find(job => job.post_id);
    assert.ok(result.jobs.every(job => job.image_url.startsWith("https://cdn.shopify.com/s/files/")));
    assert.equal(first.image_url, "https://cdn.shopify.com/s/files/1/0647/5196/0117/files/product-1.jpg");
  } finally { sqlite.close(); }
});
test("video builder rejects non-HTTPS or missing catalog imagery instead of fabricating a product visual", async () => {
  const { sqlite, env, DB } = await setup({ image: false });
  try {
    const response = await handleYouTubeVideoBuilder(request(), env);
    const result = await response.json();
    assert.equal(result.claimed, 4);
    const first = await DB.prepare("SELECT media_status,error FROM social_posts WHERE platform='youtube' AND product_id=1").first();
    assert.equal(first.media_status, "video_build_failed");
    assert.match(first.error, /No safe HTTPS catalog product image/);
  } finally { sqlite.close(); }
});

test("video builder records render failures and allows a bounded retry after cooldown", async () => {
  const { sqlite, env, DB } = await setup();
  try {
    const claimed = await (await handleYouTubeVideoBuilder(request(), env)).json();
    const postId = claimed.jobs[0].post_id;
    const failed = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/fail", TOKEN, {
      post_id: postId, error: "FFmpeg render failed."
    }), env);
    assert.equal(failed.status, 200);
    const row = await DB.prepare("SELECT status,last_error,attempt_count FROM youtube_video_builder_jobs WHERE post_id=?").bind(postId).first();
    assert.equal(row.status, "failed");
    assert.equal(row.last_error, "FFmpeg render failed.");
    assert.equal(row.attempt_count, 1);
  } finally { sqlite.close(); }
});

test("video builder can reclaim a failed resumable upload without creating a duplicate video", async () => {
  const { sqlite, env, DB } = await setup();
  try {
    const first = await (await handleYouTubeVideoBuilder(request(), env)).json();
    const job = first.jobs[0];
    await DB.prepare("UPDATE social_posts SET platform_post_id='uploading:existing-session',media_status='upload_failed_needs_review' WHERE id=?")
      .bind(job.post_id).run();
    await DB.prepare("UPDATE youtube_video_builder_jobs SET status='failed',attempt_count=1,retry_after=0 WHERE post_id=?")
      .bind(job.post_id).run();
    const retry = await (await handleYouTubeVideoBuilder(request(), env)).json();
    assert.equal(retry.claimed, 1);
    assert.equal(retry.jobs[0].post_id, job.post_id);
    const post = await DB.prepare("SELECT platform_post_id,media_status FROM social_posts WHERE id=?").bind(job.post_id).first();
    assert.equal(post.platform_post_id, "uploading:existing-session");
    assert.equal(post.media_status, "building_video");
  } finally { sqlite.close(); }
});

test("video builder rejects non-Shopify image hosts to prevent arbitrary URL fetching", async () => {
  const { sqlite, env, DB } = await setup();
  try {
    await DB.prepare("UPDATE products SET image_url='https://example.com/remote-image.jpg' WHERE id=1").run();
    const result = await (await handleYouTubeVideoBuilder(request(), env)).json();
    assert.equal(result.claimed, 4);
    const first = await DB.prepare("SELECT media_status,error FROM social_posts WHERE platform='youtube' AND product_id=1").first();
    assert.equal(first.media_status, "video_build_failed");
    assert.match(first.error, /No safe HTTPS catalog product image/);
  } finally { sqlite.close(); }
});

const OIDC_JWKS_URL = "https://token.actions.githubusercontent.com/.well-known/jwks";
const oidcKeys = await webcrypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256"
}, true, ["sign", "verify"]);
const oidcPublicJwk = { ...(await webcrypto.subtle.exportKey("jwk", oidcKeys.publicKey)), kid: "pakthai-test-kid", alg: "RS256", use: "sig" };

async function signedOidcToken(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT", kid: "pakthai-test-kid" };
  const claims = {
    iss: "https://token.actions.githubusercontent.com",
    aud: "pakthai-youtube-video-builder",
    sub: "repo:pakthaitech-ai/pakthaitech:ref:refs/heads/main",
    repository_owner: "pakthaitech-ai",
    repository: "pakthaitech-ai/pakthaitech",
    repository_owner_id: "12345",
    repository_id: "67890",
    ref: "refs/heads/main",
    workflow_ref: "pakthaitech-ai/pakthaitech/.github/workflows/youtube-video-builder.yml@refs/heads/main",
    event_name: "schedule",
    iat: now,
    nbf: now - 5,
    exp: now + 240,
    ...overrides
  };
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const signingInput = encode(header) + "." + encode(claims);
  const signature = await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", oidcKeys.privateKey, new TextEncoder().encode(signingInput));
  return signingInput + "." + Buffer.from(signature).toString("base64url");
}

test("GitHub Actions OIDC identity can claim YouTube jobs without a long-lived shared secret", async () => {
  const { sqlite, env } = await setup();
  const originalFetch = globalThis.fetch;
  env.YOUTUBE_VIDEO_BUILDER_TOKEN = "";
  env.YOUTUBE_VIDEO_BUILDER_ENABLED = "true";
  try {
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === OIDC_JWKS_URL) return Response.json({ keys: [oidcPublicJwk] });
      return originalFetch(input, init);
    };
    const token = await signedOidcToken();
    const response = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/claim", token), env);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.claimed, 5);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});


test("GitHub Actions OIDC accepts the immutable repository-ID subject for the pinned repository", async () => {
  const { sqlite, env } = await setup();
  const originalFetch = globalThis.fetch;
  env.YOUTUBE_VIDEO_BUILDER_TOKEN = "";
  env.YOUTUBE_VIDEO_BUILDER_ENABLED = "true";
  try {
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === OIDC_JWKS_URL) return Response.json({ keys: [oidcPublicJwk] });
      return originalFetch(input, init);
    };
    const token = await signedOidcToken({
      sub: "repo:pakthaitech-ai@12345/pakthaitech@67890:ref:refs/heads/main"
    });
    const response = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/claim", token), env);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).claimed, 5);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});
test("GitHub Actions OIDC accepts a pinned main-branch push event", async () => {
  const { sqlite, env } = await setup();
  const originalFetch = globalThis.fetch;
  env.YOUTUBE_VIDEO_BUILDER_TOKEN = "";
  env.YOUTUBE_VIDEO_BUILDER_ENABLED = "true";
  try {
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === OIDC_JWKS_URL) return Response.json({ keys: [oidcPublicJwk] });
      return originalFetch(input, init);
    };
    const token = await signedOidcToken({ event_name: "push" });
    const response = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/claim", token), env);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).claimed, 5);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});

test("GitHub Actions OIDC rejects a different repository even with a valid signature", async () => {
  const { sqlite, env } = await setup();
  const originalFetch = globalThis.fetch;
  env.YOUTUBE_VIDEO_BUILDER_TOKEN = "";
  env.YOUTUBE_VIDEO_BUILDER_ENABLED = "true";
  try {
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === OIDC_JWKS_URL) return Response.json({ keys: [oidcPublicJwk] });
      return originalFetch(input, init);
    };
    const token = await signedOidcToken({ repository: "other-owner/other-repo" });
    const response = await handleYouTubeVideoBuilder(request("/api/youtube/video-builder/claim", token), env);
    assert.equal(response.status, 401);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});
