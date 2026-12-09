# PakThai Tech — Social Media Engine Handoff & Project Checkpoint
**Date:** 2026-11-18 (Asia/Karachi)  
**Project:** D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL  
**Production Worker:** https://pakthai-ai-sourcing.pakthaitech.workers.dev  
**Store:** https://pakthai-tech-store.pages.dev

## 1. Executive status
The six-destination organic Social Publishing Engine is implemented and deployed to the production Worker. The Owner-only dashboard and draft-generation/status APIs are live. Production D1 contains six drafts for 2026-11-18, one per platform. No post was published during this work.

- Facebook Page and Instagram OAuth connections are saved in production D1 with encrypted tokens.
- TikTok Developer app submission is **In review**. OAuth and Inbox-draft upload code is present, but no TikTok account is yet connected in D1 and the upload flow has not been end-to-end tested.
- YouTube, Threads and Google Business Profile are not yet connected; their complete OAuth/publishing adapters are not implemented.

**Operating policy:** organic content only. No ads, boosts, paid placement, automatic publishing or billing changes. Facebook has a manual publish path guarded by Owner confirmation; all other platform publishing remains unavailable/draft-only. Do not publish without the Owner's explicit approval of the specific content.

## 2. Platform-by-platform status

| Platform | Account / app status | Engine capability | Remaining work |
|---|---|---|---|
| Facebook | Connected Page Pakthai TECH; Facebook user connection also stored | Encrypted OAuth token; manual Page publish endpoint for a saved draft | Verify one controlled test post only after Owner approves its exact content; confirm returned permalink |
| Instagram | Connected professional account @pakthai.tech | OAuth connection saved with instagram_basic, instagram_content_publish | Instagram media/publishing adapter and real image asset/test remain outstanding |
| TikTok | Developer app pakthai tech is In review; callback and policies saved; Direct Post OFF | Login Kit OAuth callback, encrypted token storage, profile check and Content Posting API Inbox-draft upload handler implemented | Wait for review outcome; then connect account, verify video.upload scope, and test one real 5–64 MB video upload to Inbox; no public post |
| YouTube | Google OAuth client ID/secret names exist in Cloudflare | Draft text/video script generation only | Build YouTube OAuth callback, add exact redirect URI, request youtube.upload, implement resumable upload and quota handling |
| Threads | Not connected | Draft text generation only | Add Threads product/scopes to Meta app, separate OAuth consent and publishing adapter |
| Google Business Profile | Not connected; API project approval not verified | Draft text/image generation only | Confirm Business Profile API access approval, enable required API, request business.manage, implement location discovery and Local Posts adapter |

### Meta connection evidence
Read-only production D1 query on 2026-11-18 returned:
- facebook / Pakthai TECH / pages_show_list,pages_read_engagement,pages_manage_posts / connected
- facebook_user / Pak Thai / same scopes / connected
- instagram / @pakthai.tech / instagram_basic,instagram_content_publish / connected

These are connection records, not proof that an Instagram post has been published. No token values were read or exposed.

### TikTok review submission
The Developer Portal page supplied by the Owner shows **“This version of pakthai tech is in review.”** The app has Login Kit and Content Posting API, scopes user.info.basic and video.upload, Web platform selected, and exact callback:
https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/tiktok/callback

Terms URL:
https://pakthai-ai-sourcing.pakthaitech.workers.dev/terms-of-use

Privacy URL:
https://pakthai-ai-sourcing.pakthaitech.workers.dev/privacy-policy

Web URL:
https://pakthai-ai-sourcing.pakthaitech.workers.dev/

The review explanation and demo file were submitted; portal status is In review. Direct Post remains disabled. A review submission is not an approval. TikTok production connection and upload still require an authorized account consent and a verified successful test.

## 3. Current production social queue
Read-only production D1 query confirmed six drafts dated 2026-11-18:

| Platform | Draft status | Media status |
|---|---|---|
| Facebook | draft | not_required |
| Google Business Profile | draft | not_required |
| Instagram | draft | needs_image_asset |
| Threads | draft | not_required |
| TikTok | draft | needs_video_asset |
| YouTube | draft | needs_video_asset |

The product source is the live catalog. The generator avoids products used during the preceding 14 days and creates no more than one platform draft per Pakistan date. Product claims are constrained to catalog facts; availability, condition and final price must be confirmed from the live listing.

**Do not treat the current drafts as approved content.** A product's title/description may need a human consistency check before publication. In particular, the earlier generated Dell OptiPlex draft was noted to have a CPU-generation conflict between title and description; it must not be published without correction.

## 4. Implemented source and routes
- src/social-publishing.js: six-platform registry, Pakistan-time draft scheduler, catalog-grounded copy, D1 tables, Owner-only status/drafts/generate endpoints, Facebook manual publish endpoint and dashboard.
- src/meta-oauth.js: Facebook Page and Instagram Unified Login OAuth; one-time state bound to Owner session; encrypted token storage.
- src/tiktok-oauth.js: TikTok Login Kit OAuth, state/session validation, encrypted access/refresh tokens, token refresh, profile verification, and Inbox-draft FILE_UPLOAD handler.
- src/privacy-policy.js and src/terms-of-use.js: public legal pages used in TikTok review.
- tools/setup-tiktok-secrets.ps1: securely prompts for TikTok Client Key/Secret and sends them to Wrangler without printing values.
- docs/tiktok-review-submission.md: TikTok callback, legal URLs, explanation and genuine demo-recording checklist.
- social-publishing.test.mjs, meta-oauth.test.mjs, tools/audit/route-authorization.test.mjs: social generation, Meta OAuth and Owner-route coverage. Dedicated TikTok OAuth/upload integration tests are still a gap.

