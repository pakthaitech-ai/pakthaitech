# PakThai Tech — Social OAuth & Publishing Readiness
Updated: 2026-11-17 (Asia/Karachi)

## Confirmed local/cloud state
- Cloudflare Wrangler is authenticated as pakthaitech@gmail.com.
- Existing Worker secrets include GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
- No META_APP_ID / META_APP_SECRET or TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET secrets are currently present.
- The social publishing engine and Owner-only draft dashboard are local-only; production has not been deployed.
- The current engine creates drafts only. It does not publish.
- Do not add payment methods, paid plans, ad accounts, boosts, or paid placements.

## Platform integration plan

### Meta: Facebook Page + Instagram
- Use one Meta Developer app where possible.
- Facebook Page publishing requires the Page publishing permissions and a Page access token. Request only the publishing/read permissions the implementation uses (typically pages_show_list, pages_read_engagement, pages_manage_posts).
- Instagram publishing requires a professional Instagram account and the appropriate Instagram publishing permission. Instagram Login currently uses instagram_business_basic and instagram_business_content_publishing; Facebook Login route has its own permission set.
- Meta App Review is required for advanced access if the app is to serve users outside its app roles. Reviewers expect a working app, reproducible test flow and screen recordings.
- Needed from Owner later: create/select the PakThai Tech Meta Developer app, provide its App ID/secret through secure Cloudflare secret entry (never chat), and complete the Meta login consent once.
- Existing Meta Business Suite connection is not itself an OAuth grant to this custom Worker.

### Threads
- Integrate through Threads API using the Meta developer app and its Threads product/scopes.
- The Threads account must authorize the app separately; do not assume an Instagram connection grants Threads publishing.
- Needed from Owner later: enable Threads product in the Meta app and approve its one-time account consent.

### TikTok
- Use TikTok Content Posting API with Direct Post configuration.
- Direct publishing requires app approval for video.publish and user authorization. TikTok also audits the client; unaudited clients are restricted to private viewing.
- Photo posts require image URLs from a verified domain or URL prefix. Video posts require a valid video asset.
- Needed from Owner later: create/select TikTok developer app, enable Content Posting API + Direct Post, provide client key/secret via secure secret entry, authorize @pakthai.tech once, and complete audit/review if TikTok requests it.

### YouTube
- Existing Google OAuth client secrets are present in Cloudflare.
- YouTube upload requires OAuth with https://www.googleapis.com/auth/youtube.upload (or broader approved YouTube scope), a registered redirect URI and channel-owner consent.
- YouTube Data API quota applies; do not invoke paid Cloud services or exceed configured quota.
- Needed from Owner later: add the social OAuth callback URL to the existing Google OAuth client's authorized redirect URIs and approve the YouTube upload consent once.

### Google Business Profile
- Business Profile APIs are not public; Google requires a project-level access request and approval before API usage. API access is separate from signing into Business Profile in a browser.
- Posts are created via the Business Profile Local Posts API; product posts are not supported by that API.
- Needed from Owner later: submit/confirm Business Profile API access for the PakThai Tech Google Cloud project, enable required APIs, and grant one-time Google OAuth consent with business.manage scope.

## One-time vs recurring consent
- The target is long-lived refresh-token OAuth where each platform supports it, stored encrypted in Cloudflare D1 with a dedicated encryption key.
- Tokens must be refreshable/rotatable and revocation/expiry must be visible in the dashboard.
- Some providers may revoke refresh tokens, require re-consent, or require app review. No implementation can guarantee consent will never be requested again.
- Never paste app secrets, client secrets, refresh tokens, passwords, backup codes or 2FA codes into ChatGPT messages.

## Release gate
- Do not deploy the social module or change production Cron/D1 until the Owner explicitly approves the draft-only production release.
- Do not enable auto-publishing until OAuth connections, API permissions, account ownership, app reviews, media readiness, duplicate prevention and verified post status/permalink are all tested.
- Organic only. No ads, boosts, paid placement, billing, or spending.


## Superseded status — 2026-11-18
The initial status above is historical and is no longer current. Meta OAuth connections are now saved in production D1 (Facebook Page and Instagram); TikTok app credentials are configured and its Developer app is In review; the social engine is deployed with six draft destinations. See FINALs/PAKTHAI_SOCIAL_MEDIA_ENGINE_HANDOFF_2026-11-18.md for verified current state. Direct Post remains disabled; YouTube, Threads and Google Business Profile are not yet connected; no social post was published in the handoff.
