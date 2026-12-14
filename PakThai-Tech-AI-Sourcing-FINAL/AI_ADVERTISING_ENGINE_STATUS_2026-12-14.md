# PakThai Tech — Advertising and Organic Publishing Status
Updated: 2026-12-14 22:29 PKT

## Standing organic publishing authorization
Owner authorization is active for up to five public organic posts per Pakistan date on each of Facebook, Instagram and Threads only.
- Daily slots: 12:50, 14:50, 16:50, 18:50 and 20:50 PKT.
- Maximum: 15 public organic posts/day total across the three allowlisted platforms.
- Daily draft engine still prepares five items for each of seven destinations (35 drafts/day).
- Retry cooldown: 60 minutes; maximum two attempts per slot.
- Auto-publishing starts with the next daily draft cycle. The Dec 14 publishing slots had already passed when this release was deployed at 22:29 PKT.
- TikTok, YouTube, X and Google Business remain excluded from automatic public publishing. New YouTube videos remain PRIVATE-only.

## Paid advertising
- Four campaign records exist, all drafts: Facebook, Instagram, TikTok and YouTube.
- No provider campaign IDs or daily/lifetime budgets are configured.
- `spend_enabled=false`; `owner_launch_approval_required=true`.
- Paid ads, boosts and paid placements remain OFF. No campaign spend was launched.
- Supermetrics trial expired 2026-12-01; no renewal. Live Reach, Impressions, Clicks, CTR, Conversions and ROAS are unavailable. Do not invent performance metrics.

## Organic D1 activity
Previous exact window 2026-12-08 through 2026-12-14: 27 published records and 218 drafts across seven destinations. These are publishing records, not reach or engagement analytics.
- Facebook: 13 published / 22 drafts.
- Instagram: 4 published / 31 drafts.
- Threads: 5 published / 30 drafts.
- YouTube: 5 published / 30 drafts.
- TikTok: 0 published / 35 drafts.
- X: 0 published / 35 drafts.
- Google Business: 0 published / 35 drafts.

## Safety
- `SOCIAL_AUTOPUBLISH_ENABLED=true`, hard allowlist Facebook/Instagram/Threads only.
- `OUTREACH_AUTOSEND_ENABLED=false`.
- `EMAIL_AUTO_REPLY_ENABLED=false`.
- `WHATSAPP_AUTOMATION_ENABLED=false`.
- The social publishing authorization does not authorize cold email, DMs, WhatsApp, SMS or paid spend.
- Current release commit: `76c178140f0530d72db4c7894280bb31882c793f`.
- Current Worker version: `cb5bb091-58d2-4167-8644-7a1f4a83c468`.
