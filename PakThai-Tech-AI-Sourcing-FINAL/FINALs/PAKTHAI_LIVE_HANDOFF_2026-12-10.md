# PakThai Tech — Live Handoff 2026-12-10

Updated: 2026-12-10 09:47 PKT. This is the latest operational checkpoint; use it over older dashboard snapshots where they conflict.

## Production Worker release
- Owner authorized required fixes and deployment.
- Backup: `_MASTER_CONTROL/snapshot/pre-instagram-image-normalization-20261210-094548/`
- Changed `src/social-platform-publishers.js`: every Instagram catalog image now passes through the guarded Cloudflare JPEG normalization proxy, including source JPG files; the Instagram Graph media-create request explicitly sends `media_type=IMAGE`.
- Updated `social-platform-publishers.test.mjs` for explicit IMAGE type and JPEG proxy normalization.
- Focused tests: 8/8 PASS. Full suite: 234/234 PASS. Inline dashboard validation: PASS (HTTP 200, 2 scripts). `node --check`: PASS. `git diff --check`: PASS (only existing LF/CRLF warnings). Wrangler dry-run: PASS, 840.57 KiB / 187.21 KiB gzip.
- Deployed Worker version: `385b3631-4c4f-45bd-96aa-4cbc38b07724`, 100% production traffic.
- Post-deploy: `/api/health` HTTP 200; `/api/catalog` HTTP 200 with 500 products; JPEG normalization proxy HEAD HTTP 200, `image/jpeg`, 71,335 bytes. Store Pages source was unchanged; no Pages deploy needed.

## Owner dashboard / sourcing engine
- Owner session is active in Edge.
- Catalog sync completed at `2026-12-10T04:43:40.503Z`; cursor 0, last batch saved 2, failed 0, cycle failures 0. Public catalog count 500. Earlier transient HTTP 429s were followed by a completed sync run.
- AI buyer screening COMPLETE at `2026-12-10T04:20:03.352Z`; seller screening RECORDED at `04:10:03.623Z`; Pakistan/Thailand/South Korea discovery and sourcing phase 2 have recorded runs.
- Current business counts: buyers 0, active buyer requirements 0, opportunities 0, sellers 16. Unverified prospects: Pakistan 33 (20 unreviewed), Thailand buyers 115, South Korea buyers 106 (221 market buyers, all unreviewed), market seller prospects 207. Do not call these verified buyers/suppliers or create orders/opportunities from them without qualification.
- Automation controls visible ON for Master AI, Auto Search, Seller Matching, Negotiation, Auto Follow-up and Opportunity Creation. Owner approval remains always required.
- U4 product comparison PARTIAL (basic fields only; structured technical specs missing); U5 quote builder PARTIAL (verified actual cost/FX rates missing); U6 lead-to-order timeline PARTIAL.

