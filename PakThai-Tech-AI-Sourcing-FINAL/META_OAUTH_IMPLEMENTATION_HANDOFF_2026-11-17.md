# Meta OAuth implementation — PakThai Tech

Updated: 2026-11-17

## What is now in the local project

- Owner-only OAuth start/callback routes for Facebook Pages and Instagram Unified Login.
- One-time OAuth state bound to the initiating Owner session, with ten-minute expiry and replay protection.
- Facebook user-token exchange to a long-lived token, then Page discovery through the official Graph API.
- Instagram Unified Login uses a Facebook Login for Business `config_id`, with no legacy `scope` parameter. It exchanges the code on Graph API and discovers assigned Instagram assets through `me/assigned_instagram_accounts`.
- Tokens are encrypted with AES-256-GCM before they are stored in D1. The encryption key is a separate Cloudflare secret.
- Owner-only status endpoint: `/api/meta-social/status`.
- Social Publishing dashboard links: `/oauth/meta/facebook/start`, `/oauth/meta/instagram/start`.
- No ads scopes, ad account access, boost, campaign, billing or payment actions are requested or enabled.
- Publishing remains disabled. OAuth connection is not treated as proof that content publishing works; a separate media/publishing test is still required.

## Fixed callback URLs

- Facebook: `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/meta/facebook/callback`
- Instagram Unified Login: `https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/meta/instagram/callback`

## Cloudflare configuration

Already saved to the existing Worker Production environment (values are not displayed):
- `META_APP_ID` — existing Meta app ID.
- `META_TOKEN_ENCRYPTION_KEY` — newly generated random 32-byte AES-256-GCM encryption key.

Still required from the Owner:
- `META_APP_SECRET` — add as a Cloudflare Secret; never paste it into ChatGPT.
- `META_LOGIN_CONFIG_ID` — add as a Worker variable after creating the Instagram Unified Login configuration and copying its Configuration ID.

Do not paste the App Secret or encryption key into ChatGPT. Do not overwrite any existing Cloudflare secrets.

## Required existing-app configuration

1. In the existing Meta app, open Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified Login.
2. Under Configure your app, create a new configuration from Meta's Instagram Unified Login template.
3. Select **System-user access token** and select only the PakThai Tech Instagram professional account asset.
4. Ensure the configuration grants the Instagram publishing permissions `instagram_basic` and `instagram_content_publish`. Do not add messaging, ads, or other unnecessary permissions.
5. Register the exact Instagram callback URL above with that configuration and copy its Configuration ID.
6. In the Facebook/Page use case, register the exact Facebook callback URL above in the app's valid OAuth redirect URI list.
7. Keep the existing Meta app in its current state. Do not create another app or another business portfolio.

The current app dashboard showed no compatible Unified Login configuration, so the Configuration ID does not exist yet. The existing `instagram_business_basic` / `instagram_business_content_publish` testing permissions belong to the older Instagram Login permission family; Unified Login uses the `instagram_basic` / `instagram_content_publish` permission family. This mismatch must be handled in the Unified Login configuration rather than mixing both permission families in one OAuth request.

## Local routes

- `GET /oauth/meta/facebook/start`
- `GET /oauth/meta/facebook/callback`
- `GET /oauth/meta/instagram/start`
- `GET /oauth/meta/instagram/callback`
- `GET /api/meta-social/status`

All connection starts and status checks require an Owner session. OAuth callbacks use the saved, single-use state because the Owner cookie is SameSite=Strict and is not sent on the cross-site return from Meta.

## Release state

Local code only. No production deployment, no D1 production migration, no OAuth credentials saved, no account consent completed, and no post published. Do not deploy until the Owner approves the production release.


## Superseded callback note — 2026-11-18
The earlier note above describing SameSite=Strict callback behavior is historical. The Owner-session cookie was changed to SameSite=Lax to support cross-site OAuth callback navigation; current callback state/session checks are documented in FINALs/PAKTHAI_SOCIAL_MEDIA_ENGINE_HANDOFF_2026-11-18.md. Current Facebook and Instagram connection status is recorded in production D1; do not repeat OAuth setup unless a live regression is observed.
