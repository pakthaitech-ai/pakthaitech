# Public PakThai Tech Brand Site — 17 November 2026

## Product decision
One public PakThai Tech front door with three connected capabilities:
1. Technology Store — preserve and link to the existing public storefront.
2. AI Sourcing — private owner-only engine; the central site links to the existing /owner login and does not expose engine data.
3. Social Automation — public overview and plan information; sign-in is reserved for private workspace functions.

## Experience and access
- Public homepage at / and /mission; no login required.
- Store CTA opens https://pakthai-tech-store.pages.dev directly. The store's existing design, catalogue, content and PC Builder are not modified by this change.
- AI Sourcing CTA opens /owner, which retains the existing owner login and authorization gate.
- Social Automation CTA opens /saas. Public visitors can view the platform and plan allowances; customer signup remains closed until beta/release readiness is explicitly enabled. Workspace data and actions require customer login.
- Public product preview reads only safe fields from /api/catalog; it does not invent stock, price, images, warranty, delivery or supplier claims.
- Mission-led visual direction: dark charcoal/forest green, olive and restrained gold accents. It communicates disciplined independent technology operations and does not claim military affiliation.
- Social advertising is clearly distinguished from organic publishing. Paid campaign launch/spend remains unavailable until official ad-account integrations, provider permissions and explicit budget approval are in place.

## Validation
- node --check src/public-brand.js passed.
- node --check src/preview-worker.js passed.
- Wrangler preview dry-run passed: 14.11 KiB upload / 5.49 KiB gzip.
- Preview homepage smoke test: HTTP 200; Store, private sourcing and Social links and mission headline present.
- Preview catalogue endpoint: HTTP 200; 498 catalogue rows returned.
- /owner and /saas on preview redirect to the existing live app routes.
- Full npm test suite was run. SaaS tenant isolation, auth, public catalogue and route authorization tests passed; four assertions in tools/audit/engine-monitor.test.mjs failed because the current owner HTML does not contain legacy feature-center/Voice Assistant/evidence-score strings. These are existing owner-dashboard test expectations, outside the public homepage changes, and remain a follow-up repair item. Do not describe the full suite as passing.

## Preview deployment
- Updated isolated preview URL: https://pakthai-tech-brand-preview.pakthaitech.workers.dev
- Preview Worker: pakthai-tech-brand-preview, version 5b535e18-38b6-4e96-ac99-b5d75bec40ba.
- Preview has no scheduled triggers and exposes only the public read-only catalogue. Private /owner and /saas functions redirect to the existing application.
- Existing Store, AI sourcing engine and production website were not modified by this preview deployment.

## Release status and remaining gates
- This is a review preview, not the production website. No production deployment was made.
- Do not enable public signup, live social publishing, paid ads or billing until provider integrations, encryption secrets, payment onboarding and release checks are complete.
- Production homepage cutover still requires domain/Pages routing review, catalog origin/CORS verification, final full test repair and explicit production release approval.
