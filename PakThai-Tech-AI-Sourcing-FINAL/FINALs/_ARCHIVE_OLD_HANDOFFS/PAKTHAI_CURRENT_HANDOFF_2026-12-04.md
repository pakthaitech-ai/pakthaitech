# PakThai Tech â€” Current Resume Handoff
**Checkpoint:** 2026-12-04 (Asia/Karachi)
**Project:** `D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL`
**Production Worker:** https://pakthai-ai-sourcing.pakthaitech.workers.dev
**Store:** https://pakthai-tech-store.pages.dev

## Latest verified production deployment
- Owner explicitly requested the deployment on 2026-12-04.
- Production Worker version: `d13dd872-d224-4035-bff7-f8a1ccf16a70` (100% traffic).
- Wrangler 4.163.0; uploaded bundle 796.19 KiB (178.11 KiB gzip).
- Deploy command completed successfully; triggers remain `0 2 * * *`, `0 4 * * *`, `0 * * * *`.
- Full project tests: **212 passed, 0 failed**; dashboard inline validation PASS (HTTP 200, 2 inline scripts); Wrangler dry-run PASS.
- Production smoke after deploy: `/` 200; `/api/health` 200; `/api/catalog` 200; unauthenticated `/social-publishing` 401 and Threads/GBP Owner status routes 403 (expected access protection).
- Production health body confirmed service online. Deployment list confirms version above is latest.
- Bindings confirmed D1 and AI; `EMAIL_AUTO_REPLY_ENABLED=false`, `WHATSAPP_AUTOMATION_ENABLED=false`. No publishing, paid ad or external outreach action was performed during deploy.
- Important: repo working tree contains many uncommitted project edits and adjacent Store/payment files. Do not reset, clean, stage, commit, or overwrite them blindly. Deployment was explicitly approved and tests/dry-run passed.

## Social publishing target and safeguards
- Six destinations: Facebook, Instagram, TikTok, YouTube, Threads, Google Business Profile.
- Engine target: up to five organic product drafts per platform per Pakistan date (up to 30/day if five eligible catalog products exist); distinct catalog products and 14-day reuse avoidance. This is draft generation, not auto-posting or paid ads.
- Auto-publish OFF; paid ads/boosts OFF; TikTok Direct Post OFF; YouTube public/unlisted/scheduled publishing OFF.
- Facebook requires exact-post Owner approval; TikTok remains Inbox draft only; YouTube upload PRIVATE-only with Owner confirmation.
- No email/WhatsApp automation; preserve current false flags.
- Never publish without Owner approval of exact content.

## Threads â€” current resume point
- Meta Developer app PAKTHAI TECH, app ID `2689904551425462`; Threads app ID `4646635632250200`.
- Threads callback saved: `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/threads/callback`.
- Latest browser page is Meta Developer > Access the Threads API > Permissions and features. Screenshot/current page shows `threads_basic` and `threads_content_publish` = **Ready for testing**; Threads Trending Topics also Ready for testing. This means test permissions, not account connected.
- Threads tester invite acceptance remains **unconfirmed**. Prior Threads Website permissions > Invites showed PAKTHAI TECH, with no Accept button; tapping title opened Privacy Policy. Do not remove invite or click policy link again.
- Browser tabs verified: Meta Developer current tab; Threads Activity tab; PakThai Owner `/owner` tab. Owner dashboard currently displays secure login; no Owner session, and its data APIs return 401.
- Next: check Meta app roles at `https://developers.facebook.com/apps/2689904551425462/roles/roles/?business_id=1393671879547200` and test users page if needed. Confirm tester is Active; do not assume from Ready for testing.
- Once accepted, Owner signs into `/owner`, opens Social Publishing, Connect Threads, grants required scopes; then verify dashboard/API connected status. OAuth consent itself does not publish.

## Other platform state to verify next
- YouTube OAuth was previously confirmed connected/encrypted; private resumable upload route is deployed. No real video upload is confirmed in this checkpoint. Confirm UI after Owner login; use only Owner-selected file and PRIVATE.
- TikTok review status was last recorded In Review on the November handoff; because it is now December, check current portal status once. Do not re-submit/reset unless a review action is required. Inbox-only, no Direct Post.
- Google Business Profile still needs OAuth redirect/scope and separate Google API project approval; do not call connected until verified.
- Facebook and Instagram were previously connected, but do not infer recent publishing from connection status.

## Resume order
1. Read this handoff first (supersedes `PAKTHAI_CURRENT_HANDOFF_2026-11-19.md`).
2. Finish verifying Threads tester Active/accepted.
3. Owner login and Connect Threads; verify status.
4. Check TikTok review and GBP approval blockers.
5. Confirm YouTube private upload control, but do not upload until Owner selects/approves the exact video.
6. Keep all safety gates above; no deployment needed unless a further source change is made and approved.



