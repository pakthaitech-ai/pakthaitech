# PAKTHAI TECH — CURRENT HANDOFF / RESUME TOMORROW
**Checkpoint:** 2026-11-19, Asia/Karachi
**Project:** `D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL`
**Production Worker:** https://pakthai-ai-sourcing.pakthaitech.workers.dev
**Store:** https://pakthai-tech-store.pages.dev

## 1. Current overall state
The approved social-engine release was deployed to the production Worker on 2026-11-19.
- Production Worker version: `05f95b01-4d66-4549-ab4d-642d12a46642`
- Deploy completed successfully using Wrangler 4.163.0.
- Bundle: 796.19 KiB (178.11 KiB gzip).
- Cron triggers reported after deployment: `0 2 * * *`, `0 4 * * *`, `0 * * * *`.
- Production smoke checks: `/` 200, `/api/health` 200, `/api/catalog` 200. Unauthenticated `/social-publishing` 401, `/api/threads/status` 403 and `/api/google-business/status` 403 are expected Owner-login protections, not failures.
- Do not redeploy tomorrow unless a source change is needed and the Owner explicitly approves.

## 2. Social engine — deployed operating target
Six destinations: Facebook, Instagram, TikTok, YouTube, Threads and Google Business Profile.
- Target is up to **5 distinct organic product drafts per platform per Pakistan date** (up to 30 total/day) when at least five eligible catalog products exist.
- The engine uses available catalog products and avoids products used in any social draft during the previous 14 days. If fewer than five eligible products exist, it creates fewer rather than inventing products.
- This is a draft-generation target, NOT five paid ads and NOT five automatic live posts.
- Auto-publish OFF; paid ads/boosts OFF; TikTok Direct Post OFF; public YouTube publishing OFF.
- Facebook publishing is manual and requires Owner approval of the exact post.
- YouTube upload is PRIVATE only and Owner-confirmed.
- TikTok upload is Inbox-draft only; creator reviews and publishes manually in TikTok.
- Do not publish any content without the Owner approving that exact content.

## 3. Threads — exact current state and next action
Meta Developer app: **PAKTHAI TECH**; app ID `2689904551425462`.
Threads API settings shown by Owner:
- Threads app ID field: `4646635632250200`
- Threads app secret: populated/masked (never read or record its value)
- Display name: `PAKTHAI TECH`
- Redirect Callback URL saved:
  `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/threads/callback`
- Meta page displayed **“Changes saved”**.
- Threads permissions `threads_basic` and `threads_content_publish` were earlier shown as Ready for testing.
- Threads tester account invited: `pakthai.tech` (Owner says added).

### Tester invite status — NOT YET CONFIRMED ACCEPTED
Owner opened Threads Website permissions. On the **Invites** tab, it displayed **PAKTHAI TECH** and a **Remove** button. There was no visible Accept button.
- Clicking the PAKTHAI TECH title led to the app's Privacy Policy URL, not an invitation acceptance screen.
- The last supplied page text showed the policy page/footer with no Accept control.
- Therefore do NOT claim the tester invitation was accepted or Threads is connected.
- Tomorrow resume by returning to Threads `Settings → Website permissions → Invites`; inspect whether PAKTHAI TECH is still listed. Check **Active** for PAKTHAI TECH. If it appears in Active, tester authorization is complete. If still only under Invites and there is no accept button, inspect the Threads account's notifications / Meta developer tester management invitation flow; do not click the privacy-policy link again and do not remove the invite.
- After tester acceptance is confirmed, open the authenticated PakThai Owner dashboard → Social Publishing → **Connect Threads**. Complete Meta consent for `threads_basic` and `threads_content_publish`.
- Then verify authenticated `/api/threads/status` or dashboard status reports connected. Only then mark Threads connected.
- OAuth connection does NOT publish a post. Do not publish a test post without separate exact-content approval.

## 4. Google Business Profile
- OAuth foundation and status route are deployed.
- Google Cloud setup still needs exact redirect:
  `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/google-business/callback`
- Add OAuth scope `https://www.googleapis.com/auth/business.manage` in Google Auth Platform > Data Access.
- Business Profile API project access approval is a separate gate. OAuth authorization alone does not grant API access.
- After Owner setup, use dashboard Connect Google Business Profile; status may be `api_access_pending` until Google approves the project.
- Do not claim connected or modify a Business Profile until status and API access are verified.

