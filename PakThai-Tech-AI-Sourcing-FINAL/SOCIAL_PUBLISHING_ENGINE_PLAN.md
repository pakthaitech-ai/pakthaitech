# PakThai Tech — Social Publishing Engine (Local Build)

Updated: 2026-11-17 (Asia/Karachi)

## Objective
Extend the existing Cloudflare Worker + D1 AI Sourcing Engine with an Owner-only organic social publishing workspace. Reuse the live product catalog as the sole source of product facts. Support Facebook, Instagram, TikTok, YouTube, Threads and Google Business Profile.

## Current local implementation
- `src/social-publishing.js`: platform registry, Pakistan-time scheduling, catalog-grounded draft builder, D1 queue tables, Owner-only status/draft/generate endpoints, and a fail-closed publish endpoint.
- `/social-publishing`: Owner-only draft/status workspace.
- `social_posts`: one post per platform per Pakistan date; stores caption, content type, media readiness, video script, product reference, status and permalink/error fields.
- `social_publishing_runs`: idempotent daily run record.
- Existing hourly Cron invokes the draft generator at 12:00 Asia/Karachi; no new Cron trigger is added.
- Product selection uses only catalog products currently marked available and excludes products used in the prior 14 days.
- Six platform-specific drafts are created: Facebook, Instagram, TikTok, YouTube, Threads and Google Business Profile.
- TikTok and YouTube drafts include scripts but are marked `needs_video_asset`; Instagram is marked `needs_image_asset` if no verified HTTPS product image exists.
- Prices, warranty, technical specifications, condition, shipping, supplier verification and stock guarantees are not invented.
- Auto-publishing remains disabled. The publish endpoint returns HTTP 409 until official platform adapters, OAuth tokens, app reviews and media checks are implemented.

## Required platform work
1. Meta: create/verify a Meta developer app, Page and Instagram professional-account scopes, OAuth flow, token encryption/rotation, app review and Page publishing tests.
2. Threads: separate Threads API scopes and publishing adapter; verify account/app permissions.
3. TikTok: Content Posting API integration and required app audit; implement video upload/publish state machine.
4. YouTube: dedicated Google OAuth client/scopes, resumable video upload, quota and channel verification.
5. Google Business Profile: approved Business Profile API project, account/location discovery, OAuth and post adapter.
6. Media: create a safe product-image renderer and a real vertical-video/Shorts asset pipeline. Do not treat a still image or script as a completed video.
7. Dashboard: show connection status, drafts, media readiness, publishing result/permalink and bounded error detail.

## Safety and cost policy
- Organic/free only: no paid ads, boosts, paid placements, paid tiers, billing changes or payment methods.
- Do not use browser-password automation or scrape private sessions; use official APIs and OAuth.
- No publish claim without a platform response and a verified permalink/status.
- Keep all external posts within catalog facts. No unsupported stock/price/spec/warranty/shipping/supplier claims.
- Keep one Instagram feed post per day and avoid repeating a product inside 14 days.
- Do not publish twice for the same platform/date; D1 uniqueness and run idempotency protect this.
- Production deploy requires explicit Owner approval. OAuth app review and user authorization are separate required steps.


## Current implementation checkpoint — 2026-11-18
The engine described above is now deployed to the production Worker and production D1 contains six daily drafts. Facebook and Instagram OAuth connections are saved; TikTok OAuth/Inbox-draft code is implemented and the Developer app is In review, but TikTok is not yet connected. YouTube, Threads and Google Business Profile remain draft-only/not connected. Read FINALs/PAKTHAI_SOCIAL_MEDIA_ENGINE_HANDOFF_2026-11-18.md for current verified state. The original objective and safety rules remain in force: organic-only, no auto-publishing, and Owner approval before any real post.

## Clarified owner/public boundary and implementation — 2026-12-05
- PakThai Tech's own catalog promotion is organic and PKR 0 by default. Paid campaigns, boosts and ad credits are separate and remain off.
- Public SaaS plan amounts listed in the launch plan are proposals. Checkout and customer subscription activation are not live; do not describe the proposed prices as active.
- The daily generator selects five available catalog items in stable product-ID order, then advances a persistent cursor and wraps at the end. Existing queues seed the cursor from the latest Facebook draft date to reduce immediate repeats.
- Draft captions use the current title/category and listing link, ask viewers to confirm availability and price, and omit cut-off supplier descriptions.
- Facebook is the only live publisher currently implemented. The owner-authorized workflow schedules up to five Facebook Page posts per Pakistan date at 12:50, 14:50, 16:50, 18:50 and 20:50, rechecking catalog availability and claiming each draft once. Ambiguous provider timeouts are held as `publish_unknown` to prevent accidental duplicates.
- Instagram, Threads, TikTok, YouTube, X and Google Business remain drafts until each official publisher, permission/review state and media requirement is ready. TikTok Direct Post, public YouTube publishing and all paid ads remain off.
- The Worker release requires the full test suite and Wrangler dry-run to pass. Never claim a post is live without a provider response and permalink.
