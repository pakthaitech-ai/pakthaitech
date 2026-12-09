# PakThai AI Publicity — Engineering Checkpoint
Date: 2026-11-17
Scope: PakThai AI Sourcing brand publicity only. Store promotion and Supermetrics are explicitly out of scope.

## Implemented locally in this checkpoint
- Added `src/owner-publicity.js` as a dedicated owner-only brand publicity module, separate from the Store product-social module.
- Added `/owner-publicity` owner dashboard route and `/api/owner-publicity/posts`, `/api/owner-publicity/generate` APIs.
- Added D1 table `owner_publicity_posts` with idempotent campaign/platform key; drafts can be regenerated without duplicate rows.
- The campaign generator prepares exactly four brand-specific posts: Facebook, Instagram, TikTok and YouTube.
- The content points to the PakThai AI Sourcing Worker, not the Store.
- TikTok and YouTube entries contain real video briefs and remain media-blocked until actual vertical/Shorts assets exist.
- Privacy instructions require hiding personal, supplier and lead contact information from all screen recordings.
- The original Store-product social module was restored unchanged; this brand campaign is separate.
- Added `owner-publicity.test.mjs`.

## Validation
- `node --check src/owner-publicity.js`: PASS.
- `node --check src/worker.js`: PASS.
- Focused tests: 13/13 PASS (`owner-publicity`, `social-publishing`, `ai-advertising`, `saas-core`).
- Wrangler deploy dry-run: PASS; bundle 684.89 KiB / gzip 154.84 KiB; D1 and Workers AI bindings recognized.
- This checkpoint is LOCAL ONLY. No production deployment, D1 migration, provider API call or social post was made.

## Verified publishing blockers (secret names only)
- Cloudflare Worker currently has Google OAuth client credentials, but no Meta app credentials, no TikTok developer credentials, and no dedicated social token encryption key.
- Existing social publishing endpoint remains fail-closed; no custom Worker publishing adapter is configured.
- Existing Supermetrics authorization is not a token grant to this Worker and is not used by this implementation.
- Official one-time OAuth consent and provider app setup are unavoidable requirements; browser-password automation, session scraping and permission bypass are not acceptable.
- YouTube requires upload scope, a registered callback URI and channel-owner OAuth. Google Ads API access is a separate integration for paid YouTube campaigns.
- Meta requires its own developer app, Page/Instagram asset authorization and content-publishing scopes.
- TikTok requires Content Posting API configuration, account authorization and any required app audit.

## Operating rules
- Organic campaign default: PKR 0 spend.
- Paid ads, boosts and platform billing remain disabled.
- Never claim a post is published until a provider returns its post ID and a verified permalink/status.
- Never claim free ad credits exist until they are visible in the exact owner ad account.
- No store product promotion in this AI publicity campaign.