## Social publishing — live read-only verification
- Auto-publish is ON for organic Facebook Page, Instagram Professional and Threads. Accounts: Facebook Page `Pakthai TECH`, Instagram `@pakthai.tech`, Threads `pakthai.tech`; API status reports all three connected and publish-ready.
- X not connected; TikTok not connected (Production app review pending); Google Business Profile not connected/API approval pending. YouTube OAuth is connected, but public publishing is not enabled; private/manual upload requires a real video asset and quota/Owner gates.
- Latest generation run: 2026-12-09, 35 drafts. Overall D1 counts at audit: 611 drafts, 26 published.
- 2026-12-09 verified posts: Facebook 5/5 with permalinks; Instagram 1/5 with permalink (4 remained drafts, one recorded media error); Threads 2/5 with permalinks (3 remained drafts). Facebook posts had 3 caption-edit errors (#3 capability); posts remain public but caption repair was not confirmed. No duplicate reposts attempted.
- Today's daily generator is scheduled at 12:00 PKT; organic publishing slots are 12:50, 14:50, 16:50, 18:50 and 20:50 PKT. At 09:47 PKT no 2026-12-10 draft run existed yet. Do not manually replay yesterday's stale drafts.
- Instagram JPG normalization fix is deployed, but its effect on a real new post is NOT VERIFIED until a scheduled post returns a permalink. No new social post was created by this release.

## Sales, messaging and commercial controls
- WhatsApp phone is CONNECTED / quality GREEN but verification remains NOT_VERIFIED. WhatsApp automation stays OFF; do not request another verification code, use /register, disconnect, or re-register while Meta support case is pending.
- YouTube connection row is connected with `youtube.upload`; its access token expiry is past, but the encrypted refresh-token flow is implemented/tested. No upload occurred; a real video file is needed.
- No new customer/partner email, WhatsApp, Telegram, sales quote, purchase, order, payment, paid ad, boost, or billing change was made in this checkpoint.
- Paid advertising/boosts remain OFF. Public SaaS checkout/billing is not live.
- User gave broad permission to complete and run the project, including organic publishing. This does not bypass external provider approvals, account verification, consent, required source data, or Owner approval for real commercial prices/quotes/orders/commitments. Do not fabricate buyer demand, seller offers, FX or landed costs.

## Next work
1. Confirm today's 12:00 PKT run creates 35 fresh drafts; verify the 12:50/14:50/16:50/18:50/20:50 Facebook/Instagram/Threads results via D1 status and provider permalinks. Do not retry ambiguous `publish_unknown` posts.
2. If Instagram normalization succeeds, continue monitoring; if not, capture exact Meta Graph error code/subcode and fix only the evidenced issue.
3. Verify/qualify actual buyer and seller prospects before conversion; buyers/requirements/opportunities are currently zero.
4. Finish U4 only with real structured specs; finish U5 only with Owner-supplied verified rates/FX; design U6 against existing record IDs and audit evidence.
5. Provider blockers remain external: TikTok production review and video asset; X write API; Google Business API approval; WhatsApp sender verification. No paid provider plans or spend without separate approval.



## 2026-12-10 follow-up deployment — U6 Lead-to-Order Timeline

- Added Owner-only read-only `GET /api/lead-order-timeline` to aggregate existing customer inquiries, customer approvals, sourcing opportunities, opportunity approvals, quotations, orders, supplier purchases and delivery records.
- Added a Lead-to-Order Timeline panel to Seller History, including counts by stage and source-record fields. The UI explicitly reports an empty timeline when no records exist; it does not invent missing events or infer undocumented links.
- Updated U6 feature status to `READ-ONLY TIMELINE DEPLOYED`. Operational completeness still depends on real inquiry, buyer, quote, order, purchase and delivery records being entered through their existing Owner-gated workflows.
- Added Owner-session/API authorization and dashboard rendering test. Full suite: 235/235 PASS; inline validator PASS; `node --check` PASS; `git diff --check` PASS; Wrangler dry-run PASS (847.98 KiB / 188.72 KiB gzip).
- Production Worker deployed successfully: version `4b9eab56-28de-4a9f-9667-4d95ac8e3a15`. Smoke checks: `/api/health` HTTP 200; `/owner` HTTP 200; unauthenticated `/api/lead-order-timeline` HTTP 401 (expected Owner protection).
- WhatsApp automation remains OFF (`WHATSAPP_AUTOMATION_ENABLED=false`). Provider approvals and actual media/evidence blockers remain unchanged. No messages, quotes, orders, purchases, payments, social posts or paid ads were triggered by this deployment.


## 2026-12-10 second follow-up — U5 FX references, U6 link display, media inventory

- U5: retrieved the State Bank of Pakistan Mark-to-Market Revaluation PDF dated 9 Dec 2026. Stored SBP READY reference values in live D1: `THB/PKR=8.1397`, `KRW/PKR=0.2093`, plus date/source/type/URL metadata. Dashboard now labels these as reference-only, not bank/dealer settlement quotes. Source: https://www.sbp.org.pk/assets/document/mark-to-market-revaluation-exchange-rate-09-december-2026.pdf
- Live D1 audit: existing `travel_rate=75 PKR/km`; pickup, packing, freight, duties, payment fee, Pakistan transport and contingency remain `0` (not configured). Final quotations remain blocked; no invented cost values were entered.
- U6: timeline now displays request/opportunity/order linked IDs when those IDs exist and says when no direct link is recorded. No missing relationship is guessed.
- Media inventory found `C:\Users\WAQAR\Videos\Download.mp4` (1,683,748 bytes; 20 seconds; 576x1024; 30 fps) and `C:\Users\WAQAR\Videos\.mp4` (5,739,410 bytes; 100 seconds; 576x1024; 30 fps). TikTok Developer Portal already shows `Download.mp4` attached to the Production review form. Portal history currently shows `Recalled submission` by Developer on 9 Dec 2026, following an earlier rejection on 2 Dec; this is not an active pending review. The video content was not verified, and no new review submission was made.
- YouTube has a local 100-second video candidate, but it was not uploaded because its content/title/description were not verified. No public video was uploaded.
- Latest Worker deployment after U5/U6 UI updates: `301a1b6f-9dba-485f-86e8-2c34e5114a71`. Full suite 235/235 PASS; inline validator, node syntax, git diff check and Wrangler dry-run PASS. Live `/api/health` and `/owner` return HTTP 200; unauthenticated timeline API returns HTTP 401 as expected. All eight timeline SELECT statements passed against remote D1.
- No WhatsApp verification retry, TikTok resubmission, X/Google Business API bypass, customer outreach, quote, order, purchase, payment, public video upload, social post or paid ad was initiated.


## 2026-12-10 — Autonomous social content factory (deployed)
- Added `src/social-content-factory.js`: Workers AI model `@cf/zai-org/glm-4.7-flash` generates distinct Facebook, Instagram, Threads, X, Google Business and TikTok captions, plus TikTok/YouTube scripts and YouTube metadata from the five rotating catalog products.
- Integrated AI generation into the existing daily 12:00 Asia/Karachi draft job and Owner manual Generate action. Each product uses one AI request for all seven destinations. If the model is unavailable, JSON is invalid, any required platform copy is missing, the exact product title is omitted, or unsupported sales claims are detected, the generator safely falls back to the deterministic catalog template.
- Added tests for platform-specific copy, script generation, unsupported claim rejection, missing product title rejection and AI outage fallback. Full suite: 239/239 PASS. Inline dashboard validation PASS; Node syntax checks PASS; git diff --check PASS (only existing LF/CRLF warnings); Wrangler dry-run PASS (856.40 KiB / 191.29 KiB gzip).
- Production Worker deployed: version `c962c6f3-72b8-4d03-890e-b38a4c831b14`; existing cron triggers preserved (`0 2 * * *`, `0 4 * * *`, `*/10 * * * *`). Live `/api/health` HTTP 200; unauthenticated `/social-publishing` HTTP 401 as expected for Owner-only page.
- Live AI content generation has NOT YET been confirmed from a post-deploy scheduled run. Next 12:00 PKT generation should create 35 drafts and record AI-generated/fallback product counts. Existing Facebook/Instagram/Threads auto-publish slots remain 12:50, 14:50, 16:50, 18:50 and 20:50 PKT.
- Actual MP4 video rendering remains disabled. Cloudflare's available third-party text-to-video models are metered; no paid video generation was enabled or invoked. TikTok/YouTube scripts are now generated automatically, but an approved cost-capped renderer and persistent public media storage are still needed before the engine can make and upload video files itself.
- X, Google Business and TikTok remain blocked by provider connection/approval; YouTube remains private/manual. No social post was manually published during this deployment; no WhatsApp, customer outreach, commercial quote/order, paid ad or boost was triggered.
- Backup snapshot: `_MASTER_CONTROL/snapshot/autonomous-social-factory-20261210-101328/`.


## 2026-12-10 — Free-tier autonomous social scheduling update
- Replaced the daily social preparation time from 12:00 PKT to a pre-dawn Cloudflare Cron window: 00:00–00:50 PKT, retried every ten minutes until a daily run is saved. The existing `*/10 * * * *` Cloudflare trigger invokes the idempotent scheduler independently of the Owner dashboard, browser and local PC; no local machine needs to stay powered on.
- The daily generation remains idempotent by Pakistan date and prepares 35 drafts (5 catalog products × 7 destinations). The five publishing slots remain 12:50, 14:50, 16:50, 18:50 and 20:50 PKT for currently supported/authorized Meta destinations.
- AI caption/script generation uses Cloudflare Workers AI `@cf/zai-org/glm-4.7-flash`, which Cloudflare lists among models available on Workers Free. Free Workers AI allocation is 10,000 Neurons/day shared across AI use; requests stop at the free allocation rather than silently authorizing paid overage. The engine uses five bounded AI calls per daily batch and falls back to catalog-grounded templates if the model fails or validation rejects its response.
- The existing product catalog's exact image is used for Facebook/Instagram creative; no fake product image or unsupported specs are generated. AI creates platform copy and TikTok/YouTube video scripts automatically.
- A free, dependable server-side MP4 encoder is not configured/available in this Worker. No third-party paid video generation, paid ads, boosts, or other paid service has been enabled. TikTok/YouTube cannot auto-upload until a genuine video file exists and provider permissions/approval gates are satisfied. X and Google Business remain blocked pending their provider access. This limitation is surfaced honestly in the Social Publishing status.
- Added tests for Pakistan-time midnight scheduling and retries: full suite 240/240 PASS; inline dashboard validation PASS; Node syntax checks PASS; `git diff --check` PASS; Wrangler dry-run PASS (856.98 KiB / 191.47 KiB gzip).
- Production Worker deployed: version `329563a6-7e64-4c2a-acd1-41565c7d7633`. Existing Cloudflare Cron triggers confirmed in deploy output: `0 2 * * *`, `0 4 * * *`, `*/10 * * * *`. Live `/api/health` returned HTTP 200; unauthenticated `/social-publishing` returned HTTP 401 as expected (Owner-only).
- No posts were manually triggered or newly published in this deployment. Existing Meta publishing schedule remains configured; no WhatsApp, customer outreach, commercial quote/order, payment, paid ad or boost was triggered.


## 2026-12-10 — Social Cron missed-run recovery
- Live dashboard/D1 audit at 10:29–10:40 PKT showed latest `social_publishing_runs.run_date=2026-12-09`; no 10-Dec batch existed yet. The normal 00:00–00:50 PKT preparation window had been missed.
- Updated `runScheduledSocialDraft()` so every ten-minute Cloudflare Cron checks the Pakistan-date run key; if today's run is absent, it creates the 35 drafts once, even after the normal midnight window. Existing date-keyed idempotency prevents duplicate daily batches. This removes reliance on a manual dashboard click for missed runs.
- Added a regression test proving catch-up outside the midnight window creates 35 drafts once and the next Cron tick skips as duplicate.
- Full suite: 241/241 PASS; inline dashboard validation PASS; `node --check` and `git diff --check` PASS; Wrangler dry-run PASS (857.03 KiB / 191.46 KiB gzip).
- Backup snapshot: `_MASTER_CONTROL/snapshot/social-cron-catchup-20261210-103459/`.
- Production Worker deployed: `2be1894c-3169-4e37-80b6-e98361ce54d2`; Cron triggers remain `0 2 * * *`, `0 4 * * *`, `*/10 * * * *`; `/api/health` returned HTTP 200.
- Post-deploy D1 checks at approximately 10:40 PKT still showed the latest run as 2026-12-09. Therefore the first live catch-up invocation is NOT YET VERIFIED; do not claim 10-Dec drafts or AI copy were generated until D1 shows the 2026-12-10 run. The browser connector is read-only in this session, so the Owner dashboard Generate button could not be pressed remotely.
- No social posts were published, no video uploaded, and no paid tools/ads/boosts or commercial actions were triggered by this change.


## 2026-12-10 — YouTube cloud video builder source prepared (not activated)

- New files: `src/youtube-video-builder.js`, `tools/youtube-video-builder.mjs`, `.github/workflows/youtube-video-builder.yml`, `youtube-video-builder.test.mjs`.
- Existing `/api/youtube/upload-private` now supports a dedicated service bearer token, but only for a D1 job currently leased by the builder. It continues to use the encrypted resumable upload session and forces `privacyStatus=private`.
- The GitHub-hosted Ubuntu workflow installs free FFmpeg and creates up to five 20-second vertical MP4s/day from exact catalog images, title/category and validated generated script. Scheduled 21:30 UTC / 02:30 PKT; manual dispatch supported.
- Targeted YouTube tests 14/14 PASS; full suite 247/247 PASS; inline validator PASS; syntax checks PASS; diff check PASS; Wrangler dry-run PASS (865.54 KiB / 195.43 KiB gzip).
- NOT YET ACTIVE: source changes are local only, workflow has not been pushed to GitHub, Worker and GitHub Actions shared token secrets are not configured, and production Worker has not yet been deployed with this patch. No MP4 has been rendered and no YouTube video uploaded. Next: connect GitHub, push workflow/source to main, set the same high-entropy `YOUTUBE_VIDEO_BUILDER_TOKEN` as a Cloudflare Worker secret and GitHub repository secret, deploy Worker, then verify first private upload and dashboard permalink.
- No paid video service, public upload, public scheduling, or local-PC dependency was enabled.


## 2026-12-10 11:35 PKT — Autonomous social + YouTube builder activation checkpoint

- Source pushed to GitHub main. Commits: `b7c2e6a` (social factory + private video builder), `53c8a81` (OIDC/workdir correction), `7835b57` (move workflow to repository-root `.github/workflows`, where GitHub Actions discovers it).
- GitHub public Actions API confirms workflow `PakThai YouTube Private Video Builder` is present at `.github/workflows/youtube-video-builder.yml`, state `active`, workflow ID `448021876`. No workflow run exists yet. The first automatic schedule is 2026-12-11 02:30 PKT, with two hourly retry slots at 03:30 and 04:30 PKT. A manual workflow dispatch can start the first test sooner.
- OIDC is the authentication method. No long-lived shared token or duplicate Cloudflare/GitHub secret is required. Worker verifies the signed short-lived GitHub OIDC token against the exact repository, main branch, workflow path, audience and allowed event. GitHub runner installs free FFmpeg and runs from the project subdirectory. The first real run/private upload is still unverified.
- Production Worker redeployed after the OIDC workflow-path correction: version `e1a43e77-4ebc-4e45-afa0-241e01ac13d2`; Cloudflare reports all three Cron triggers preserved. Live `/api/health` returned HTTP 200.
- Validation: full suite 253/253 PASS before the final path-only correction; focused video-builder/OIDC suite 9/9 PASS after correction; Wrangler dry-run PASS (869.87 KiB / 196.71 KiB gzip); production deploy PASS.
- Live remote D1 read at approximately 11:35 PKT confirms 2026-12-10 has exactly 35 drafts: five each for Facebook, Instagram, Threads, TikTok, YouTube, X and Google Business. All are still drafts at audit time. Facebook/Instagram assets are ready; Threads/X need no image; TikTok and YouTube need video assets. No post was published by this read-only audit.
- Connected and scoped: Facebook Page `Pakthai TECH` (`pages_manage_posts`), Instagram `@pakthai.tech` (`instagram_content_publish`), Threads `pakthai.tech` (`threads_content_publish`), YouTube (`youtube.upload`). A separate Facebook user identity `Pak Thai` is also stored. TikTok has no connected account row. Google Business has no connected account row. X has no API connection/publisher credentials configured.
- Autonomous publishing remains enabled only for authorized Facebook Page, Instagram Professional and Threads at 12:50, 14:50, 16:50, 18:50 and 20:50 PKT, subject to per-post media/permission checks. TikTok stays blocked pending Production approval/account connection; YouTube builder uploads PRIVATE only; X and Google Business remain draft-only until their official API access and account connection are completed. Do not claim these four platforms are all ready for public auto-posting.
- No video has yet been rendered or uploaded; no YouTube video is public. Paid tools, paid video APIs, ads, boosts, WhatsApp automation and commercial actions remain OFF.
- Git working tree was committed and pushed; workflow file must remain at repository-root `.github/workflows/youtube-video-builder.yml`, not inside the project folder.


## 2026-12-10 — Native Google Business publisher + social engine checkpoint

- Worker deployed: `13b14290-3399-4a3f-815c-e38bd54b8552`. Live `/api/health` returned HTTP 200. Three existing Cron triggers preserved.
- Native Google Business Profile API client added in `src/google-business-api.js`: decrypts and refreshes the Google OAuth offline token, lists accounts/locations using official Google endpoints, validates PakThai catalog images/store links, and creates Local Posts through the official Business Profile v4 LocalPosts API. No paid scheduler or AI service used.
- Google Business OAuth now discovers locations and selects automatically only when one clear PakThai Tech match exists (or exactly one location exists); otherwise it leaves location unselected. OAuth token remains encrypted. Location metadata is limited to a 30-day refresh window. Owner-only endpoints: `/api/google-business/status`, `/api/google-business/locations`, `/api/google-business/select-location`.
- Scheduled publisher now includes Google Business, but it skips without API approval, an authorized Google account, a selected location and `canOperateLocalPost`. It does not change existing Google Business drafts while access is pending.
- Current live D1 has no `google_business_connections` row, so Google account OAuth has not yet been completed. Cloudflare has both Google OAuth secrets configured. The Business Profile API project approval is separate from OAuth consent and remains a Google-side gate; no approval bypass is attempted.
- Google API helper tests and OAuth tests pass. Full test suite: 257/257 PASS; inline dashboard validator PASS; Wrangler dry-run PASS (885.68 KiB / 199.50 KiB gzip). Git commit `18bc05c` added native GBP implementation; one status-note wording adjustment was made afterward and needs a final commit/deploy if not already included.
- Live D1 read: 35 drafts today, five each for Facebook, Google Business, Instagram, Threads, TikTok, X and YouTube; all were still draft at audit time. Facebook Page, Instagram Professional and Threads remain connected with required publishing scopes. Google Business OAuth row is absent. TikTok has no connected Production account, X write API is not configured, and YouTube is private-upload only until first builder run is verified.
- GitHub Actions workflow `.github/workflows/youtube-video-builder.yml` is active at repository root. Manual dispatch API attempt returned 404; scheduled run remains the next verifiable first-run route. No YouTube MP4 has yet been confirmed rendered or uploaded.
- Paid tools, paid AI/video APIs, paid schedulers, ads, boosts, WhatsApp automation and public YouTube uploads remain OFF. Third-party platform APIs are used only where required for authorized publishing; content generation, validation, job state, retry policy, scheduling and publisher orchestration remain in PakThai source.


## 2026-12-10 — Final deployment after Google Business integration

- Final Cloudflare Worker version: `5c85eb00-1a89-41b5-96c5-78e7d27c3085`. Deployment completed successfully and retained Cron schedules `0 2 * * *`, `0 4 * * *`, and `*/10 * * * *`.
- Final validation after the last code correction: `npm test` = 257/257 PASS, inline dashboard validator PASS, `git diff --check` PASS, Wrangler dry-run PASS (885.77 KiB / 199.49 KiB gzip). GitHub main is pushed through commit `4957205`; working tree clean at deployment time.
- Live `/api/health` HTTP 200. Remote D1 read: exactly 35 drafts today, 5 per platform across all 7 destinations; all remained drafts during the read-only verification. Google Business location table created; no Google Business OAuth connection row exists yet.
- Google Business native publisher is now deployed. It will only publish once the Google Cloud project is approved, Owner OAuth consent is completed, a real authorized location is discovered/selected, and Google marks that location eligible for Local Posts. The app does not create fake listings or attempt to bypass API approval.
- Google API access prerequisites: verified and active Business Profile for 60+ days and a business website listed on that profile; submit Basic API Access request using the Cloud project number and an email that is an Owner/Manager of the GBP. Google documents 0 QPM as not approved and 300 QPM as approved. Official guide: `https://developers.google.com/my-business/content/prereqs`.
- YouTube builder remains configured with the active root-level GitHub Actions workflow. Manual workflow-dispatch attempt returned 404; scheduled execution remains pending, so no MP4 render or PRIVATE YouTube upload is claimed until a successful run is recorded.
