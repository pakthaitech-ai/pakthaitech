# PakThai Tech — Current Handoff (2026-12-05)

## Latest confirmed work
- Owner explicitly requested cross-platform check and deployment of necessary work. Production Worker deployed successfully: `pakthai-ai-sourcing`, version `43658444-38dd-4f46-8aa4-7bdfa47c95fe`, 100% traffic.
- Release included the local social publishing/OAuth adapters and daily five-draft scheduler for seven destinations, plus the already-local tested updates. Scheduled triggers stayed unchanged: `0 2 * * *`, `0 4 * * *`, `0 * * * *`.
- Before release, full `npm.cmd test` passed **215/215**, including social daily-five, Meta, Threads, TikTok Sandbox, YouTube upload and authorization tests; dashboard inline validation passed. Wrangler dry-run passed (810.13 KiB / 180.80 KiB gzip).
- Wrangler config accidentally had the existing public VAPID key omitted during local edits. It was restored alongside `THREADS_APP_ID` before dry-run/deploy. Backup: `backups\pre-social-release-config-20261205\wrangler.jsonc.before`.
- Post-deploy public checks: Worker health 200; catalog 200; Terms 200; Privacy 200. Social Publishing status unauthenticated 401 and TikTok Sandbox status unauthenticated 403 are expected Owner protections, not failures.
- Read-only production D1 queries confirmed zero rows written during audit.

## Live account/connection state (production D1 read-only, 2026-12-05)
- Facebook Page **Pakthai TECH**: connected; `pages_manage_posts` scope. Manual publish only.
- Instagram **@pakthai.tech**: connected; `instagram_content_publish` scope. Drafts need image assets.
- Threads **pakthai.tech**: connected; `threads_content_publish` scope. Text drafts available; publishing still requires Owner-approved exact content.
- YouTube: OAuth connected; `youtube.upload` scope. Keep uploads PRIVATE-only and owner-confirmed; no public/scheduled publishing.
- TikTok **Sandbox** account **Pakthai Tech**: connected; scopes `user.info.basic,video.upload`. Production TikTok account remains unconnected. Inbox-only sandbox upload is available; no video uploaded in this session.
- Google Business Profile: no connection row; Google API project approval/access is still a blocker.
- X: draft destination exists, but X Developer credentials/write API are not configured.
- Auto-publish remains OFF; TikTok Direct Post remains OFF; no public post, public video, ad or paid action occurred.

## Daily content queue
- Production D1 contains **5 drafts per platform per Pakistan date** for the seven configured destinations: Facebook, Instagram, X, Threads, TikTok, YouTube, Google Business Profile — 35 drafts/date when five catalog products are eligible.
- 2026-12-05 read-only grouped count confirmed five `draft` records for each destination. Earlier dates also show five each.
- Media flags: Instagram `needs_image_asset`; TikTok and YouTube `needs_video_asset`. Other drafts are text/image optional according to their media flags.
- Drafts are not publication approval. Review product details and exact caption before any external post.

## TikTok video file / pending Inbox test
- Local candidate found: `C:\Users\WAQAR\Videos\Download.mp4` (1,683,748 bytes). Prior handoff describes this as a watermarked hardware promo, unsuitable for TikTok app-review walkthrough.
- It may be used as an ordinary content sample for the **Sandbox Inbox draft test**, but must not be submitted as the Login Kit/API demo.
- This session did **not** upload the file. Browser connector can read tabs but cannot click the upload control; do not claim upload completed. Next operational step: in the signed-in Owner browser open `/tiktok-sandbox`, choose this file and press **Upload to Sandbox Inbox as draft**. Verify the success response and that the TikTok Inbox shows a draft. Do not press publish in TikTok.
- App-review demo remains a separate real screen-recording task showing Login Kit consent/profile and actual Content Posting API Inbox flow. Production app review is still Draft/Rejected history; not resubmitted.

## Preserve / next
- Keep all uncommitted working-tree and Store files. Never `git reset`, `git clean`, or overwrite unrelated edits.
- Do not reveal secrets, OAuth codes, tokens or browser session credentials.
- No need to re-run Sandbox OAuth: current production D1 confirms Sandbox account connected.
- Continue with a read-only owner dashboard check, upload the approved local sample to Sandbox Inbox draft, add Instagram image/video assets, and investigate Google Business API approval and X API access.

