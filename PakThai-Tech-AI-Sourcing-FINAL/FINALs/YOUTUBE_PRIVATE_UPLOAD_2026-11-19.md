# YouTube Private Resumable Upload — 2026-11-19

**Status: LOCAL ONLY — NOT DEPLOYED.** The production Worker currently has the YouTube OAuth connection only. This feature is prepared and tested locally; do not expect the production Social Publishing page to show the YouTube upload control until a separately approved deployment.

## Implemented locally

- Added `src/youtube-upload.js`, wired through the existing YouTube route handler at `POST /api/youtube/upload-private`.
- Owner-only and same-origin checks; requires the existing connected YouTube account and exact `youtube.upload` scope.
- Accepts MP4, MOV or WebM, 5–64 MB, and only a saved YouTube draft.
- Uses YouTube Data API v3 `videos.insert` resumable protocol in 8 MiB chunks. It queries the server's accepted byte range after interrupted transfers and resumes the same session on retry.
- Resumable session URL is AES-GCM encrypted at rest. A SHA-256 fingerprint binds the session to the exact selected file; same size/type but different bytes cannot resume it.
- D1 atomic draft claim, session lock/lease, one upload session per draft and duplicate-upload prevention.
- Access tokens are refreshed server-side from the encrypted refresh token; the short-lived access token remains in request memory only.
- Metadata uses the saved draft title/description, category 22, `privacyStatus: private`, and `selfDeclaredMadeForKids: false`. No public or scheduled status is exposed by the endpoint.
- Five-upload/day local safety cap. Google documents `videos.insert` in a separate 100-uploads/day quota bucket and currently prices an upload at 1 unit; the five/day guard is intentionally more conservative.
- Dashboard now shows an Owner-confirmed **Upload to YouTube as PRIVATE** control, with a confirmation dialog and explicit Private-only warning. Failed resumable sessions can be retried with the same exact file.
- Successful upload keeps the social draft status as draft, sets `media_status=uploaded_private`, stores the video ID/permalink and removes the resumable session. The UI tells the Owner to review in YouTube Studio.

## Validation

- YouTube OAuth tests: 7/7 PASS.
- YouTube upload tests: 8/8 PASS, including Owner/origin checks, scope denial, private metadata, quota cap, duplicate prevention, encrypted resumable URL, resume-after-interruption without a second insert, and concurrent-session locking.
- Final full project test suite: **206/206 PASS**, including resumable retry and concurrent-session-lock tests.
- Final dashboard inline validation: PASS (HTTP 200; both inline scripts checked).
- Final Wrangler 4.163.0 dry-run: PASS, 774.88 KiB / 175.18 KiB gzip. D1 and AI bindings present; EMAIL_AUTO_REPLY_ENABLED=false; WHATSAPP_AUTOMATION_ENABLED=false; cron schedules unchanged.
- No production deployment, real video upload, D1 production write, public video, scheduled video, or auto-publish was performed.

## Google API references checked 2026-11-19

- Videos: insert: https://developers.google.com/youtube/v3/docs/videos/insert
- Resumable upload protocol: https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
- Quota calculator: https://developers.google.com/youtube/v3/determine_quota_cost
- Revision history notes the upload quota cost changed from approximately 1,600 to approximately 100 in December 2025; the current Videos: insert reference now lists the dedicated upload bucket at 100 calls/day and 1 unit per insert. The local five-per-day limit is a safety cap, not a claim about the account's remaining quota.

## Owner / release gates

1. Run the final full test suite, inline dashboard validation and Wrangler dry-run after the last source changes.
2. Obtain explicit Owner approval before deploying this new upload endpoint and UI.
3. After deployment, refresh Social Publishing. Select the YouTube draft, choose the exact video file, and confirm the explicit PRIVATE upload prompt.
4. Verify the video appears in YouTube Studio as Private. Do not switch it to Public or schedule it through this feature.
5. The Google OAuth app was previously noted as External + Testing. For this non-basic scope/offline refresh token, authorization may expire after seven days; if token refresh fails, reconnect YouTube. Do not press Publish app or change OAuth verification settings without a separate review.

## Not implemented

- Public/unlisted upload, scheduling, changing privacy, video update/delete, channel discovery, thumbnails, captions, analytics, automatic publishing, and multi-channel support.
- Upload retry is session-resumable for the same exact file while Google's resumable session remains valid; if Google expires/rejects the session, manual review/reconnection may be required.
