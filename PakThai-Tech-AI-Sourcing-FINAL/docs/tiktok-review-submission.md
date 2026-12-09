# TikTok Developer app - final integration checklist

## Fixed callback URL
https://pakthai-ai-sourcing.pakthaitech.workers.dev/oauth/tiktok/callback

Register this exact HTTPS URL under Login Kit > Web > Redirect URI. Do not use the Privacy Policy URL here.

## Privacy Policy URL
https://pakthai-ai-sourcing.pakthaitech.workers.dev/privacy-policy

The URL prefix is already verified. The Privacy Policy field must contain the complete URL above.

## App Review explanation
PakThai Tech is a web-based PC hardware and sourcing service. Login Kit lets an owner-authorized PakThai Tech operator connect their own TikTok account through the TikTok consent screen. We request user.info.basic to verify the connected profile and show the account identity in the dashboard. Content Posting API uses video.upload to send a prepared product video to the creator TikTok Inbox as a draft. The creator reviews, edits and publishes the video inside TikTok. Direct Post is not enabled, and PakThai Tech does not publish automatically or run ads through this integration. Connecting an account does not publish or upload content. Users can revoke access in TikTok settings.

## Upload behavior
- Draft uploads use the Content Posting API Inbox Video Init endpoint and FILE_UPLOAD transfer.
- The creator must open TikTok Inbox and complete editing and posting in TikTok.
- No direct public posting is implemented or enabled.
- The dashboard accepts MP4, MOV or WebM video files from 5 MB to 64 MB for the initial single-chunk transfer.
- OAuth tokens are encrypted at rest using the existing META_TOKEN_ENCRYPTION_KEY.

## Credentials
Cloudflare Worker secrets required:
- TIKTOK_CLIENT_KEY
- TIKTOK_CLIENT_SECRET

Run tools/setup-tiktok-secrets.ps1 from PowerShell. It prompts for the Client Key and masked Client Secret and sends both directly to Cloudflare. Never paste the Client Secret into chat or commit it to a file.

## Demo recording must show
1. PakThai Tech social publishing dashboard on the verified Worker domain.
2. Click Connect TikTok and complete the TikTok authorization consent screen in the Developer Portal Sandbox.
3. Return to PakThai Tech and show the connected TikTok account.
4. Show a saved TikTok product video draft, select a real test MP4 and upload it as a draft.
5. Show the successful upload response, then open TikTok Inbox and show the uploaded draft ready for creator review.
6. Do not publish the video during the demo. Direct Post is disabled.

The demo must be a genuine screen recording of the working integration. Do not create a mock or slideshow and submit it as an end-to-end integration demo.
