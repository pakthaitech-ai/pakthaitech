# PakThai Social Publishing — Public SaaS Expansion Plan
Date: 2026-11-17
Status: architecture approved for preparation; not deployed; no billing enabled.

## Product boundary
Extend the social-publishing module into a multi-tenant SaaS product. Keep the existing PakThai Tech sourcing/owner application private. Public customers receive only the separately scoped social-publishing product unless a future product decision explicitly expands access.

## Commercial rule
- PakThai Tech owner tenant: permanent internal-owner entitlement, plan key `owner_internal`, price 0, no subscription checkout, no usage charge from our own account.
- Public customers: configurable `free`, `pro`, and `business` plans. Prices, limits and feature flags live in server-side plan configuration, not client code.
- Paid features activate only after a verified provider webhook confirms a successful payment/subscription state. Never trust a browser success redirect.
- No payment processor or paid service is enabled during development. Select a Pakistan-compatible gateway after checking merchant eligibility, settlement currency, fees, recurring-payment support, refunds, webhook signatures and legal requirements.
- Customer payments are business revenue and must be isolated from PakThai Tech operating spend. No ads, boosts, paid placements or unapproved API/AI spend.

## Tenant and data isolation
- Create explicit tenant, user-membership, plan, subscription, usage-ledger, payment-event, platform-connection and audit-log records.
- Every customer-owned row must be scoped by tenant_id in every SELECT/UPDATE/DELETE; derive tenant identity from the authenticated server session, never request JSON.
- The existing PakThai owner data remains owner-only. Existing catalog, buyers, seller contacts, opportunities, sourcing partners, orders, quotations, customer requests and internal settings must never be exposed to public tenants.
- Customer OAuth tokens are tenant-scoped, encrypted at rest with a dedicated Cloudflare secret, redacted from logs and never returned by API.
- Social connections belong to the tenant that authorized them. One tenant cannot publish through another tenant's connected account.
- Keep owner and customer authentication contexts separate. Do not reinterpret the existing owner/staff cookie as a public customer identity.

## Public account lifecycle
1. Sign-up with email verification and rate limiting.
2. Create tenant and owner membership only after verification.
3. Start on a restricted free plan.
4. Connect social accounts using each platform's official OAuth and consent screens.
5. Apply plan limits server-side before draft generation, scheduling, media storage and publishing.
6. Upgrade/downgrade/cancel through a payment-provider adapter; signed webhooks update entitlement state idempotently.
7. Export/delete account data with a documented retention and token-revocation workflow.

## Plans and metering (initial proposal; values are not final)
| Plan | Intended use | Controls |
|---|---|---|
| PakThai Owner Internal | PakThai Tech's own operations | Internal entitlement; no checkout or billing |
| Free | Public evaluation | Small monthly draft quota, limited connected channels, manual publishing |
| Pro | Small businesses | Higher scheduling/draft quotas, more channels, team access |
| Business | Agencies / multi-brand users | Multiple workspaces, higher quotas, role controls and audit history |

Exact prices and numerical quotas are deliberately not hard-coded until cost modelling is completed. Meter only measurable resources (active channels, scheduled posts, media storage, video processing and API operations). Fail closed at limits and show clear usage.

## Security and compliance gates
- Email verification, secure password hashing, CSRF protection, session rotation, rate limits, abuse controls and account recovery.
- Tenant-isolation tests for every public route and background job.
- Signed, timestamp-checked, replay-safe payment webhooks.
- OAuth state/PKCE where supported; least-privilege scopes; revocation and refresh handling.
- Terms, privacy notice, refund/cancellation policy, data deletion and support contact before public launch.
- App review/platform policy approval remains mandatory where a provider requires it. No login imitation, scraping or consent bypass.
- No auto-publishing until each platform integration is approved, connected and verified. Existing drafts stay draft-only.

## Build sequence
A. Finish the current owner-only draft engine without disturbing existing PakThai features.
B. Introduce tenant/auth/plan schema and tests in an isolated migration; no production D1 mutation.
C. Build public account onboarding and a customer-only social workspace.
D. Add tenant-safe OAuth connections and token encryption.
E. Add provider-neutral billing interfaces and sandbox webhook tests; choose a gateway only after eligibility research.
F. Add quotas, usage ledger, subscription lifecycle and admin controls.
G. Run security, tenant-isolation, billing replay, quota, OAuth and platform publishing tests.
H. Launch a private beta only after explicit release approval; public launch after terms, gateway and platform approvals.

## Current confirmed boundary
The repository currently has an Owner/Staff authentication model and a single shared D1 data model. The social-publishing routes are Owner-only and draft-only. Therefore public multi-tenant access is a separate product phase, not a safe toggle. No production deployment, schema mutation, payment activation, customer registration or public publishing is authorized by this planning document.
