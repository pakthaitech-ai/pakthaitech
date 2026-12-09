# PakThai Social — Full Public SaaS Product, Pricing and Launch Plan
Prepared: 17 November 2026
Status: planning baseline; no production deployment, public signup or billing enabled.

## 1. Product positioning
A simple, generous social publishing workspace for small businesses and creators. Customers connect their own official social accounts, create platform-specific content, schedule posts, and see publishing status from one calendar. PakThai Tech is the operator and has a permanent internal-owner entitlement at PKR 0.

Product boundary: the public SaaS is a separate, tenant-isolated product. It must not expose PakThai Tech's private sourcing engine, buyer/seller records, supplier contacts, customer requests, orders, quotations, or internal business settings.

## 2. Recommended launch plans
These are proposed launch limits, not active entitlements. Keep quotas configurable in server-side plan catalog and run cost/load tests before public launch.

| Plan | Price proposal | Connected social accounts | Platform-posts/month | Users | Workspaces | Scheduling |
|---|---:|---:|---:|---:|---:|---|
| PakThai Owner | PKR 0 forever | Internal use; no commercial cap | Internal fair-use | Owner only | Internal | Full internal features |
| Free | PKR 0 forever | 5 | 60 | 1 | 1 | 30 days ahead |
| Starter | PKR 999/month | 10 | 300 | 2 | 2 | 90 days ahead |
| Growth | PKR 2,499/month | 25 | 1,000 | 5 | 5 | 180 days ahead |
| Agency | PKR 6,999/month | 100 | 5,000 | 10 | 20 client workspaces | 365 days ahead |
| Enterprise | Custom | Negotiated | Negotiated | Negotiated | Negotiated | Custom |

Pricing is a hypothesis in PKR for Pakistan-first launch. Do not publish prices or activate checkout until actual infrastructure, storage, support, transaction fees, taxes, refunds and payment-gateway costs have been modelled. International pricing/currency can be added only after merchant and settlement eligibility are confirmed.

### Fair-use and quota definitions
- One platform-post = one content item sent to one connected social account. Cross-posting one composition to five channels consumes five platform-post units.
- Failed posts caused by our own infrastructure or provider outage do not consume quota; customer-cancelled or provider-rejected posts do not automatically refund quota until retry logic determines whether a publish occurred.
- Free allowance resets monthly; unused quota does not roll over.
- Free users may connect five accounts and publish up to 60 platform-posts/month. This is intentionally more generous than the benchmark free tiers reviewed.
- No forced payment card, no time-limited trial and no forced watermark in Free. Free may display a small, frequency-capped number of clearly labelled PakThai Tech promotions or sponsor cards; paid plans are ad-free. These are in-product sponsorship placements, not platform-paid media ads or boosts.
- Anti-abuse controls: verified email, per-account rate limits, daily burst caps, duplicate detection, media-size limits and fair-use automation limits.
- Initial daily ceiling: Free 5 platform-posts/day; Starter 30/day; Growth 100/day; Agency 250/day. These are proposed abuse safeguards and must be validated against queue processing and provider limits.
- A quota counter is not a guarantee that every post type can be published on every platform. API permissions, account type, media format, app review and provider policy determine actual availability.

## 3. Feature matrix
| Feature | Free | Starter | Growth | Agency |
|---|---|---|---|---|
| Multi-platform calendar | Yes | Yes | Yes | Yes |
| Platform-specific captions | Yes | Yes | Yes | Yes |
| Auto-scheduling | Yes | Yes | Yes | Yes |
| Drafts | 30 | 200 | 1,000 | 5,000 |
| Basic analytics history | 7 days | 30 days | 90 days | 365 days |
| Content recycling | No | Limited | Yes | Yes |
| Bulk CSV upload | No | Yes | Yes | Yes |
| Team roles/approval | No | 2 users basic | 5 users | 10 users + client approvals |
| Client workspaces | No | No | Limited | Up to 20 |
| API / integrations | No | Limited | Yes | Yes |
| White label | No | No | No | Add-on after legal/brand review |
| AI generation | Small starter allowance only if cost-safe; no paid model dependency | Metered credits | Larger metered credits | Negotiated |
| Video creation | Upload/schedule only | Upload/schedule | Upload/schedule | Upload/schedule; generation separately costed |

