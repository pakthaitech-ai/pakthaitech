# PakThai Tech — Owner-First Organic Marketing & Ad-Credit Operating Plan
Updated: 17 November 2026
Status: operating plan; organic drafts exist locally; provider publishing and paid-ad APIs are not yet connected to the custom engine.

## 1. Operating objective
Complete PakThai Tech's own marketing first. Customer SaaS workspaces remain out of scope until the owner workflow is reliable.

## 2. Zero-cash promotion strategy
- Default spend is PKR 0. Do not create, enable, boost or fund paid campaigns while the owner is using the zero-cash phase.
- Use organic posts, Reels, Shorts, product spotlights, comparison/education posts and community participation within each platform's rules.
- Select products automatically from the live PakThai Tech Store catalogue; never invent price, stock, specifications, warranty, delivery or discounts.
- Every post must link to the current store listing and ask customers to confirm current price/availability.
- Reuse one verified product story across channels but rewrite format/caption per platform.
- Track organic reach, engagement, profile visits, store clicks and inquiries; use those signals to choose future products and content.

## 3. Platform roles
- Facebook Page + Instagram Professional: Meta Business Suite for organic cross-posting where supported; custom engine should use official Meta OAuth/Graph API after permissions and app review. One Meta Marketing API handles paid campaigns across both platforms, but it is not needed for organic content drafts.
- TikTok: organic vertical product spotlights and educational videos; direct posting requires TikTok Content Posting API app review and account authorization. Paid TikTok Ads require separate TikTok Marketing API advertiser authorization.
- YouTube: organic Shorts and product guides; YouTube channel upload OAuth is distinct from Google Ads API. YouTube paid campaigns require a Google Ads customer account and Google Ads API access.
- Do not claim a channel is auto-publishing until a real post is verified with its provider post ID and permalink.

## 4. Meta credits and concessions
- There is no dependable, standing free-ad allowance to assume for this account. Meta may occasionally provide ad credits through in-product promotions, email offers or partner promotions; eligibility, minimum spend, expiry, account and country conditions vary.
- Check the existing Pak Thai ad account's Billing & payments / Ad credits section and Meta Business Support for offers addressed to this exact account. Accept only offers visible inside Meta's authenticated interface or verified official Meta communications.
- Never buy codes from resellers, share login codes, or increase spend just to qualify for a credit.
- A credit is not cash and may cover only eligible future ad charges. Do not launch unless the available credit balance, expiry, conditions and account spend cap are verified.
- If no credit is visible, continue organic-only. Do not assume an agency relationship creates free inventory or guaranteed concessions.

## 5. Advertising-agency workflow inside PakThai Tech
1. Product feed: read current available catalogue records and verified images.
2. Content planner: choose products, audience angle, hook, platform format and CTA.
3. Creative studio: generate/prepare image, carousel or vertical video; require human review of product accuracy.
4. Organic scheduler: publish only through official provider connections and verify each post.
5. Ads desk: prepare campaign draft, objective, audience, placements, creative and measurement plan. For zero-cash operation, keep all paid campaigns paused/uncreated.
6. Credit monitor: record verified promotional credit, eligible account, expiry, spend requirements and remaining balance.
7. Reporting: weekly organic performance and store inquiry summary; attribute sales only when the store/CRM provides evidence.

## 6. Current engineering facts and release gates
- `src/social-publishing.js` creates store-grounded drafts for Facebook, Instagram, Threads, Google Business Profile, TikTok and YouTube. It is draft-only; direct provider publishing adapters are not implemented.
- `src/ai-advertising.js` creates campaign drafts for Facebook, Instagram, TikTok and YouTube. It is planning-only; no provider API adapter, budget or spend is enabled.
- Existing Supermetrics authorizations are connector-side permissions. They do not authorize the custom Cloudflare Worker; the custom app needs its own official OAuth grants and secrets.
- Meta Marketing API is the official paid-campaign management interface. Campaigns, ad sets and creatives are separate objects; new ads can be created PAUSED. See https://developers.facebook.com/documentation/ads-commerce/marketing-api and https://developers.facebook.com/docs/graph-api/reference/adgroup/.
- TikTok paid advertising uses TikTok Marketing API and a separately authorized advertiser account. Organic Content Posting API approval does not equal Ads API access.
- YouTube Ads use Google Ads API, not YouTube Data API. Google Ads API access is now managed through Google Cloud project access levels; test access does not imply production account access. See https://developers.google.com/google-ads/api/docs/api-policy/access-levels.
- Never deploy spend controls with a permissive default. Keep spend disabled, budgets unset, and launch approvals required until the owner explicitly chooses a specific campaign and funding limit.

## 7. Customer monetization boundary
- Free customer plan remains useful but limited: 5 connected accounts, 60 platform-posts/month, 30 drafts, one user/workspace and 30-day scheduling.
- Free tier may show a small frequency-capped number of clearly labelled PakThai Tech promotions or sponsor cards. No forced watermark, no payment card to start, no personal-data sale and no interruption of the publishing workflow.
- Starter PKR 999, Growth PKR 2,499 and Agency PKR 6,999 are proposed monthly prices, not active checkout prices. Paid tiers are ad-free.
- Customer-paid media budgets are separate from subscription fees. No platform-paid ads are included in any subscription.
- AI/video generation and storage remain metered/capped to protect unit economics.

## 8. Immediate next implementation steps
1. Finish the owner's organic publishing adapters and media pipeline, starting with Meta (Facebook Page + Instagram Professional), then TikTok, then YouTube.
2. Add OAuth callbacks, encrypted refresh-token storage, revocation/expiry status and provider post verification.
3. Add a zero-spend control that prevents paid campaign creation/activation unless a verified credit or owner-approved budget is present.
4. Add Meta ad-credit status visibility only after the official account permission supports reading it; otherwise show a guided owner check in Ads Manager.
5. Run end-to-end tests on test assets before enabling live publishing. No production cron or paid API changes without release tests.

## 9. Owner clarification — 2026-12-05
- PakThai Tech's own organic catalog promotion remains PKR 0; customer SaaS payment is a separate product boundary.
- The public plan prices above are proposals, not live checkout prices or active paid entitlements. No payment or billing switch was made.
- The owner-authorized automatic publisher is limited to the connected Facebook Page and five catalog products per day, spaced across Pakistan time. It does not spend money.
- Other channels remain queued as drafts until their official publishing adapter, account permission/review and required image/video asset are in place. A connected account alone is not proof its publishing path is ready.
- Product selection rotates through currently available catalog entries in stable ID order. Captions avoid cut-off supplier descriptions and direct buyers to confirm availability and price on the listing.