## 2026-12-04 â€” Threads OAuth app-ID fix deployed; Owner consent is open
- Owner resumed and confirmed dashboard session; Browser page `/owner` reports Signed in: Owner. No repeated login was needed.
- Social Publishing live page confirmed Facebook connected, Instagram connected, YouTube connected; TikTok not_connected, Threads not_connected, Google Business not_connected. Auto-publish OFF.
- Started Threads OAuth once; original failure was Threads error 4476002 (â€œNo app ID was sentâ€). Source used general Meta app ID for Threads OAuth. Updated code to use dedicated `THREADS_APP_ID` with configured public Threads app ID `4646635632250200`, keeping existing Meta app ID for Facebook/Instagram; app secret remains read from Worker secret with optional dedicated Threads secret fallback. No secret value was viewed.
- Added `THREADS_APP_ID` Worker variable in `wrangler.jsonc`, and strengthened Threads OAuth tests to assert the correct client_id in authorization and token exchange.
- Validation: full suite 212/212 PASS; dashboard inline validation PASS; Wrangler dry-run PASS (796.44 KiB / 178.17 KiB gzip).
- Owner-approved deployment completed: Worker version `977e5cc3-4aae-47e7-a775-58306fe2ec63` at 100% traffic. Health endpoint 200; triggers unchanged.
- Retried OAuth after deploy. Threads now opens the proper consent flow with `app_id=4646635632250200`, requested scopes `threads_basic` and `threads_content_publish`, and exact callback. Owner status endpoint returns `app_configured=true`, `connected=false` (expected until consent is granted). The consent page is open in browser tab; user must review and approve/continue. This is a permission grant and cannot be silently accepted by the assistant.
- No post published, no video uploaded, no ad/spend, and no automated outreach. Next: Owner clicks the consent/Continue/Allow action on the open Threads page; then refresh `/api/threads/status` and Social Publishing to verify connected.
- Preserve all unrelated uncommitted files and prior safety gates.


## 2026-12-04 â€” Re-review of Threads secret history (corrected)
- User asked to re-check whether Threads/App Secret was already configured before asking them to add it again. Reviewed Cloudflare Worker Production > Runtime variables and secrets and read-only `wrangler secret list` (names only, never secret values): `META_APP_ID` and `META_APP_SECRET` both exist as encrypted Worker secrets. `THREADS_APP_ID` exists as a plain variable with value `4646635632250200`. There is no separately named `THREADS_APP_SECRET` in the current Worker secret inventory.
- Earlier 2026-11-19 handoff explicitly says Threads app secret was populated/masked in Meta Developer and must not be read/recorded. Therefore previous assistant claim that the secret had not been installed at all was inaccurate. The code currently falls back `THREADS_APP_SECRET || META_APP_SECRET`, and `/api/threads/status` reports `app_configured:true`, confirming a secret is available to the Worker environment. Do NOT ask user to paste a secret or blindly add/replace one. Do not overwrite existing `META_APP_SECRET`.
- OAuth authorization returned to callback, but connection remains false; the exact provider token-exchange failure is not yet established by a captured safe diagnostic. Next investigate Worker logs / Meta token-exchange response using redacted diagnostics (HTTP status and safe error code only, never client_secret, auth code, access token, or full request URL). Only if evidence proves Threads product secret differs should a dedicated `THREADS_APP_SECRET` be added, using Meta UI's masked secret locally in Cloudflare. Avoid making user re-login until diagnostic plan is ready.


## 2026-12-04 â€” Full review, AI fallback/subrequest fixes, TikTok review fixes, latest deploy
- Owner requested review and deploy. Production Worker latest version: `cc43aee8-af73-4032-8ab6-b8a7e7c397c6`, deployed 100%, cron schedules preserved (`0 2 * * *`, `0 4 * * *`, `0 * * * *`).
- Tests 212/212 PASS; dashboard inline validation PASS; Wrangler dry-run PASS (798.01 KiB / 178.41 KiB gzip). Deploy exit code 0.
- Live smoke: `/` 200, `/api/health` 200, `/api/catalog` 200, `/terms-of-use` 200, `/privacy-policy` 200; unauthenticated `/social-publishing` 401 expected. Live page-content assertions confirmed terms explicitly defines PakThai Tech and we/us/our, revised date 4 Dec 2026, visible app-icon markup in Home/Privacy/Terms and favicon links.
- TikTok Developer portal was checked directly: Production app status **Rejected / Not approved**, updated Dec 2, 2026. Reviewer requests Terms to clearly identify PakThai Tech and the meanings of we/us/our; same app icon to appear on website, browser favicon, Privacy Policy and Terms. Worker pages updated and deployed; app review has NOT been resubmitted. User must use TikTok portal Return to Draft/submit revision and ensure demo requirements/reviewer notes are satisfied.
- AI reliability fixes: deprecated `@cf/meta/llama-3.2-1b-instruct` fallback replaced with Cloudflare-recommended `@cf/qwen/qwen3.8-27b` in seller screening, buyer screening and Gmail negotiation. Buyer screening batch capped at 1 per run to reduce Free Worker subrequest exhaustion; fallback/model tests updated. The primary model remains `@cf/google/gemma-4-26b-a4b-it`.
- Threads OAuth safety correction: Threads now requires the dedicated `THREADS_APP_SECRET`; it no longer falls back to general Meta/Facebook `META_APP_SECRET`. Threads status after deploy returns `app_configured=false`, `connected=false` because the dedicated secret has not been entered in Cloudflare. Existing `META_APP_SECRET` remains intact; no secret value has been viewed or exposed. Do not retry OAuth until the Threads secret is set. User must add the masked Threads App Secret from Meta Threads API settings using secure CLI prompt `npx wrangler secret put THREADS_APP_SECRET`; paste only into that terminal prompt, never into chat. Then one Connect Threads authorization and verify status.
- Threads tester acceptance and connection remain unverified/not connected. Facebook, Instagram and YouTube were connected on Social Publishing dashboard; TikTok and GBP are not connected. Auto-publish OFF; no posts, video uploads, paid ads or outbound messages occurred.
- Preserve all unrelated working-tree changes; no git reset/clean/commit. Latest canonical resume remains this file.


