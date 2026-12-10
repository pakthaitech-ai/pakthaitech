# PakThai Social Video Factory — Live Checkpoint — 2026-12-10

## Live facts
- Worker health: HTTP 200.
- Remote D1: 2026-12-10 has 35 social drafts, five per destination.
- Facebook: 2 published, 3 drafts.
- Instagram: 2 published, 3 drafts.
- Threads: 2 published, 3 drafts.
- TikTok: 5 drafts, all need video assets; no connected Production account row was confirmed.
- YouTube: 5 drafts, all need video assets; builder jobs for post IDs 644, 651, 658, 665, 672 remain pending with attempt_count 0.
- YouTube connection row is now `reauthorization_required`; scope string includes youtube.upload, but the saved Google refresh token was rejected with `invalid_grant`. The latest GitHub Action run #8 exited successfully by safely pausing; it did not render or upload any video. Do not treat the GitHub run's green status as a successful upload.
- X: no write API connection configured; draft-only.
- Google Business: no authorized connection/location and Business Profile API project approval remains blocked; no post should be sent.
- Cloudflare R2 is not enabled on this account. Wrangler R2 bucket listing returned API error 10042 ("Please enable R2 through the Cloudflare Dashboard"). No bucket or public video hosting was created.
- Existing social publishing remains active only for authorized Facebook Page, Instagram Professional and Threads image/text formats. It is not a cross-platform video pipeline.

## Source update
- Added `youtubeVideoBuilderStatus()` to distinguish disabled, waiting, reauthorization_required and ready states.
- Owner dashboard now exposes the actual YouTube connection state, reports Google reauthorization required, and marks video rendering unavailable while the connection is invalid.
- Dashboard copy no longer says the workflow is ready merely because its feature flag is on.
- Regression test added for all four builder states.
- Validation: `npm test` 262/262 passed; inline dashboard validator passed (2 scripts); `node --check` passed; `git diff --check` passed; Wrangler deploy dry-run passed (890.24 KiB / 200.53 KiB gzip).

## Remaining real blockers for shared videos
1. Owner must reconnect YouTube from the PakThai dashboard using the Google account that owns the channel and grant youtube.upload. The saved refresh token cannot be repaired by code.
2. R2 must be enabled in the Cloudflare dashboard before a durable public MP4 URL can be provided to providers that fetch video by URL (notably Instagram/Threads video). Do not accept any paid/billing upgrade without Owner confirmation.
3. TikTok Production review/account authorization remains provider-controlled. Until approved, do not attempt Production publishing; Sandbox can only create Inbox drafts when a valid Sandbox account/scope is connected.
4. X write access and Google Business Profile API approval/account/location remain provider-controlled.
5. Implement and validate per-platform video uploaders only after the storage/authorization gates above. Facebook Reels, Instagram Reels, Threads video, TikTok, YouTube Shorts and X video have different API contracts; Google Business should retain its supported local-post format rather than being promised video support.

## Safety
- Do not regenerate today's drafts or publish duplicates.
- Do not change YouTube private uploads to public.
- Do not claim a video is generated, attached, uploaded or published without a real MP4 and provider receipt/permalink.
- Keep paid tools, ads, boosts, WhatsApp automation, supplier outreach and commercial actions OFF.
