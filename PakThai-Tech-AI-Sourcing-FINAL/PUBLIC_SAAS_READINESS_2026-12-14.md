# PakThai Social — Client SaaS Readiness
Updated: 2026-12-14 22:29 PKT

## Live state
- `/saas` and `/api/saas/plans` return HTTP 200.
- `public_signup_enabled=false`.
- `billing_live=false`.
- Last live D1 audit: users=0, tenants=0, platform connections=0, posts=0, subscriptions=0, payment events=0.
- Customer OAuth readiness is false and customer publishing is disabled.
- No external client has onboarded or connected social accounts.

## Verdict
This is a deployed beta shell/prototype, not a launch-ready customer SaaS. Do not invite paying clients or market active multi-client publishing yet. PakThai Tech Store is a separate live storefront.

## TikTok approval blocker
TikTok's official Content Sharing Guidelines reject a utility tool limited to accounts managed by the developer/team and require an API client intended for a wide audience. The current PakThai social publisher is Owner-only and used for PakThai-managed accounts. The client SaaS is not yet a functioning public creator product, so resubmitting the same internal-only flow is not a valid fix.

## Required before public client launch or TikTok resubmission
1. Public free signup and secure customer login, only after end-to-end security tests pass.
2. Strict tenant isolation for users, tokens, posts, media, analytics and audit records.
3. Per-customer official OAuth for each supported platform; clear account identity, disconnect and revocation.
4. Creator-owned original-content workflow; upload to TikTok Inbox Draft and explain that the user must finish in TikTok.
5. Publishing permissions and platform-specific limits per tenant; no cross-client publishing.
6. Read-only analytics, quotas, rate limits, abuse controls, recovery, privacy, support and account deletion.
7. A real Sandbox end-to-end demo on the public website domain, plus reviewer access if requested.
8. Keep billing off for the free-only MVP unless separately approved; define usage caps that fit free platform limits.
9. Keep public signup disabled until all security and end-to-end tests pass.

Detailed TikTok checklist: `docs/tiktok-review-submission.md`.