## 5. YouTube
- Owner completed Google OAuth earlier. The production confirmation said YouTube connected and refresh token encrypted; that confirms authorization only.
- Local PRIVATE resumable upload implementation was included in the approved 2026-11-19 deployment described above.
- Endpoint: `POST /api/youtube/upload-private`; Owner-only; MP4/MOV/WebM 5–64 MB; resumable 8 MiB chunks; encrypted session URL; SHA-256 file binding; duplicate/concurrency guards; maximum 5 uploads/day.
- Metadata hardcodes `privacyStatus=private`; no public/unlisted/scheduled path exists.
- After deployment, refresh Social Publishing and confirm the YouTube PRIVATE upload control is present. Upload only a chosen saved YouTube draft after the explicit Private confirmation. Verify in YouTube Studio. Do not change privacy to Public or schedule automatically.
- Google OAuth app was previously External + Testing; refresh authorization may expire after seven days for non-basic scope/offline access. Reconnect only if refresh fails.

## 6. TikTok
- TikTok Developer app review was last reported by Owner as **In review**; user expected an update in about two days (around 2026-11-21). Recheck only when Owner returns / review changes; do not repeatedly poll.
- Login Kit and Content Posting API foundation exists; upload is Inbox-draft only, Direct Post remains OFF.
- Local hardening added atomic D1 claim to prevent concurrent duplicate uploads, rejects redirects and fails closed as `upload_failed_needs_review` after uncertain provider/network errors. Do not blindly retry such a draft; inspect TikTok Inbox first.
- Connect account and test one genuine 5–64 MB video to Inbox only after review approval and scope verification. No public post.

## 7. Other social accounts
- Facebook Page and Instagram @pakthai.tech were previously confirmed connected in production D1 with encrypted credentials. Connection does not prove that new content has been published.
- Instagram needs an image asset for publishing; verify the media workflow before any controlled publish.
- Existing drafts must be human-reviewed for factual accuracy. Earlier note: a Dell OptiPlex draft had a CPU-generation mismatch between title and description; do not publish it until corrected.

## 8. Safety / operating boundaries
- No ads, boosts, paid placement, billing changes or auto-publishing.
- No customer/partner outreach, email or WhatsApp action as part of this social handoff.
- Keep `EMAIL_AUTO_REPLY_ENABLED=false` and `WHATSAPP_AUTOMATION_ENABLED=false` as confirmed by the latest release dry-run/deployment notes; do not alter.
- Never print, copy into docs, or disclose OAuth client secrets, access tokens, refresh tokens, encryption keys or session cookies.
- No production DB migrations or writes should be done casually. The 5-slot migration was included in the approved release; do not rerun it manually.
- No additional deploy is authorized by this handoff.

## 9. Validation / prior engineering evidence
The approved source release had:
- Full project tests: 212/212 PASS.
- Dashboard inline validation: PASS (HTTP 200; two inline scripts checked).
- Wrangler 4.163.0 dry-run: PASS, 796.19 KiB / 178.11 KiB gzip.
- D1 and AI bindings present; cron schedules unchanged.
- TikTok hardening and YouTube private-upload implementation have their own reports:
  - `FINALs/TIKTOK_OAUTH_UPLOAD_HARDENING_2026-11-19.md`
  - `FINALs/YOUTUBE_PRIVATE_UPLOAD_2026-11-19.md`
  - `FINALs/SOCIAL_5_DAILY_THREADS_GBP_2026-11-19.md`
These older reports label the code LOCAL ONLY because they were written before the approved deployment. This handoff supersedes their deployment-status statements; the engineering details and test evidence remain useful.

## 10. Exact resume sequence for tomorrow
1. Read this file first.
2. Open Threads Website permissions → Invites and Active; determine whether PAKTHAI TECH is Active. Do not follow the Privacy Policy link.
3. If tester acceptance is complete, sign in to PakThai Owner dashboard and Connect Threads.
4. Verify Threads status in dashboard/API before calling it connected.
5. Confirm YouTube PRIVATE upload control is visible after refreshing the deployed Social Publishing page; do not upload unless the Owner selects a real video and confirms PRIVATE.
6. Check TikTok review only if the portal has an updated decision; otherwise leave it alone.
7. Google Business Profile remains separate: finish redirect/scope/API access steps before connecting.
8. Keep all publishing/manual approval and no-paid-ad safety rules in force.

**Current stopping point:** Threads invite is visible in Threads Website permissions → Invites, but acceptance and OAuth connection are not yet verified. Resume here.