## 2026-12-04 â€” Session handoff addendum: TikTok Draft icon/demo and Desktop Commander

### Exact point reached in this session
- User selected TikTok Developer app page: https://developers.tiktok.com/app/7709371094968518676/pending
- User pressed Return to Draft, uploaded a new PakThai Tech app icon, and pressed Save.
- Browser read-back confirmed app is in **Draft**; History records **Dec 4, 2026 1:16 PM â€” Updated App icon**. Therefore icon change was saved in portal history.
- Page still contains a visible toast â€œFailed to upload â€” Image must be 1024x1024.â€ Because history records the icon update, do not assume current upload failed; inspect the currently rendered icon/error after refreshing before resubmission.
- TikTok Basic information: app name pakthai tech; category Others; description: PakThai Tech helps manage product content and upload video drafts to TikTok.; Terms https://pakthai-ai-sourcing.pakthaitech.workers.dev/terms-of-use; Privacy https://pakthai-ai-sourcing.pakthaitech.workers.dev/privacy-policy; Web URL https://pakthai-ai-sourcing.pakthaitech.workers.dev/.
- App Review text explains Login Kit user.info.basic, Content Posting API video.upload, Inbox draft flow, creator manual review/publish, Direct Post disabled, no automatic publishing or ads. It is 515/1000 characters.
- Demo file shown in portal: WhatsApp Video 2026-11-17 at 12.10.52 PM.mp4. Remote PC file confirmed at C:\Users\WAQAR\Videos\WhatsApp Video 2026-11-17 at 12.10.52 PM.mp4, size 2,368,233 bytes (~2.26 MiB), under TikTok's 50MB limit. File presence/size checked; visual/end-to-end content suitability NOT verified. Portal requires demo showing full Login Kit + Content Posting API/scopes, web domain matching, UI interactions, and sandbox demonstration for first-time approval. Do not submit until adequacy checked.
- Products/scopes: Login Kit, Content Posting API; user.info.basic, video.upload. Redirect URI https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/tiktok/callback. Upload-to-TikTok draft Inbox enabled; Direct Post unchecked and MUST remain OFF.
- TikTok app is not connected to PakThai Social Publishing Worker; review is Draft, not approved, no TikTok OAuth connection, and no video posted/uploaded by our workflow.

### Desktop Commander / remote access
- User ran the official Windows reconnect .cmd from Desktop Commander Remote MCP. Terminal logs showed Local MCP connected, Remote MCP connected, session restored, device marked online and ready.
- Online device: DESKTOP-MRO7VUR, ID 19b68e6c-6ee8-4440-817d-69c1a13ba6a1, version 0.3.5. list_devices verified Online.
- Keep Remote Desktop Commander terminal open/minimized; do not Ctrl+C or shut down.
- Desktop Commander can access authorized files and execute PowerShell/terminal commands. It does NOT provide mouse, keyboard, screen or browser-control capability; official Help Center search confirmed these are not part of Desktop Commander. Browser connector here can read tabs but has no click/control action.
- Browser tabs include TikTok Developer portal, PakThai Social Publishing, Threads, Facebook, Instagram, YouTube, Cloudflare, Meta Developer and ChatGPT. TikTok tab ID 2131499318; dashboard tab 2131499317.
- User is exploring ChatGPT Desktop Work/Computer Use or browser extension for UI control. Do not claim capability is active; re-check available tools after setup.

### Safe next actions / exact resume plan
1. Read this canonical handoff and addendum first. Canonical file: FINALs\PAKTHAI_CURRENT_HANDOFF_2026-12-04.md.
2. Refresh TikTok Developer portal and confirm the saved icon is currently displayed; resolve any current validation error.
3. Inspect existing demo video safely and verify it clearly demonstrates Login Kit authorization/profile and Content Posting API upload-to-Inbox draft end-to-end, correct website domain, relevant scopes, and sandbox where required. If insufficient, prepare a compliant replacement from the real site; do not fabricate UI or claim an unimplemented feature.
4. Confirm Terms/Privacy/website icon alignment already deployed and reviewed in prior checkpoint; public pages previously returned HTTP 200 and shared favicon/app icon assets.
5. After validation, ask Owner for explicit final approval before Submit for review. Never enable Direct Post or auto-publish.
6. Continue other platform approval/connection checks after TikTok review is correctly submitted; no production deploy is needed for portal-only icon/demo work.

