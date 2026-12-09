# PakThai Tech — Owner AI Advertising Engine
Updated: 2026-11-17 (Asia/Karachi)

## Scope
Owner-first only. Customer SaaS advertising workspaces are out of scope until PakThai Tech's own system is complete.

## Implemented locally
- `src/ai-advertising.js`: Owner-only advertising dashboard and API.
- `/ai-advertising`: campaign planning workspace, linked from the Organic Social dashboard.
- `/api/ai-advertising/status`, `/campaigns`, `/generate`: provider status, saved campaign drafts and catalogue-based generation.
- Four destinations: Facebook Ads, Instagram Ads (through the Meta Marketing API), TikTok Ads (TikTok Marketing API), and YouTube Ads (Google Ads API).
- Campaign drafts automatically select up to four currently available products from the live D1 catalogue.
- Each draft contains product-grounded copy, destination listing, creative brief and media-readiness state.
- Budget fields remain NULL; no daily or lifetime budget is inferred.
- D1 stores campaign drafts only. Duplicate draft generation updates the existing platform/product draft.
- Owner-only routes are covered by authorization tests.

## Safety gates
- Mode is `planning_only`; `spend_enabled=false`.
- No provider OAuth/API adapter is implemented yet.
- No credentials, refresh tokens, ad account IDs or payment credentials are stored in this module.
- No campaign is created remotely, activated, boosted or charged.
- No live launch until the Owner explicitly approves the campaign, account, objective, daily/lifetime budget, schedule and launch.
- All campaigns must be created remotely in PAUSED state first, verified, and only activated after a separate explicit launch approval.
- Product copy must not invent discounts, stock, warranty, delivery, performance or technical claims.
- Video campaigns remain blocked until a real video asset exists; still images are not represented as video.

## Provider requirements
- Meta (Facebook + Instagram): Meta Marketing API, app with the appropriate ads permissions, authorized PakThai ad account and Page/Instagram assets. Campaign, ad set, creative and ad objects are separate.
- TikTok: TikTok Marketing API app approval, authorized advertiser account, campaign/ad group/ad permissions and compliant creative assets.
- YouTube: Google Ads API (not YouTube Data API), Google Ads customer account, OAuth 2.0 and a Google Ads developer token/access level.

## Release status
Local code only. No production deploy, D1 migration, provider connection, campaign creation or spend has occurred.