## Follow-up — 2026-12-05 owner organic promotion activated
- Reconciled the owner organic plan with public SaaS pricing docs. PakThai's own organic catalog marketing is PKR 0. Public SaaS price points are proposals only; signup/checkout and paid entitlements remain off. No paid campaign, ad spend or boost was enabled.
- Corrected daily product selection to use a persistent product-ID cursor through available catalog entries, wrapping at the end. On first use it seeds from the newest existing Facebook draft date to avoid immediately restarting at item 1.
- Rebuilt today's saved, unpublished draft captions from current catalog title/category and product URL, removing supplier descriptions that had been cut mid-word. Existing media-uploaded drafts are not overwritten.
- Added automatic organic Facebook Page publishing for five daily products, one post in each Pakistan-time slot: 12:50, 14:50, 16:50, 18:50 and 20:50. Before publishing, the Worker rechecks availability and Facebook Page scope; each draft is claimed once. Ambiguous API timeout is held as `publish_unknown` to prevent duplicate posts. Other platforms remain drafts until adapters, permissions/reviews and assets are ready.
- Deployed Worker version `a12579e5-2906-43ab-b2ed-ede188cc9cc5` at 100%. Cron triggers remain `0 2 * * *`, `0 4 * * *`, and `*/10 * * * *`. No Store Pages deployment.
- Verification: full `npm.cmd test` passed 219/219; targeted social tests passed 5/5 after the cursor seed adjustment; Wrangler dry-run passed at 815.84 KiB / 182.33 KiB gzip. Live Social Publishing status returns the new mode with Auto-publish ON; Facebook Pakthai TECH is connected and `publish_ready=true`; Instagram, Threads and YouTube are connected but their auto-publish adapters/assets are not ready; TikTok Production, X and Google Business remain unconnected.
- Live UI confirms today's five Facebook drafts have the corrected captions. No public post is confirmed in this session. A manual publish confirmation could not be completed because browser control timed out; the read-only drafts API still reports that item as `draft`, so it was not described as published. First scheduled slot after deployment is 18:50 PKT today; later slots continue at 20:50 PKT.
- TikTok Production review, Instagram media/adapter, Threads publisher, YouTube public publishing, X authorization and Google Business API approval remain provider-side gates. TikTok Direct Post, public YouTube publishing and paid advertising remain off.

## Follow-up — 2026-12-05 image publishing repair
- Live diagnosis after Worker `a12579e5-2906-43ab-b2ed-ede188cc9cc5` deployment: all Dec 4–5 social draft rows remained `draft`, error count 0. No provider rejection was recorded. The latest release completed at 2026-12-05 11:58 UTC (16:58 PKT), after the 16:50 Facebook slot; next scheduled Facebook slot was 18:50 PKT. Thus the absence of posts at check time was due to publish scheduling plus incomplete platform publishers, not failed API calls.
- Root cause fixed: Shopify product images are stored as protocol-relative `//cdn.shopify.com/...`; draft generation only accepted `https://`, incorrectly marking Instagram drafts `needs_image_asset` and omitting images. `normalizePublicImageUrl()` now safely converts protocol-relative URLs to HTTPS and rejects non-HTTPS URLs. Added `catalog-media-v2` migration that updates only today's still-draft text/image posts, preserving already-uploaded media and published posts.
- Deployed Worker `cacd7944-90bc-4645-9bdc-9326f4587fe7` at 100%; cron triggers unchanged. Five Dec 5 Facebook and five Instagram drafts now have `media_status=ready` and HTTPS CDN image URLs. All five image URLs returned HTTP 200 (`image/jpeg` or `image/png`). Targeted social tests passed 5/5; Wrangler dry-run passed (817.37 KiB / 182.48 KiB gzip).
- Live Owner dashboard: Facebook, Instagram, YouTube, Threads connected; X, TikTok Production, Google Business Profile not connected. Facebook is the only configured public auto-publisher. Instagram image flags are repaired but no Instagram publishing adapter exists yet. Threads has no publishing route. YouTube remains private-upload only and needs a video asset. TikTok Production is awaiting app review; X credentials and Google Business API approval are also pending.
- No social post was published in this repair. Facebook next scheduled slot remains 18:50 PKT on Dec 5; auto-publish ON. No paid ads/boosts enabled.

## Follow-up — 2026-12-05 live Facebook verification
- At 2026-12-05 13:21 UTC, manually published the already-approved Dec 5 Facebook slot 1 draft through the Owner dashboard. D1 confirms `status='published'`, `error=NULL`, Graph post ID `122138227545475045`, and permalink `https://www.facebook.com/1332312656636628_122138227563475045`.
- Opened the permalink in the logged-in Facebook browser and verified the public post text, image, and `Just now` timestamp. It was published to the connected Page **Pakthai TECH** (Page ID `1332312656636628`), with `pages_manage_posts` granted.
- The previously open Facebook profile **Pak Thai** is a different account/profile ID (`61594455117786`); its timeline still shows Sep 25 posts. This account/page mismatch explains why checking that profile did not show the new post.
- At verification time (18:21 PKT), remaining drafts were still drafts without errors; scheduled slots 18:50 and 20:50 PKT had not yet occurred. Instagram profile `@pakthai.tech` showed 12 existing posts (latest older, Oct 7); no new Instagram post was made. YouTube was still at its home view and no public upload is configured. Threads page was the home feed and no PakThai promotional post was visible. No provider support call was needed: the Facebook API call succeeded; other channels lack a live publisher or require video/provider access.