### Overall project safety and platform state
- Latest Worker deployment and tests 212/212 passed are recorded earlier in this file. Do not deploy unless code changes and Owner explicitly approves.
- Facebook, Instagram, YouTube connected per last dashboard check; Threads and Google Business Profile not connected at last confirmed dashboard state; TikTok not connected.
- Target: five organic product drafts per destination per Pakistan date (up to 30/day across six destinations), not auto-publishing.
- Auto-publish OFF, TikTok Direct Post OFF, YouTube public/unlisted/scheduled OFF; YouTube upload PRIVATE-only and exact file requires Owner approval. No posts/video uploads/ads/outreach without explicit Owner approval.
- Preserve uncommitted project changes; never git reset/clean or overwrite unrelated files. Do not expose tokens, client secrets, OAuth codes or private account credentials.


## 2026-12-04 â€” TikTok demo video review and sandbox setup
- Reopened and played the complete 16-second attached file `WhatsApp Video 2026-11-17 at 12.10.52 PM.mp4` from the local Videos folder. It is a hardware/PC promo montage (PakThai storefront image and gaming hardware), not a recording of the PakThai website UI or TikTok integration. It does not demonstrate Login Kit, user.info.basic consent/profile, Content Posting API, video.upload, Inbox draft, or the required matching website flow. Do not reuse it for app review.
- File remains 2,368,233 bytes and is still attached to the Production Draft. No upload or submit occurred.
- Production app remains Draft; current icon is visible and the portal history shows the Dec 4 icon update. Local candidate `C:/Users/WAQAR/Pictures/PakThai_Tech_TikTok_App_Icon_1024x1024.png` is 1024 x 1024 and ~1.01 MB, within TikTok's stated icon limit. Direct Post is OFF.
- Created TikTok Sandbox `PakThai TikTok Review Sandbox` (ID `7715360529862232071`) by cloning the Production Draft, then clicked Apply changes and verified the portal said Saved. Sandbox has Login Kit, Content Posting API, scopes `user.info.basic` and `video.upload`, and the production callback/domain. Direct Post is OFF. No target account is added yet.
- TikTok's official Add a Sandbox guide says adding a target account requires signing in to that TikTok account and agreeing to TikTok Developer Terms. Owner must complete those credential/terms steps manually; never ask them to paste credentials into chat or enter them on their behalf. Sandbox must be tested before recording.
- Official guide also says Sandbox does not support Content Posting API for public videos. Keep the demonstration on the Inbox/draft-only flow and verify that flow in the Sandbox; do not enable Direct Post.
- Implementation review found `src/tiktok-oauth.js` currently reads only `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET` and the Production OAuth workflow. It has no distinct sandbox credentials or sandbox routing. Before any live demonstration, prepare an isolated sandbox-capable integration path and verify it without altering Production credentials. Any deployment still needs the Owner's explicit approval.
- The live Social Publishing dashboard currently reports TikTok `not_connected`, Threads `connected`, Auto-publish OFF. TikTok OAuth/upload was not run.
- This review did not run tests or modify application code. Existing uncommitted project/store changes remain untouched. Latest prior handoff test result remains 212/212 PASS.
- Next safe sequence: Owner adds/authorizes a target TikTok account in the Sandbox; prepare isolated sandbox credential/config support; verify Login Kit consent and `video.upload`; record a real UI walkthrough showing the actual domain and Inbox draft flow; replace the unsuitable promo montage. Do not upload the replacement to the Production Draft, submit for review, deploy, or publish without the required explicit approval.

## 2026-12-04 â€” TikTok Sandbox target account and isolated OAuth groundwork
- Owner manually completed TikTok sign-in and Developer Terms step for Sandbox target account. Portal now lists `pakthai.tech` as the sole target user (Dec 4, 2026 2:47 PM).
- Added `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/tiktok/sandbox/callback` as a second Web Redirect URI in `PakThai TikTok Review Sandbox`; clicked Apply changes and verified the portal's `Saved` confirmation. Production app settings were not changed. Direct Post remains OFF; scopes remain `user.info.basic` and `video.upload`.
- Added isolated Sandbox OAuth paths in `src/tiktok-oauth.js`: `/oauth/tiktok/sandbox/start`, `/oauth/tiktok/sandbox/callback`, and Owner-only `/api/tiktok/sandbox/status`. These select only `TIKTOK_SANDBOX_CLIENT_KEY` / `TIKTOK_SANDBOX_CLIENT_SECRET` and use separate `tiktok_sandbox_oauth_states` / `tiktok_sandbox_social_connections` tables. Existing Production paths and credential names are unchanged. Sandbox status explicitly reports no draft uploader; sandbox Content Posting upload has not been implemented or exercised.
- Syntax validation: `node --check src/tiktok-oauth.js` passed. The project test suite was not run. No TikTok credentials were read or set, no OAuth app permission was granted, and no TikTok video was uploaded. No deploy or Production review submission occurred.
- Next gates: code is local only. Deploying this callback path or adding Cloudflare Sandbox secrets will change the Worker and requires the Owner's explicit deployment approval. After that, Owner must review/approve TikTok Login Kit permissions at consent. Content Posting API draft testing requires a separate isolated uploader and explicit approval of the exact video upload to the Sandbox account. Do not publish, submit app review, enable Direct Post, or touch Production credentials.

