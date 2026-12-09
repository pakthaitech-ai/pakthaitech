# NEXT SESSION — START HERE
Updated: 2026-12-07 (Asia/Karachi)

Read first: FINALs/PAKTHAI_CURRENT_HANDOFF_2026-12-07.md
This is the single current operational handoff. Older dated handoffs are historical only.

## Confirmed production / local checks
- Store catalog same-origin Pages fix deployed to Pages Production main, deployment feaa9fa9-a1c2-4ff2-9d13-55bb9675cd44.
- Store uses same-origin /catalog, app cache-bust 20261207-catalog-proxy-1, Service Worker shell cache v4; live root, app.js, sw.js and catalog were HTTP 200; catalog returns 500 public-safe products.
- Full local suite 220/220 PASS; inline dashboard validation PASS. This is not proof that production AI screening passed.
- Live Owner dashboard (Dec 7): catalog sync COMPLETE (last batch saved 9); AI seller screening FAILED and buyer screening FAILED with generic “Primary and fallback AI models returned no usable assessment”; Pakistan discovery 10/10, Thailand 5/5, Korea 4/4; phase 2 COMPLETE.
- Live real records: buyers 0, requirements 0, sellers 8, opportunities 0. Prospect leads are unverified (Pakistan 33, Thai 115, Korea 106, market buyer total 221 unreviewed; seller prospects 207). No verified demand/offer currently supports an opportunity.

## Next task — diagnose AI screening safely
1. Inspect src/ai-prospect-screening.js, src/ai-buyer-prospect-screening.js and their focused tests.
2. Add safe bounded diagnostics for response envelope keys/type and provider error code (never log prospect prompt/PII, credentials, tokens, or raw AI payload).
3. Test expected Cloudflare AI response formats and fallback. Model IDs Gemma 4 26B and Qwen 3.8 27B are listed in current Cloudflare docs; do not assume IDs invalid.
4. Review the exact diff, run focused and full tests + inline validation + Wrangler dry-run. Deploy Worker only if isolated, reviewed changes and release gates pass; current working tree has many unrelated changes, so do not blanket deploy.
5. Use an Owner-approved controlled screening check; verify updated live monitor. Never bulk-promote prospects or fabricate buyer/seller records, offers, requirements or opportunities.

## Safety / no-go
- Meta WhatsApp: CONNECTED, quality GREEN, code NOT_VERIFIED; support case pending. Do not request SMS/voice, call /register, disconnect or re-register. Automated WhatsApp remains paused.
- Owner approval always required for quotes, prices, orders and commitments. No automatic messages or social posts during diagnostics.
- Preserve working tree: no git reset/clean, broad deletion, blanket commit or unrelated Worker deploy. Never expose secrets.
- Store browser: Ctrl+F5 if not yet refreshed; confirm “Live catalog connected” and 500 products.
