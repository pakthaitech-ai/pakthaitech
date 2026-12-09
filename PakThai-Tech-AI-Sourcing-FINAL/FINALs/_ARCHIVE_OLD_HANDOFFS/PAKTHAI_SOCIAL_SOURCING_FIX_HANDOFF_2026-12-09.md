# PakThai Social + Sourcing Correction Handoff — 2026-12-09

## User request
Correct product-to-image/caption mismatch in the Store social publishing agent; maintain daily five-product rotation through the full catalog (500 products) then wrap; prevent mismatched posts. Also inspect why Sourcing Engine does not turn prospect discovery into customer/supplier/deal flow.

## Live evidence checked (read-only)
- Owner dashboard open at /owner; current catalog sync PARTIAL, cursor 480, last batch saved 10, failed 0.
- AI seller screening FAILED 2026-12-09 11:10 UTC: "Primary and fallback AI models returned no usable assessment".
- AI buyer screening FAILED 2026-12-09 10:20 UTC: same error.
- Real records: buyers 0, active buyer requirements 0, sellers 8, opportunities 0.
- Market prospects: 221 buyer prospects unreviewed; 207 seller prospects unverified. Discovery records are public leads, not confirmed customers or supplier offers.
- Facebook live publisher is auto-publish ON, five Pakistan slots 12:50/14:50/16:50/18:50/20:50. D1 shows three Facebook posts published on 2026-12-09, two drafts remain.
- Product image URL was correctly sourced from linked product row (e.g. T800 Ultra Smart Watch catalog image); the wrong part was universal caption hook "Building or upgrading a PC?" for smartwatch and earbuds. This is caption/product context mismatch, not the image URL selector.
- Daily selection code chooses next five available products by ascending product ID, advances cursor, wraps to lowest eligible IDs when reaching end. Daily duplicate guard is present. Existing tests cover 5 products/day and next batch; live D1 shows ordered IDs across today's slots.

## Local source changes made (not deployed)
1. src/social-publishing.js
   - Added category/product-aware spotlight caption helper (smartwatch, audio accessory, GPU, processor, motherboard, etc.).
   - Captions identify the exact linked catalog product and no longer use the generic PC-build hook for every item.
   - Added one-time migration product-specific-captions-v3 to rebuild only today's still-draft posts from each linked product record. Published posts are not rewritten.
   - Added Facebook publish guard: linked product must still be available; draft media must exactly match the current catalog image (when present); caption must include linked product title. A mismatch blocks publishing.
2. social-publishing.test.mjs
   - Added smartwatch caption/image and GPU relevance tests.
3. tools/audit/ai-prospect-screening.test.mjs and tools/audit/ai-buyer-prospect-screening.test.mjs
   - Added assertions that Gemma thinking is disabled and Qwen fallback reasoning is low. The source already has these local options from prior fix.

## Validation
- Full npm test: 224 tests passed, 0 failed; inline dashboard validator passed (2 scripts).
- Wrangler deploy --dry-run passed, bundle 821.23 KiB / gzip 183.35 KiB.
- git diff --check passed (only LF/CRLF conversion warnings).
- No live deployment, no D1 writes (audit query reported 0 rows written), no posts/messages published.

## Sourcing flow root cause / safe policy
- Buyer AI screening is designed to add a review hint to external_prospects only; it does NOT create a real Buyer or Buyer Requirement automatically. Owner-qualified prospect conversion is a separate step.
- Matching requires actual Buyer Requirements; current count is zero, so opportunities remain zero.
- WhatsApp outbound is paused because Meta sender number is CONNECTED but NOT_VERIFIED; do not request new verification codes or re-register while support case remains open.
- Partner emails are prepared for Owner review; not a confirmed automated customer-delivery path.
- Do not auto-promote scraped leads to verified buyers/sellers or fabricate intent, stock, offers, pricing, or deals.

## Release safety
Working tree contains numerous unrelated modified/untracked Worker and Store files, including payment/QR and auth/source modules. Do not blanket-deploy. Production still has auto-publish ON, so the caption/image guard is local until a safe release is isolated and deployed. Published posts remain public; manually edit the three incorrect captions in Facebook if the Owner wants those existing posts corrected. No existing public post was edited in this session.
