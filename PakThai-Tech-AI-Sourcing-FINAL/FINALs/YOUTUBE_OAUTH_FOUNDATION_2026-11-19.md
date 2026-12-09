# YouTube OAuth Foundation — 2026-11-19

**Project:** `D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL`  
**Status:** LOCAL ONLY — NOT DEPLOYED  
**Scope:** Owner-only YouTube OAuth connection foundation; no video upload/publish implementation in this checkpoint.

## Implemented

- Added `src/youtube-oauth.js` with Owner-only OAuth start and status routes, fixed redirect URI, random 256-bit state stored as SHA-256 hash, 10-minute expiry, one-time atomic state consumption, Google authorization-code exchange, and scope validation.
- Requests only `https://www.googleapis.com/auth/youtube.upload`; does not request Gmail, YouTube read-only, or other additional scopes.
- Uses Google offline access and consent prompt to obtain a refresh token.
- Encrypts the refresh token at rest with the existing AES-GCM token-encryption helper; raw credentials and token values are never returned by status.
- Stores a single YouTube OAuth connection record. No YouTube channel name/ID is claimed because no additional channel-read scope is requested.
- Added `/oauth/youtube/start`, `/oauth/youtube/callback`, and Owner-only `/api/youtube/status` routing to `src/worker.js`.
- Added YouTube connection status to the Owner social dashboard, plus Connect YouTube and connection-status links.
- Added seven mocked integration tests in `youtube-oauth.test.mjs` and included them in `npm test`.

## Security and behavior boundaries

- Callback relies on the short-lived, random, one-time state created by the Owner-only start route because Google returns as a cross-site top-level navigation and the Owner cookie may be SameSite=Strict.
- Callback state is consumed once before token exchange; replay, missing scope, and missing refresh token fail closed.
- The YouTube connection status explicitly reports `publishing_enabled:false`.
- No resumable video upload endpoint exists yet. No video was uploaded, no channel was modified, and no video was published.
- Facebook manual publish and TikTok Inbox-draft behavior were not changed.
- Gmail OAuth routes, scopes, stored Gmail authorization, email provider settings, secrets, cron schedules and D1 production data were not changed.

## Backups

- `backups\pre-youtube-oauth-20261119\package.json.before-youtube-oauth`
- `backups\pre-youtube-oauth-20261119\src_worker.js.before-youtube-oauth`
- `backups\pre-youtube-oauth-20261119\src_social-publishing.js.before-youtube-oauth`
- `backups\pre-youtube-oauth-docs-20261119\FINAL_SOURCE_OF_TRUTH.md.before-youtube-oauth`
- `backups\pre-youtube-oauth-docs-20261119\RELEASE_LOG.md.before-youtube-oauth`
- `backups\pre-youtube-oauth-docs-20261119\NEXT_SESSION_START_HERE.md.before-youtube-oauth`

## Validation

- `node --check src/youtube-oauth.js`: PASS
- `node --check youtube-oauth.test.mjs`: PASS
- `node --check src/worker.js`: PASS
- `node --check src/social-publishing.js`: PASS
- Dedicated YouTube OAuth tests: **7/7 PASS**
- Full `npm test`: **198/198 PASS**, including dashboard inline validation (HTTP 200; two inline scripts checked)
- `npm run dry-run`: PASS — Wrangler 4.163.0; Worker bundle 757.51 KiB / 171.51 KiB gzip; D1 and AI bindings present.
- Dry-run variables remain `EMAIL_AUTO_REPLY_ENABLED=false`, `WHATSAPP_AUTOMATION_ENABLED=false`; existing Cron expressions unchanged.
- `git diff --check` for the touched tracked files is clean (Git emitted line-ending conversion warnings only).

## Google Cloud Console action required before live OAuth

Register this exact Authorized redirect URI on the existing Google OAuth Web application client; do not remove the existing Gmail callback URI:

`https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/youtube/callback`

Also confirm YouTube Data API v3 is enabled for the same Google Cloud project and that the OAuth consent screen permits the Owner/test account to grant `youtube.upload`. Google requires an exact redirect URI match and recommends offline access when refresh tokens are needed.

## Not done / next gates

1. Owner must confirm the exact redirect URI is registered in Google Cloud Console and YouTube Data API v3 is enabled.
2. Obtain explicit Owner approval before deploying this local OAuth foundation.
3. After deployment, Owner signs into the social dashboard and chooses Connect YouTube; complete Google consent.
4. Verify `/api/youtube/status` reports connected and the `youtube.upload` scope granted; no token values should be displayed.
5. Only after OAuth is verified, implement and test YouTube resumable upload, quota/error handling, safe privacy defaults, duplicate-upload prevention, and explicit Owner confirmation. Keep automatic publishing disabled.

## Additional Google OAuth readiness note (verified 2026-11-19)
- Read-only Wrangler secret inventory confirms the names `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `META_TOKEN_ENCRYPTION_KEY` exist in the Production Worker; secret values were not accessed.
- Google documents that an External OAuth app in Testing is limited to up to 100 test users and authorizations for non-basic scopes expire after seven days; an offline refresh token also expires after seven days. Check the current Google Auth Platform Audience/Publishing status before relying on a long-lived YouTube connection. Personal/Internal modes have different rules.
- Adding YouTube API scopes to an already verified Google OAuth project may require scope verification/re-verification; do not switch the app to Production or submit verification without reviewing the impact on existing Gmail OAuth use.