AI credits must be hard-capped and metered. Do not promise unlimited AI, image generation, video generation, or unlimited media storage on a free tier. Use free/local deterministic templates and customer-supplied media where possible. Any paid AI/video service requires separate approval and transparent credit limits.

## 4. Network coverage roadmap
Offer as many legitimate channels as practical, but display the exact capabilities per network (direct publishing, reminders, drafts, analytics, supported media). Do not market a channel as fully supported until end-to-end publishing has passed tests and provider review.

### Tier 1 — core launch targets
1. Facebook Pages — organic Page publishing; not personal profiles or groups unless a separate supported API use case is verified.
2. Instagram Professional (Business/Creator) — supported content types and media constraints clearly shown.
3. TikTok — photo/video posting according to approved Content Posting API access; Direct Post may require app audit and scope approval.
4. YouTube — video upload/Shorts where supported by YouTube Data API and user consent; upload quota and review constraints.
5. Threads — text/media publishing via Threads API and separate authorization.
6. Google Business Profile — local posts for eligible verified locations, subject to API access and location permissions.

### Tier 2 — expand after core is stable
7. LinkedIn personal and Pages — include as a selectable channel for customers even though PakThai's own organic strategy does not prioritize LinkedIn. Organization posting requires the right Page role and API permissions.
8. Pinterest business — Pins and boards subject to Pinterest API access and account eligibility.
9. Bluesky — text/media posts through its supported API.
10. Mastodon — server-aware connection and posting via instance API; allow users to choose their instance.
11. Telegram Channels — publish only where the customer explicitly authorizes the bot as channel admin; not a substitute for a social network profile.
12. Reddit — later, only for compliant, subreddit-specific posting workflows; no unsolicited mass posting or spam.
13. X — optional later, not a launch dependency. Its API pricing/cost and policy requirements must be assessed before offering it; do not absorb unbounded per-post costs in Free.

Snapchat, WhatsApp Status, personal Facebook profiles, Instagram personal profiles, and other unsupported targets must not be advertised as direct auto-publishing channels unless official APIs and policies permit the exact use case. Provide manual reminder/export only where permitted.

## 5. Provider-specific readiness
- TikTok's official Content Posting API requires a registered app, Content Posting API product, approved `video.publish` scope and the user's authorization. Unaudited clients' Direct Posts are restricted to private visibility until audit. The API now supports photos as well as video. Source: https://developers.tiktok.com/docs/en/content-posting-api-get-started
- YouTube video uploads use the YouTube Data API `videos.insert` and require OAuth scope `youtube.upload`; upload quotas apply. Source: https://developers.google.com/youtube/v3/docs/videos/insert
- Facebook Page publishing uses the Page Feed endpoint; the authorizing user needs the appropriate Page task/role such as CREATE_CONTENT or MANAGE. Source: https://developers.facebook.com/docs/graph-api/reference/page/feed/
- Instagram's Instagram Login API has its own business permissions including `instagram_business_content_publishing`. Source: https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/
- Google Business Profile local posts require the relevant Business Profile API access and `business.manage` authorization. Source: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create
- LinkedIn's Posts API supports organic text, image, video and other content; organization publishing requires the correct organization role and `w_organization_social`. Source: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- Mastodon exposes a write-status API with a user token and `write:statuses`; implementation must account for each user's chosen instance. Source: https://docs.joinmastodon.org/methods/statuses/

Every platform connection must use official OAuth/consent, least privilege, encrypted refresh/access tokens, tenant ownership and revocation handling. Never share one operator token across customers.