## 2026-12-04 â€” Sandbox Inbox demo deployed; cross-platform dashboard rechecked
- Owner authorized deployment. Added and deployed isolated Sandbox OAuth plus a separate Owner-only demo page `/tiktok-sandbox` and Inbox-only draft upload endpoint `/api/tiktok/sandbox/upload-draft`. Sandbox OAuth uses `TIKTOK_SANDBOX_CLIENT_KEY` / `TIKTOK_SANDBOX_CLIENT_SECRET`, separate OAuth state, connection and upload audit tables, same-origin checks, allowed media types/size, upload-host validation and unique request IDs. It has no publish/Direct Post route. Production TikTok credentials/connections remain on their existing paths.
- Latest Worker version: `eb69eb29-b476-49bc-8da4-5872a9f7846d` (100% traffic; scheduled triggers unchanged: `0 2 * * *`, `0 4 * * *`, `0 * * * *`).
- Verification: full suite 214/214 PASS, dashboard inline validation PASS, Wrangler dry-run PASS (809.30 KiB / 180.57 KiB gzip). Post-deploy smoke: `/api/health` 200, `/api/catalog` 200, `/tiktok-sandbox` 401 unauthenticated (Owner-only), `/api/tiktok/sandbox/status` 403 unauthenticated (Owner-only), `/social-publishing` 401 unauthenticated (expected). Owner browser rendered both Social Publishing and the new Sandbox page.
- Social Publishing live owner view: Facebook connected, Instagram connected, YouTube connected, Threads connected; TikTok not_connected, Google Business Profile not_connected. Auto-publish OFF. Five daily drafts are present for each destination; Instagram drafts need image assets, TikTok and YouTube drafts need video assets. No post or video upload was made.
- TikTok Sandbox portal lists target `pakthai.tech` and the Sandbox callback URI was saved. Cloudflare secret inventory has Production TikTok names only; `TIKTOK_SANDBOX_CLIENT_KEY` and `TIKTOK_SANDBOX_CLIENT_SECRET` are absent. Sandbox page therefore correctly shows no Sandbox account connected until Owner securely provisions those credentials and grants Login Kit scopes. Sandbox OAuth consent, Inbox upload, Production review submission, and social posts remain unperformed.
- Prepared `tools/setup-tiktok-sandbox-secrets.ps1` for Owner-run secure entry of Sandbox credentials into Cloudflare; it was syntax-parsed but not executed. Credentials must not be sent in chat. This remaining manual credential step creates a Worker version; afterwards open `/tiktok-sandbox`, review TikTok Login Kit permissions, then approve an exact test-video upload to Sandbox Inbox before using the demo upload button.

## 2026-12-04 â€” Newly added local video inspection
- Inspected every video currently present in `C:\Users\WAQAR\Videos` with local media metadata and representative frames across each clip. Original source files were not modified.
- `C:\Users\WAQAR\Videos\Download.mp4`: 20.87 seconds, 1,683,748 bytes, vertical H.264 576x1024. Full clip is a TikTok-watermarked PakThai hardware/store promo montage. It does not show TikTok Login Kit, OAuth consent/profile, Content Posting API, or Inbox draft interaction.
- `C:\Users\WAQAR\Videos\.mp4` (Windows Explorer previously displayed this as `Download (2).mp4`): 100.83 seconds, 5,739,410 bytes, vertical H.264 576x1024. Full clip is another hardware/store montage; no Login Kit or Content Posting API flow is shown.
- Both files are below TikTok's 50 MB per-demo-video limit. Current App Review Guidelines specify a maximum of five demo videos, up to 50 MB each, and require complete end-to-end flows, visible UI interactions, matching web domain, and sandbox demonstration for first-time review; they do not state a 50-second duration cap: https://developers.tiktok.com/docs/en/app-review-guidelines
- Neither clip can be made into a truthful review demo by trimming. Do not attach either as the Login Kit/Content Posting review demonstration. `Download.mp4` may be considered separately as an ordinary promotional social draft, subject to the Owner's exact upload approval; no upload or post was made.
- No app code changed in this inspection. Latest deployed Worker remains `eb69eb29-b476-49bc-8da4-5872a9f7846d`; no redeploy was needed. Sandbox client key/secret remain unprovisioned in Cloudflare, so an actual sandbox OAuth + Inbox draft walkthrough cannot yet be recorded.
- Next: securely provision Sandbox credentials through the prepared local setup script, complete sandbox authorization and approved test draft workflow, then record the actual site/domain and end-to-end flow. Do not submit TikTok review or upload/post any video without the Owner's explicit approval.

