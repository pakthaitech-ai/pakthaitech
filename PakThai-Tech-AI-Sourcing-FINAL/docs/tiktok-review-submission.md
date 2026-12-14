# TikTok Production Review — PakThai Tech
Updated: 2026-12-14 (Pakistan time)

## Current verified project state
- Developer app: `pakthai tech`; display brand: `PAKTHAI TECH`.
- Products shown in the prior portal audit: Login Kit, Content Posting API, Scopes and Recall.
- Required scopes currently used by the integration: `user.info.basic` and `video.upload`.
- Direct Post / `video.publish` is not enabled or requested.
- Integration behavior: the current PakThai social dashboard is Owner-only. An authorized operator connects the TikTok account and uploads a prepared video as an Inbox Draft; the creator finishes the flow inside TikTok.
- The public `/saas` page exists, but public signup and billing are OFF; the last live check showed zero SaaS users, tenants and customer connections.
- Last portal state previously observed: Production app Draft; previous submission was recalled on 2026-12-09. The attached demo video was noted, but its complete end-to-end content has not been independently verified in this audit.
- Review comments were not accessible through the connected browser session during this audit. Do not claim they were read or corrected.

## Important approval blocker — do not resubmit yet
TikTok's current Content Sharing Guidelines explicitly reject a utility tool limited to uploading content to accounts managed by the developer or its team, and require an API client intended for a wide audience rather than private/internal use. The current Owner-only PakThai uploader fits that rejected-use example. TikTok's App Review Guidelines also state that apps must not be for private/personal use and must not still be in development/testing.

This is an evidence-based policy risk, not a claim that the unseen reviewer comments said these exact words. The existing client SaaS is not yet a public, functioning creator product. Rewriting the app-review explanation or re-submitting the same internal-only flow would not solve this blocker.

Official references:
- App Review Guidelines: https://developers.tiktok.com/docs/en/app-review-guidelines
- Content Sharing Guidelines: https://developers.tiktok.com/docs/en/content-sharing-guidelines
- Content Posting API upload: https://developers.tiktok.com/docs/en/content-posting-api-reference-upload-video
- Register Your App / URL verification: https://developers.tiktok.com/docs/en/getting-started-create-an-app

## What must be completed before Production resubmission
1. Finish a genuinely public client-facing creator product, not just the PakThai staff dashboard. A free-only launch is acceptable as a product model, but it must be real and working.
2. Complete secure customer signup/login, isolated tenant workspaces, per-customer TikTok OAuth, account identity display, disconnect/revocation, and access controls. One client's tokens or media must never be visible to another tenant.
3. Make the creator workflow work end-to-end: customer selects their own original video, sees what will be sent, explicitly chooses Upload to TikTok, receives a clear success/failure result, and is told to open TikTok Inbox to finish editing/publishing.
4. Do not copy arbitrary content from other social networks. The product must help authentic creators upload their own original content.
5. Use a fully developed public website where the integration actually lives. It cannot be only a landing page or login page. Privacy Policy and Terms of Service links must be visible on the website without opening a menu.
6. Re-check Production URL properties in the Developer Portal. For apps created after 2024-09-09, TikTok requires verification of the Web/Desktop URL, Terms URL and Privacy Policy URL. The previously recorded privacy URL-prefix verification must be rechecked; do not assume the Web and Terms URLs are verified.
7. Keep only products/scopes actually used. The current implementation needs Login Kit, Content Posting API, `user.info.basic` and `video.upload`. Remove `video.publish`/Direct Post and any unused product (for example Recall if no implemented feature uses it).
8. Provide a genuine Sandbox end-to-end demo recording, maximum 50 MB per video and up to five videos. Show the actual client website domain matching the configured website URL; sign in; connect TikTok through the consent screen; show the authorized profile; select a creator-owned video; upload it; show success; open TikTok Inbox and show the draft notification and editing handoff. Do not publish during the demo.
9. If requested, provide reviewer demo credentials and access free of charge. Keep the review environment functional during review.
10. Open and read the exact current Review Comments in the Developer Portal. Map each comment to a completed fix and evidence before pressing Submit for review.

## Technical guardrails
- Upload API uses the `video.upload` scope and sends a draft to TikTok Inbox. The user must continue from the Inbox notification in TikTok.
- TikTok documents a limit of six upload-init requests per user access token per minute. Keep uploads serialized and user-initiated; do not retry blindly.
- The current upload implementation uses file transfer (`FILE_UPLOAD`). A `video_url` domain verification is relevant to `PULL_FROM_URL`; do not switch methods just to bypass review.
- Do not enable Direct Post, `video.publish`, public auto-posting or paid ads as part of this approval path.
- Sandbox uploads remain at zero until the real video, account and user experience have been reviewed and the Owner authorizes a test upload.

## Current decision
**Production approval is NOT granted. Do not resubmit the internal-only app.** First finish the public free client SaaS and a real Sandbox creator workflow, then review the portal comments and submit accurate evidence.