## 6. Billing and Pakistan-first payments
- Safepay is the first gateway candidate to integrate in sandbox, subject to merchant onboarding and written confirmation of the exact subscription/currency/settlement requirements. Its public pricing page lists domestic card pricing of 2.9% + PKR 30 per successful charge, says it supports one-time and recurring payments and describes subscriptions/auto-debit. Confirm international card fees, tax, settlement, refunds, chargebacks and recurring eligibility directly before launch.
- Safepay pricing: https://safepay.com.pk/pricing
- Safepay subscription terms: https://safepay.pk/legal/content/services-agreement
- Stripe is not listed among supported business countries on its official global availability page, so do not build the Pakistan launch around a Pakistani Stripe account. Source: https://stripe.com/global
- Payment adapter must be provider-neutral so a future eligible international merchant/gateway can be added without rewriting entitlement logic.
- Never trust a browser return URL to activate paid features. Only a signature-verified, timestamp-checked, replay-safe provider webhook can activate or renew a subscription.
- Store payment event IDs idempotently; handle pending, paid, failed, refunded, disputed, cancelled and expired states.
- Owner internal plan is permanently exempt from checkout and subscription billing. Keep PakThai's own platform operating costs separate from customer payments.
- No payment provider account, live API key, billing, charge or paid add-on is to be activated until Owner has completed merchant onboarding and expressly authorized live mode.

## 7. Tenant security and product architecture
- Tenant-scoped users, memberships, plans, subscriptions, usage ledger, payment events, social connections, posts, media and audit logs.
- Every customer query and background job must include tenant_id derived from the authenticated session. Never accept tenant_id from an untrusted request body as authority.
- Existing PakThai Owner/Staff app stays private and isolated from public customer routes.
- Separate customer authentication/session from Owner/Staff auth.
- Encrypt OAuth tokens at rest using a dedicated Cloudflare secret and authenticated encryption; rotate keys by version; redact secrets in logs and APIs.
- Email verification, password hashing, session rotation, CSRF protections, rate limits, abuse detection, export/deletion and token revocation.
- Add cross-tenant denial tests for every API route, job, webhook and media access path.
- Content and media storage must have tenant-scoped authorization and retention policies.
- Do not run customer code or arbitrary URLs from a post composer. Validate media URLs, MIME types, sizes and fetch destinations against SSRF.
- Publish queue uses idempotency keys, duplicate checks, retries with backoff, per-platform rate limits and post permalink/status verification.
- Fail closed: if account token, permissions, media requirements, subscription status or quota is uncertain, do not publish.

## 8. Free-tier cost controls
- No unlimited AI generation, video rendering, media storage, analytics polling or API calls.
- Image/video bytes and processing are metered separately from post count.
- Use media compression, file-size ceilings, lifecycle deletion, CDN caching and tenant quotas.
- Prefer customer-provided images/video and deterministic template content for Free.
- Do not subsidize X API costs or other paid third-party API calls in Free.
- Build a per-tenant cost dashboard: storage, worker requests, D1 reads/writes, media processing, AI credits, payment fees and provider API operations.
- Set automatic alerts at 50%, 75%, 90% and 100% of budget envelope. At limit, pause optional expensive features rather than silently spending.

## 9. Launch sequence and realistic timeline
Timeline starts only after engineering phase begins in earnest; third-party review/merchant onboarding can add external delays.

| Phase | Work | Estimate | Exit gate |
|---|---|---:|---|
| 0 | Product specification, quota economics, threat model | 3–5 working days | Plan and limits frozen |
| 1 | Multi-tenant auth/schema, migration strategy, tenant-isolation tests | 1–2 weeks | Cross-tenant security suite passes |
| 2 | Customer dashboard, calendar, composer, media storage and quota ledger | 1–2 weeks | Free-tier end-to-end tests pass |
| 3 | Official OAuth adapters and core network publishing | 2–4 weeks | At least 4 core networks end-to-end verified |
| 4 | Safepay sandbox integration, signed webhook and subscription lifecycle | 1–2 weeks plus onboarding | Test charges/refunds/webhooks pass |
| 5 | Security review, load/abuse testing, privacy/terms/refund pages, support process | 1–2 weeks | Release checklist signed |
| 6 | Invite-only beta, monitor costs and publish success | 2 weeks | No critical tenant leak, stable publish rate and positive unit economics |
| 7 | Public launch | After all gates | Owner release approval |