## 2026-12-04 â€” Social publishing fixes and deployment
- Owner explicitly authorized fixes and deployment. Latest Production Worker version is `1d0cac2a-b60d-4a33-82de-111ff20e17e5` at 100% traffic. Wrangler deploy completed successfully; all three existing cron schedules remain `0 2 * * *`, `0 4 * * *`, `0 * * * *`.
- Added X/Twitter to daily social draft generation as a text-only draft destination. The social engine now targets seven destinations and generates up to 35 drafts/day when five eligible catalog products exist. X OAuth/API write access is not implemented or configured, so status remains not connected and the app cannot publish X posts. No X post was created. Because today's scheduled run had already completed, X drafts start on the next scheduled generation unless a backfill is deliberately added.
- Removed the unsupported 5 MB minimum on TikTok Production and Sandbox video upload validation. TikTok's official Content Posting Media Transfer Guide allows videos under 5 MB to be uploaded as one complete chunk; both routes already send a single chunk. The UI now describes this. Removed the arbitrary 5 MB minimum for YouTube uploads too; the private resumable upload route supports small final chunks. The existing 64 MB application safety cap remains.
- Existing social publishing tests were updated for seven destinations and 1,683,748-byte videos. Full test suite: **214 passed, 0 failed**; inline dashboard validation PASS; Wrangler dry-run PASS (809.78 KiB / 180.70 KiB gzip). Post-deploy health/public-route smoke: `/`, `/api/health`, `/api/catalog`, `/terms-of-use`, `/privacy-policy` all HTTP 200; `/social-publishing` and `/tiktok-sandbox` HTTP 401, status APIs HTTP 401/403 without a session (expected Owner protection). Wrangler deployment list confirms the new version at 100%.
- Read-only Production D1 status (connection rows/scopes only; no tokens read): Facebook Page `Pakthai TECH` connected with `pages_manage_posts`; Instagram `@pakthai.tech` connected with `instagram_basic,instagram_content_publish`; Threads `pakthai.tech` connected with `threads_basic,threads_content_publish`; YouTube connected with `youtube.upload`. TikTok Production has no connected row; TikTok Sandbox credentials (`TIKTOK_SANDBOX_CLIENT_KEY` / `TIKTOK_SANDBOX_CLIENT_SECRET`) are still absent from Worker secrets and no Sandbox target account is connected to the Worker. Google Business Profile has no connection row; its API approval remains a separate gate. Instagram drafts need image assets; TikTok and YouTube drafts need video assets. Facebook publish remains manual and requires exact-post owner action. Auto-publish, TikTok Direct Post, public/scheduled YouTube and paid ads remain OFF.
- TikTok App Review Draft video state corrected from earlier note: `Download.mp4` (20.87 seconds, 1,683,748 bytes) is attached in the Production Draft and the portal showed `Saved`. It is a TikTok-watermarked hardware promo, not the required Login Kit + Content Posting API walkthrough. The app review was not submitted, and no social post/video was uploaded to any social account.
- The Owner dashboard's read-only Engine Health monitor reports AI seller-screening and buyer-screening failures with Cloudflare error 4006: daily Free allocation of 10,000 neurons exhausted. This is a Cloudflare quota/plan limit, not a social publishing route error. No paid-plan change or purchase was made.
- Remaining external blockers: provision TikTok Sandbox credentials through the prepared secure script and grant/verify OAuth on the target account; Google must approve/enable Business Profile API for the Cloud project; X needs an X Developer app with API write access and secure credentials; supply/select usable Instagram image and video assets. Do not submit TikTok review, authorize/post to social accounts, or upgrade a paid plan without the required explicit Owner action.


## 2026-12-04 â€” TikTok Sandbox credentials securely provisioned (verified)
- Owner ran `tools/setup-tiktok-sandbox-secrets.ps1` from the project root. Terminal reported successful upload of `TIKTOK_SANDBOX_CLIENT_KEY`; script completed its second Wrangler secret submission without showing credential values.
- Read-only `npx wrangler secret list` against the configured Production Worker `pakthai-ai-sourcing` confirmed BOTH names exist: `TIKTOK_SANDBOX_CLIENT_KEY` and `TIKTOK_SANDBOX_CLIENT_SECRET`. Secret values were not retrieved or displayed. Do not repeat credential entry unless safe status diagnostics prove a value is invalid.
- TikTok Sandbox portal tab still shows the correct sandbox, target account `pakthai.tech`, Login Kit + Content Posting API, scopes `user.info.basic` and `video.upload`; Direct Post remains unchecked. Both sandbox and production redirect URIs are present.
- Read-only Social Publishing dashboard still reports TikTok `not_connected`; credentials existing does NOT mean OAuth is authorized. No OAuth consent or video upload has been completed in this step.
- Next: Owner opens the protected `/tiktok-sandbox` page while signed into PakThai Owner, starts Sandbox Connect/authorization, reviews and approves TikTok consent in TikTok's own screen, then returns to Sandbox page and checks connection status. Use the Sandbox page, NOT production `/oauth/tiktok/start`. After connected, only proceed to Inbox draft upload after Owner selects and explicitly approves the exact test video. No public post, Direct Post, Production OAuth, TikTok review submission, or deployment was performed in this checkpoint.


