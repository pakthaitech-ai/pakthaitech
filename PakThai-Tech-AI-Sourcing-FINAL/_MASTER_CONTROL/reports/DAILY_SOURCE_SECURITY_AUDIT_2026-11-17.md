# PakThai Daily Source Security Audit — 2026-11-17

## Scope
- GitHub repository: `pakthaitech-ai/pakthaitech`
- Local checkout: `D:\\pakthai` (branch `main`, HEAD `d434a24`)
- Application: `PakThai-Tech-AI-Sourcing-FINAL`
- Store: `PakThai-Store-DEPLOY`
- Self-hosted runner: `DESKTOP-MRO7VUR`

## CI and runner — VERIFIED
- Windows service `actions.runner.pakthaitech-ai-pakthaitech.DESKTOP-MRO7VUR`: `Running`, startup `Automatic`.
- GitHub Actions run #19, ID `44005048568`, completed `success` on runner `DESKTOP-MRO7VUR`.
- The run completed source clone, sparse checkout, locked `npm ci`, project tests, production dependency audit, and complete dependency audit.
- Previous push-triggered run #18, ID `43896273216`, also completed `success` on the same runner.
- Run #19 link: https://github.com/pakthaitech-ai/pakthaitech/actions/runs/44005048568

## Local validation — PASS
- `npm test`: 149 passed, 0 failed.
- Dashboard inline validation: HTTP 200; 2 inline scripts checked.
- Production dependency audit: 0 vulnerabilities.
- Wrangler 4.163.0 `deploy --dry-run`: PASS; 591.35 KiB upload / 131.71 KiB gzip.
- Local full `npm audit` could not complete because the PC lost its TLS connection to registry.npmjs.org. The corresponding complete-audit step in GitHub Actions run #19 succeeded. The previous 2026-11-16 full audit recorded zero vulnerabilities.
- Node emitted non-fatal `MODULE_TYPELESS_PACKAGE_JSON` performance warnings for ES-module files; tests still passed.

## Live read-only checks — PASS
- Worker `/api/health`: HTTP 200, `ok=true`.
- Worker `/api/catalog`: HTTP 200, 497 products.
- Store homepage: HTTP 200; Store `app.js`: HTTP 200.
- Store response headers include CSP, HSTS, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- Unauthenticated `GET /api/sellers`: HTTP 401 (expected).
- Unauthenticated `GET /api/store-analytics`: HTTP 401 (expected).
- `GET /api/support/chat`: HTTP 405 (expected; POST only).

## Repository hygiene
- High-confidence tracked-file scan found no private-key blocks, GitHub token patterns, AWS access-key patterns, Google API-key patterns, or Google OAuth access-token patterns.
- Local `client_secret_*.json` files are excluded by the root `.gitignore`; their contents were not read.
- 1,253 tracked paths; no tracked path segment ending in a dot/space and no tracked path longer than 240 characters.
- Three existing local snapshot directory names end in a dot and cause harmless Git status warnings on Windows. They were preserved and not modified.
- Working tree was clean before this report was written.

## Important deployment gate — OWNER DECISION REQUIRED
- Current local `wrangler.jsonc` sets `EMAIL_AUTO_REPLY_ENABLED=true`. The hourly Worker Cron calls `runGmailAutoReply`; that source path can send actual Gmail replies to qualifying inbound product/pricing/delivery enquiries. It filters automated/bulk/security/opt-out mail, deduplicates processed message IDs, and caps sends at 10 per rolling 24 hours.
- Wrangler deployment history currently shows the latest active Worker version as `768a3f5f-1616-49c8-9399-f934bb5c524b`, dated 2026-10-28. The source/config changes from 2026-11-16 are newer than that deployment, so the newly inspected auto-reply path is not included in the latest deployment shown by Wrangler.
- No Worker or Pages deployment was performed in this audit. Before any future Worker deployment, the Owner must decide whether automatic inbound email replies should remain enabled or be set to false. Do not send a real test email without separate approval.
- `WHATSAPP_AUTOMATION_ENABLED=false` remains in local config. No WhatsApp/email message, production D1 write, order, quote, purchase, billing change, or provider setting was changed.

## CI follow-up opportunities
- The daily schedule audits the repository, but push path filters do not currently include all Store source files, `wrangler.jsonc`, or every root-level test file. A push-only audit can therefore be delayed until the next scheduled run for those paths.
- The current workflow does not contain an artifact-upload step, despite older report wording. Current results are available in GitHub Actions logs.
- These are workflow/documentation improvements, not blockers for the successful scheduled run.

## Result
The Windows self-hosted CI integration is now VERIFIED: the PC runner completed a full GitHub Actions audit successfully. Local tests, inline validation, production dependency audit, Wrangler dry-run, public health/catalog checks, private-route denial checks, and Store security-header checks passed. No production deployment or external communication was performed.