## 5. Credentials and security inventory
Read-only npx wrangler secret list confirms these names exist in the Production Worker (values were not accessed):
- Meta: META_APP_ID, META_APP_SECRET, META_LOGIN_CONFIG_ID, META_TOKEN_ENCRYPTION_KEY
- TikTok: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET
- Google: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET

Other existing secret names were left unchanged. No secret value belongs in source files, reports, screenshots or chat.

Current Wrangler config dry-run confirms:
- EMAIL_AUTO_REPLY_ENABLED=false
- WHATSAPP_AUTOMATION_ENABLED=false
- Cron expressions unchanged: 0 2 * * *, 0 4 * * *, 0 * * * *
- D1 binding remains pakthai-sourcing-db

## 6. Validation performed on 2026-11-18
- npm test: **182 passed, 0 failed**; package script also ran .validate-inline.mjs successfully (dashboard HTTP 200; two inline scripts checked).
- npm run dry-run: PASS; Wrangler 4.163.0, Worker bundle 739.07 KiB (167.79 KiB gzip), D1 and AI bindings present.
- Production read-only HTTP smoke:
  - Worker root: 200
  - /api/health: 200
  - /api/catalog: 200
  - /terms-of-use: 200
  - /privacy-policy: 200
  - unauthenticated /api/social-publishing/status: 401 (expected Owner-only protection)
- Production D1 social connection/draft query succeeded with zero rows written.
- Cloudflare secret inventory: required Meta, TikTok and Google secret names present; values not read.
- Git CLI is not installed/available in the remote PowerShell session, so git status, git diff and git diff --check could not be used.

## 7. Corrections and project-folder housekeeping
- Backed up src/social-publishing.js before a small UI wording correction to backups\handoff-prep-20261118\social-publishing.js.before-handoff-label-fix.
- Corrected the two stale dashboard button labels from “Generate today's drafts” to “Generate drafts now”. No publishing behavior changed.
- Moved six loose historical root test logs into OLD_REPORTS\TEST_LOG_ARCHIVE_2026-11-18; nothing was deleted.
- Existing backups, OLD_HANDOFF, OLD_REPAIR_FILES, OLD_REPORTS and OLD_WORKER_BACKUPS were preserved. They contain historical evidence and potentially useful recovery material; do not bulk-delete or restore them.
- Current project should be treated as one canonical working copy at the root path above. Keep new handoffs in FINALs, operational logs in their archive folders, and source backups in dated backups folders.

## 8. Known blockers / next engineering sequence
1. TikTok review: wait for approval/comments. If approved, connect the account and verify the Inbox draft upload with a real video. If rejected, follow the specific review comments; do not reset credentials unless TikTok reports a credential issue.
2. TikTok test coverage: add focused tests for state/session mismatch, one-time state consumption, missing scopes, token refresh, invalid upload host, duplicate upload prevention and no-publication semantics before changing the upload handler.
3. YouTube: implement OAuth and resumable upload only after exact Google Console redirect registration and channel-owner consent.
4. Threads: enable Threads product/scopes in the existing Meta app, then implement separate consent and publishing.
5. Google Business Profile: confirm API access approval before implementation; browser sign-in alone is not API access.
6. Instagram: implement image publishing with media validation and a safe controlled test; connection alone is not publishing readiness.
7. Media pipeline: produce catalog-backed square/vertical images and real short videos. Do not substitute a still image or script for a video.
8. SaaS workspace: prior check found /saas blocked by D1 error no such table: saas_auth_rate_limits; current remote D1 inventory query returned no saas_% tables. Keep public signup disabled. This is separate from the Owner-only social dashboard and should be repaired with a reviewed migration/test before customer use.
9. Product copy QA: fix catalog inconsistencies such as the noted Dell CPU generation conflict before approving any draft.
10. No production deploy is authorized by this handoff alone. This session made only the local dashboard wording change and documentation/housekeeping; production routes and social engine were already deployed. Re-run full tests and dry-run before any future release.

## 9. Resume instructions for next session
Start with this report, then inspect:
1. FINAL_SOURCE_OF_TRUTH.md
2. RELEASE_LOG.md
3. src/social-publishing.js, src/meta-oauth.js, src/tiktok-oauth.js
4. docs/tiktok-review-submission.md

Next practical work after the Owner returns: proceed with YouTube OAuth setup or TikTok review follow-up, one platform at a time. Never publish without the Owner approving the exact post.


**Folder hygiene index updated:** PROJECT_FOLDER_HYGIENE_INDEX_2026-10-23.md now records the six archived root test logs and confirms historical backup folders were preserved.