## 2026-12-04 â€” TikTok client_key OAuth failure diagnosed; credential script repaired
- Browser tab inspection showed TikTok OAuth authorize URL contains `client_key=%16` (control character), confirming malformed key was passed to TikTok, not an account/consent issue. Error log ID: `202612042034273847D01FB136FD0D978E`.
- Inspected `src/tiktok-oauth.js`: Sandbox OAuth start uses `env.TIKTOK_SANDBOX_CLIENT_KEY` and builds authorization URL from it. Inspected setup script: previous `Read-Host -AsSecureString` was incompatible with clipboard paste in this terminal; user pasted a control character rather than credential.
- Replaced `tools/setup-tiktok-sandbox-secrets.ps1` with clipboard-based safe input: user clicks portal Copy, presses Enter (does not paste at prompt), script reads clipboard, trims and checks minimum length, clears clipboard, passes secret values to Wrangler stdin, never prints values. PowerShell parser syntax check passed.
- Script has NOT been run after this repair yet. Next action: run from project root, for each prompt copy the exact Sandbox Client Key/Secret from Sandbox Credentials portal and press Enter. Confirm length validation then Wrangler reports both secret names uploaded. Then retry Sandbox OAuth. Do not use Production credentials, don't expose values, and don't deploy/post content.


## 2026-12-04 â€” Corrective audit after repeated TikTok Sandbox `client_key` errors (authoritative update)
- Owner requested a full audit before any further PowerShell instructions. No OAuth retry, credential submission, deployment, TikTok consent, or video upload was performed during this audit.
- Read the live TikTok Developer Portal Sandbox > Credentials tab and the failed authorization browser tab. The authorization URL's `client_key` parameter was `%16` followed by the Sandbox **Client Secret** shown on the portal page. This is direct evidence the Cloudflare value named `TIKTOK_SANDBOX_CLIENT_KEY` is wrong: it contains a hidden control byte (0x16) plus the secret value, not the Sandbox Client Key. TikTok's `error_type=client_key` is therefore caused by a malformed/wrong key value, not callback URI, scope, target user, or missing deployment.
- Cloudflare's `Success! Uploaded secret ...` confirms only that a secret was stored under that name; it does not validate that the value is the correct key. Repeated uploads of the same variable name did not fix the value. Earlier notes attributing this solely to the old secure-input prompt/clipboard method were incomplete; the live URL and portal credentials are the definitive evidence.
- Security: the Sandbox Client Secret was visible in the Developer Portal/browser text during this audit and has been used as the key value. Treat it as compromised and rotate/regenerate it in TikTok Sandbox Credentials before reuse. Do not copy it into chat, screenshots, logs, or handoff. Production credentials remain separate and must not be used.
- Source audit: `src/tiktok-oauth.js` correctly selects `TIKTOK_SANDBOX_CLIENT_KEY` for Sandbox start and passes it to `URLSearchParams(client_key)`; Sandbox/Production credential paths and D1 tables are separated. No source defect was found that would swap the names. Added a local fail-closed guard rejecting hidden control characters in either Sandbox credential before redirect, plus a regression test in `tiktok-oauth.test.mjs`. This code change is LOCAL ONLY and has not been deployed.
- Replaced `tools/setup-tiktok-sandbox-secrets.ps1` with clipboard-copy-only input: user clicks TikTok's Copy control and presses Enter (does not type/paste into terminal); script reads clipboard, rejects control characters/short values, clears clipboard, checks key and secret are not identical, then pipes them to Wrangler without printing values. PowerShell parser validation passed. Script has NOT been run after this change; the Client Secret must first be rotated.
- Validation after local source/test/script edits: `node --check src/tiktok-oauth.js` PASS; `node --check tiktok-oauth.test.mjs` PASS; PowerShell parser PASS; full `npm test` PASS (process exit 0; Sandbox malformed-key regression test PASS); Wrangler `--dry-run` PASS (810.13 KiB / 180.80 KiB gzip). No production deployment was made. Existing uncommitted project/store edits were preserved.
- Required next gate, NOT a PowerShell command yet: Owner manually rotates Sandbox Client Secret in TikTok portal. Then copy the Sandbox Client Key and newly rotated Sandbox Client Secret separately using the portal Copy buttons. Only after Owner confirms the portal rotation/copy is complete may the repaired script be run once. Afterwards inspect the new authorize URL locally for absence of control characters and ensure its key matches the Sandbox Client Key before consenting. If mismatch, stop; no repeated blind retries. Never upload or publish a video during OAuth verification.
- Production Worker remains the previously recorded deployed version; local validation does not mean this new guard is live. Deploy only after explicit Owner approval and a confirmed need. Auto-publish and Direct Post remain OFF.