Planning estimate: a controlled private beta could be targeted roughly 6–8 weeks after the engineering start, provided provider reviews and gateway onboarding cooperate. Public launch is more realistically 8–12+ weeks after engineering start, and may take longer if Meta/TikTok/Google/LinkedIn approvals are delayed. These are estimates, not a guaranteed date. Do not announce a launch date until phases 1–5 have passed and platform approvals are confirmed.

## 10. Launch acceptance checklist
- [ ] PakThai Owner account permanently exempt from billing.
- [ ] Public signup, verification, recovery and deletion work.
- [ ] Tenant isolation tests cover all customer APIs, background jobs, files and webhooks.
- [ ] Free tier can connect five accounts and use 60 platform-posts/month without payment card.
- [ ] Usage counter and reset logic tested, including timezone and retries.
- [ ] Free plan cannot trigger paid AI, video or API spend.
- [ ] Each advertised network's supported media types and direct-publish capability are verified.
- [ ] TikTok app audit, Meta app review, Google Business Profile API access and other required platform approvals completed where applicable.
- [ ] OAuth tokens encrypted, refresh/revoke flows tested and never exposed.
- [ ] Billing webhook signature, replay, duplicate and refund tests pass.
- [ ] Safepay merchant eligibility, recurring billing, international methods, fees and settlement confirmed.
- [ ] Terms, privacy, refund/cancellation, acceptable-use and support pages live.
- [ ] Monitoring, backup, incident response and cost alerts active.
- [ ] Private beta completes two weeks without critical security issues.
- [ ] Explicit Owner release approval received before public launch.

## 11. Market benchmark snapshot (reviewed 17 Nov 2026)
- Buffer Free: up to 3 channels, 10 queued scheduled posts per channel, 1 user. https://buffer.com/pricing
- Publer Free: 3 social accounts (excluding X), up to 10 pending scheduled posts per account, 25 drafts, 24-hour post history, 1 user. https://publer.com/help/en/article/what-is-included-in-publer-free-dliovh/
- Metricool Free: 1 brand, up to 20 posts/month, excludes LinkedIn and X, 30 days of analytics. https://metricool.com/pricing/
These plans are benchmarks, not a claim that every competing product is identical. Limits can change; recheck official pricing before public launch.

## 12. Decisions already assumed from Owner direction
- PakThai Tech's own Owner plan remains free.
- Public users can use a meaningful free tier, then pay for higher usage/accounts/features.
- Free plan should be more generous than mainstream competitors, subject to cost controls.
- Include as many legitimate social networks as official APIs allow; do not falsely promise unsupported channels.
- LinkedIn may be offered to customers as a channel even though it is not a priority for PakThai's own marketing.
- X is not a launch priority and remains optional until its API economics are assessed.
- No paid ads, boosts, paid placements, unsolicited mass DMs or unapproved paid services.
- No public launch or live billing until technical, legal, provider and security gates pass.


## Engineering progress update — 17 November 2026
Completed locally (not deployed):
- SaaS control-plane schema and configurable internal/Free/Starter/Growth/Agency entitlements.
- Separate customer signup, email verification, login/logout, signed secure customer session and same-origin mutation checks.
- Customer workspace page, usage dashboard, platform draft composer, tenant-scoped draft listing/deletion.
- Tenant isolation integration checks for cross-tenant read/delete denial.
- AES-256-GCM token encryption helpers, one-time OAuth state and PKCE verifier storage, account-cap enforcement.
- Public plan catalogue is read-only; public signup is blocked unless SAAS_PUBLIC_SIGNUP_ENABLED=true. Current Worker has not enabled this flag.
- In-memory SQL validation, six SaaS tests, 173 full-suite tests and Wrangler dry-run passed.

Still not implemented/approved: production D1 migration, deployment, public registration, OAuth provider-specific connect/callback flows, provider app reviews, actual publish adapters/queue, media storage pipeline, quota charging on successful publish, password recovery, payment gateway sandbox/live billing, legal/support pages, production security/load review and release approval.

Launch estimate remains conditional: private beta approximately 6–8 weeks from sustained engineering start; public launch approximately 8–12+ weeks, subject to provider review, merchant onboarding and completion of security gates. Do not publish a launch date until the gates are passed.
