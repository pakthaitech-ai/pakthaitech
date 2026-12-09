# Social Engine — 5 daily drafts + Threads and Google Business OAuth foundation
**Date:** 2026-11-19 (Pakistan time)
**Status:** LOCAL ONLY — NOT DEPLOYED

## Confirmed operating target
- Six destinations: Facebook, Instagram, TikTok, YouTube, Threads, Google Business Profile.
- Target: five distinct product-based organic drafts per platform per Pakistan calendar day = 30 drafts/day when at least five eligible catalog products exist.
- Existing daily scheduler remains 12:00 Asia/Karachi. Manual Generate drafts now uses the same once-per-day idempotency guard.
- The engine chooses up to five available catalog products, avoids a product used in any social draft during the previous 14 days, and creates one draft for each of six platforms per selected product.
- If fewer than five eligible products exist, it honestly reports the smaller number created; it does not invent products.
- This is a drafts/content target, not five paid ads or automatic live posts. Auto-publish, boosts, ad spend, TikTok Direct Post and public YouTube publishing remain OFF. Facebook publishing remains manual; YouTube upload remains Owner-confirmed PRIVATE only; TikTok upload remains Inbox draft only.

## Local implementation
- Added slot_index and changed social draft uniqueness from one per date/platform to one per date/platform/slot.
- Safe one-time D1 migration copies existing saved drafts into the new table with slot 1; no existing draft content is intentionally discarded.
- Daily generator now chooses five distinct eligible catalog products and creates up to 30 drafts.
- Dashboard shows the per-platform slot number and 5-per-platform daily target.
- Added src/threads-oauth.js: Owner-only Threads OAuth using threads_basic,threads_content_publish, one-time expiring state, profile verification and AES-GCM encrypted long-lived token storage in meta_social_connections. No Threads post is published.
- Added src/google-business-oauth.js: Owner-only Google OAuth with business.manage, one-time state, encrypted refresh-token storage. It attempts read-only Business Profile account discovery. It distinguishes connected from api_access_pending; Google Cloud API approval is not bypassed.
- Wired both OAuth handlers into Worker and added Owner dashboard Connect / Status links.
- Tests added: social-daily-five.test.mjs, threads-oauth.test.mjs, google-business-oauth.test.mjs.

## Validation after latest source changes
- Full project suite: 212/212 PASS.
- Dashboard inline validation: PASS; HTTP 200; two inline scripts checked.
- Wrangler 4.163.0 dry-run: PASS; 796.19 KiB / 178.11 KiB gzip.
- D1 and AI bindings present. EMAIL_AUTO_REPLY_ENABLED=false; WHATSAPP_AUTOMATION_ENABLED=false; cron schedules unchanged.
- No production deployment, real social post, paid ad, public video, Google Business Profile modification or D1 production migration has been performed by these local edits.

## Owner setup still required before the two new connections can be completed
### Threads
1. In the existing Meta Developer app, add the Threads API product/use case.
2. In Threads API settings, add exact redirect URI:
   https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/threads/callback
3. Ensure pakthai.tech Threads account is an app tester if the app is still in Development mode; accept the tester invite in Threads.
4. After deployment, use the Owner dashboard's Connect Threads link and approve threads_basic + threads_content_publish.
5. Check /api/threads/status. No post is published by connecting.

### Google Business Profile
1. In Google Cloud OAuth Web Client for project pakthai-tech, add exact redirect URI:
   https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/google-business/callback
2. In Google Auth Platform > Data Access, add scope:
   https://www.googleapis.com/auth/business.manage
3. Request Business Profile API access for the Google Cloud project and enable the required Business Profile APIs only after approval.
4. Google prerequisites say the applicant must manage a verified, active Business Profile for 60+ days and have a website representing that business; request review may take up to 14 days. The OAuth grant alone does not mean API access is approved.
5. After deployment and setup, use Connect Google Business Profile. If the API returns 403, the encrypted OAuth grant is retained as api_access_pending; retry after Google approval.

## Official Google references
- Prerequisites and access request: https://developers.google.com/my-business/content/prereqs
- OAuth scope: https://developers.google.com/my-business/content/implement-oauth
- Basic setup / required API enablement: https://developers.google.com/my-business/content/basic-setup

## Release gates
1. Owner must complete Threads product + redirect URI setup and Google OAuth redirect/scope + GBP API access request.
2. Re-run tests/dry-run if source changes.
3. Obtain explicit Owner approval before deploying this new social engine / OAuth release.
4. After deployment, connect Threads and Google Business Profile. Do not publish live content as part of account connection.
5. TikTok remains pending app review; Owner expects its review/update in approximately two days. Do not reset TikTok app credentials unless the provider asks.