## 2026-12-04 — Final session handoff: TikTok Sandbox client credential blocker (STOP POINT)

### What was accomplished today
- Confirmed the repeated TikTok OAuth failure is a malformed Sandbox `client_key`, not a callback/scope/redirect issue. A captured authorize URL contained a hidden leading control byte (%16) and the credential string matched the exposed Sandbox Client Secret rather than the proper Client Key. Do not reproduce or record the credential value.
- Identified that the Sandbox Client Secret had been exposed in prior terminal/chat messages. Owner rotated it multiple times during the troubleshooting; most recently Owner reported a fresh rotation. Any secret shown in terminal/chat must be considered compromised and rotated again before use. Never include any key/secret in handoff or chat.
- Reviewed and modified `tools/setup-tiktok-sandbox-secrets.ps1` several times. Latest local version: clipboard-based input, rejects control characters, clears clipboard, avoids printing credentials, checks key/secret are distinct, uploads only the Sandbox names. Latest correction captures Read-Host output into `$null` so prompt text is not returned as credential data. PowerShell parser validation passed after latest edit.
- Added a fail-closed malformed-credential guard to `src/tiktok-oauth.js` and regression test in `tiktok-oauth.test.mjs`; full npm suite previously passed (212/212 in the earlier audit), Node syntax checks and Wrangler dry-run passed. This source guard is local-only and NOT deployed.
- Updated this canonical handoff and `NEXT_SESSION_START_HERE.md` with the root cause and next steps. No Production deploy or TikTok video/post was performed in this credential repair session.

### Latest attempt / actual status
- Owner ran the setup script. The script displayed both clipboard prompts, then Wrangler reached `Submitting validated Sandbox credentials...` and appeared stuck with a spinner/backslash.
- Owner interrupted with Ctrl+C and returned to the PowerShell prompt. This means the upload result is **UNKNOWN / possibly partial**. Do not state that both secrets were saved. A Client Key upload may have completed before interruption; Client Secret upload may not have.
- After the interruption, no OAuth retry was made. No authorization, Inbox upload, Production review submission, or social post occurred.
- The latest script was then corrected again; parser check reported `PowerShell syntax PASS`. The corrected script has NOT been run after this final edit.
- Owner accidentally pasted credential text into the PowerShell command line and ChatGPT on more than one occasion. Those credential strings are intentionally omitted from this handoff. Treat all exposed Sandbox secrets as compromised; rotate again before next attempt. Production credentials must remain untouched.

### Next session — exact safe order
1. Read this section first. Do not repeat old instructions that assume upload succeeded.
2. Owner rotates the Sandbox Client Secret once more in TikTok Developer Portal > Sandbox > Credentials. Keep the new value private. Sandbox Client Key is a separate field; never substitute the secret for the key.
3. Do not run the setup script until its Wrangler/stdin interaction is fixed and verified. Prior pipe-to-`npx wrangler secret put` stalled; diagnose by testing Wrangler's supported secure prompt/non-echo input, one secret at a time, with no credential echoed to terminal. Do not keep rerunning the current script blindly.
4. Check Wrangler secret inventory by **names only** to establish whether `TIKTOK_SANDBOX_CLIENT_KEY` and `TIKTOK_SANDBOX_CLIENT_SECRET` exist. Never retrieve/list values. If either was stored, replace it with the newly rotated Sandbox value using a secure no-echo input method. Preserve all Production TikTok secret names/values.
5. Only after secret names and secure values are confidently provisioned, start one OAuth flow from the Owner page `/tiktok-sandbox`. Inspect the authorization URL locally in a redacted manner: confirm `client_key` corresponds to Sandbox Client Key, has no leading control byte/whitespace, and is not the secret. Do not output the full URL/key to chat/logs.
6. Then Owner reviews/approves Login Kit consent for target `pakthai.tech`; verify Sandbox status. Sandbox Content Posting is Inbox/draft-only. Approve exact test video before upload; no public post.
7. No deployment, Production credential change, Production OAuth retry, app-review submission, Direct Post enablement, or social publishing without explicit Owner approval.

### Project safety / continuity
- Keep project root: `D:\\pakthai\\PakThai-Tech-AI-Sourcing-FINAL`.
- Preserve unrelated/uncommitted files. No git reset/clean.
- Auto-publish OFF; TikTok Direct Post OFF; no public video/post; YouTube public/scheduled OFF; no ads/outbound messages.
- Latest recorded Production Worker deployment before this credential troubleshooting was `1d0cac2a-b60d-4a33-82de-111ff20e17e5` (see prior dated section); no new deploy occurred in this session.
