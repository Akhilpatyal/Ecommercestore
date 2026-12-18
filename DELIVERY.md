# Mora delivery plan â€¢ PRD v1.0 â€¢ 16 December 2026

This audit covers the ecommerce directory. IDs use PRD section numbers. Status describes the repository after the first catalog increment. Missing means no implementation found. Blocked identifies a specific external decision, not an engineering dependency that prevents all work.

## Requirement register

| ID | Priority | Status | Evidence and remaining work |
|---|---|---|---|
|01â€“03 Scope and baseline|P0|Partial|package.json and prisma/schema.prisma confirm the Next.js and Prisma app. Single vendor and INR guide planning pending owner review.|
|04a Home|P0|Partial|app/Store.jsx Hero and app/globals.css provide a responsive static hero. Add managed banners, category links, promotions, bestsellers and new arrivals.|
|04b Listing|P0|Partial|app/Filters.jsx, lib/catalog.mjs and app/api/products/route.js support shareable filters, sorts and paging. Brand data is absent. Facets stop at 100 and pages at 10,000. Improve large catalog navigation and preserve filters when leaving details.|
|04c Search|P0|Complete|lib/catalog.mjs matches name, category and SKU. See lib/catalog.test.mjs.|
|04d Details|P0|Partial|app/products/[id]/page.js and app/Store.jsx show price, SKU, related items, rating and availability. Need media gallery, zoom, variants, specs and PIN estimates.|
|04e Discovery|P1/P2|Missing|No comparison, quick view, video, 360 view, history, recommendations, alerts, assisted search, synonym or semantic index, voice or visual search in app/.|
|05a Identity and privacy|P0|Partial|app/api/cart/route.js supports guests. No User, Session, Address or ownership model in prisma/schema.prisma. Build verified login, reset, profile, history, export and deletion.|
|05b Extra identity|P1|Missing|No OTP, social login, tokenized methods or session dashboard in app/.|
|06a Shopping|P0|Partial|Cart and CartItem support guest persistence, quantity and removal. Need account merge and wishlist.|
|06b Checkout|P0|Partial|app/api/cart/route.js validates prices and stock transactionally, writes Purchase snapshots. Need typed addresses, login choice, shipping, taxes, coupon totals, retry keys and recovery.|
|06c Extras|P1|Missing|No saved/shared lists, suggestions, consent reminders or wrapping in app/Store.jsx.|
|07a Payments|P0|Partial|COD only in app/Store.jsx. No payment state, reconciliation, signed events, retry deduplication or refunds.|
|07b Provider launch|P0|Blocked|Online UPI, cards and net banking need provider selection and sandbox onboarding. No provider adapter.|
|07c Finance extras|P1/P2|Missing|No wallet, gift balance, EMI or deferred payment in prisma/schema.prisma.|
|08a Orders|P0|Partial|Purchase records creation only. Add order history, transition guards, cancellation, shipment tracking, returns, inspection, refunds and replacement.|
|08b Policy|P0|Blocked|Shipping rates, PIN coverage, GST invoices and return eligibility need approved business rules.|
|08c Advanced logistics|P1|Missing|No split shipping, partial flows, reorder or carrier events in app/api/.|
|09a Catalog|P0|Partial|Product has unique SKU, brand text and publication flag. Add normalized hierarchy, media, variants, archive administration, audit and price history.|
|09b Inventory|P0|Partial|app/api/cart/route.js conditionally decrements stock. Missing ledger, adjustments, alerts, expiring holds and release.|
|09c Supply|P1|Missing|No CSV tools, warehouses, suppliers, bundles or schedules in prisma/schema.prisma.|
|10a Coupons|P0|Missing|No fixed or percentage rules, validation or redemption limits in app/api/cart/route.js.|
|10b Loyalty|P1|Missing|No campaign engine, stacking rules, referral, rewards or balance ledgers in prisma/schema.prisma.|
|11a Reviews and help|P0|Partial|Product.rating is displayed. Add verified reviews, reporting, moderation, FAQs, order tickets and refund help.|
|11b Support extras|P1|Missing|No photos, votes, live chat, escalations, CSAT or bot handoff in app/.|
|12 Messaging|P0/P1|Missing|No transactional inbox, email, retries or deduplication. Later add preference-based campaigns, SMS and push.|
|13 Administration|P0/P1|Missing|No admin routes or permission models. All modules, searchable tables, audits, bulk actions, reports and workflows remain.|
|14 Analytics|P0/P1|Missing|Purchase.totalPaise alone cannot establish net revenue. Define eligible sessions and orders, refunds, shipping, tax, timezone and consent before metrics, exports, funnels and cohorts.|
|15 AI|P1/P2|Missing|No recommendation, assistant, summarization, editorial review, image, forecast or risk models in app/.|
|16a SEO|P0|Partial|app/page.tsx and product details render server data. Detail metadata exists. Need category routes, slugs, canonicals, redirects, facet policy, image handling, sitemap, robots, OG and structured data.|
|16b Accessibility|P0|Partial|app/Filters.jsx has native controls and app/globals.css adds focus outlines. Audit checkout labels, keyboard, contrast and screen readers.|
|16c SEO extras|P1|Missing|No feeds, localized metadata or automated audits in app/.|
|17â€“18 Architecture|P0|Partial|lib/prisma.js and lib/catalog.mjs form a starting point. Extract checkout logic from handlers. Add domain models by milestone. Evaluate optional infrastructure through measurement.|
|19a Security|P0|Partial|Cart cookie and JSON validation in app/api/cart/route.js. Need owner checks, session controls, CSRF review, rate limiting, MFA, audit, scanning, transport and privacy controls.|
|19b Operations|P0|Missing|A local dump is not scheduled recovery. Add restore drills, request IDs, alerts, logging, deployment rollback and retention targets.|
|20 Performance|P0|Missing|No field data or load suite. Measure p75 LCP â‰¤2.5s, INP â‰¤200ms and CLS â‰¤0.1. Define availability window, peak concurrency and traffic mix before capacity claims.|
|21 Expansion|P2|Missing|No seller operations, international commerce, AR, recurring orders, apps, live shopping or wholesale in app/.|
|22â€“24 Release|P0|Partial|This plan and catalog tests start delivery. Broader release gates remain open.|
|25 Decisions|P0|Blocked|Confirm launch scope, taxonomy, GST and invoicing, shipping, returns, provider, budget, traffic, recovery targets and AI or marketplace timing.|

## Delivery sequence

Each row depends on the preceding foundation. Keep every section-level P0 item ahead of P1 even where the outline groups them together.

| Stage | Files, migrations and APIs | Acceptance gates |
|---|---|---|
|1A Discovery, started|lib/catalog.mjs, app/products, app/api/products, app/api/cart, app/Filters.jsx. Migration 20261216000200_catalog adds nullable brand, publication flag and index.|Search by SKU and category, combine price and stock, reload links, check pagination, hide archived products and reject purchases.|
|1B Identity and admin boundary|Add lib/identity, app/api/auth, app/account and app/admin. Add users, verification/reset tokens, sessions, roles, addresses, audit and nullable cart ownership. Introduce email adapter.|Expire and revoke tokens, enforce roles on direct requests, deny cross-user reads, verify export and deletion, merge carts once under stock limits.|
|1C Sellable catalog|Add lib/inventory and app/api/admin/products. Backfill one variant per existing SKU, reconcile counts before switching cart references. Add categories, brands, images, movements, holds, prices, wishlist and CMS.|Unique SKU, audited adjustments, archive safety, accessible variant gallery, one winner for final unit, release holds exactly once.|
|1D Checkout and money|Extract lib/checkout, lib/orders and lib/payments. Add coupon usage, order lines, events, payment attempts, webhook receipts and refunds. Preserve Purchase history. Add quote and checkout APIs.|Reprice stale carts, reject invalid discounts, verify totals and snapshots, replay events in reverse order, reject invalid signatures, cap refunds and reconcile failed attempts.|
|2 Launch operations|Add shipping, invoices, returns, moderation, support, notification outbox, dashboards, consent events, SEO routes, CI and observability. Extend admin per role.|Test transition history, PIN coverage, inspection before restock, retry deduplication, net totals, canonical HTML, keyboard and screen reader paths, backup restore and load drills.|
|3 P1|Extend search, promotions, loyalty ledgers, supply, customer tools, carrier automation, messaging and analytics after P0 gates.|Validate import errors, consent, ledger reversals, cohort definitions and campaign eligibility.|
|4 P1 then P2|Add recommendation and assistant adapters after privacy review. Evaluate semantic retrieval, image search, forecasting and risk scoring separately.|Check live stock grounding, cold starts, human review, latency, cost and fallback.|
|5 P2|Only after scope approval, introduce seller ownership, offers, settlement records, localized storefronts and new channels.|Verify seller isolation, dispute trails, currency rounding and settlement reconciliation.|

## Local setup and recovery

Use Node 24 and PostgreSQL 17 as in the local verification environment. Run npm ci in ecommerce. Copy env.example to .env and supply a private local DATABASE_URL. Run npx prisma generate and npx prisma migrate deploy against the intended development database. Use prisma/sample.sql only for optional cocoa and matcha fixtures. Run npm run dev. The migration leaves existing products visible. Set published explicitly to false for drafts. No administrator editor exists yet.

Before schema changes take a private pg_dump -Fc backup. Treat dumps as customer data and keep them outside source control. Restore into an isolated empty database with pg_restore --exit-on-error and check product, cart and order counts before any cutover. For a rollback retain additive columns and indexes. Do not deploy old purchase handlers against archived items. Disable writes until publication checks are in place. A restore drill has not been performed.

Run node --test lib/catalog.test.mjs, npm run lint, npm run build and npx tsc --noEmit. Use a fresh server after builds. Check /products?q=TEA-202#shop and /api/products?category=Grocery&max=40. Never put private keys into example files.

## Phase 1B amendment (16 December 2026)

[UI requirements](UI-PRD.md) apply across every phase. Follow sections 1–2 and 10–13 for design and section 14 for visual acceptance in addition to functional gates. Audit found duplicated home/listing, fixed hero products, filters dominating home, missing account controls, no sales or review evidence and one category. Keep original artwork and use real records. Start with navigation, hierarchy, homepage and reusable controls. Then apply sections 4–9 to cards, results, details, checkout, customer and staff workflows. Defer promotion timers, ratings counts, price claims and popularity labels until backed by live data. Test at 375, 768, 1024, 1440 and 1920 pixels.

### 1B progress report

This update supersedes the initial audit for 04a, 05, 06, 13 and 19. All remain partial. Added app/shop.css and ShopBar, responsive navigation, catalog carousel, local PIN preference, recently viewed items and arrivals from the loaded product set. PIN entry does not check shipping eligibility. No invented reviews, countdowns or sales claims. True merchandising, photography, full listing and checkout redesigns and measured accessibility and performance remain open.

Migration 20261216000300_identity adds User, Session, LoginWindow and nullable Purchase ownership. A local pre-migration dump is ignored by git. Keep these additive tables on rollback. Existing orders remain unassigned. lib/identity.js and app/api/account implement email/password access, seven-day sessions, per-email throttling, profile name, ten saved addresses and wishlist. Customer history shows the latest 50 signed-in orders. Cart continuity is browser-cookie based with no cross-device merge. Logout clears the browser cart cookie. Email verification, reset, export, deletion, MFA, broader throttling and audit logging remain launch blockers.

The read-only app/admin inventory table is limited to 50 matching records. CATALOG can view inventory. ADMIN also sees aggregate order count and placed value, which does not represent settled revenue. No staff account is seeded and registration cannot assign roles. Provision staff only through a trusted database operator. Before deployment set APP_ORIGIN to the public HTTPS origin without trailing slash and verify cookie handling behind the target proxy.

Verification on 16 December 2026: production build including TypeScript passed, ESLint passed, four catalog unit tests passed. Run npm run start -- --hostname 127.0.0.1 --port 3102 and node ui.smoke.mjs on the local development database only. Chrome passed registration, address selection, wishlist, COD checkout, order history, sign-out, login, restricted inventory and role-specific aggregate checks. Temporary QA user and product removed by test cleanup. The first attempt exposed an origin mismatch. The rerun passed after correcting the host comparison. Screenshots under verification cover widths 375, 768, 1024, 1440 and 1920 with no document overflow. Visual review fixed card zeros and search clipping. Full screen-reader testing, performance benchmarks, all-page visual signoff and a backup restore drill remain pending.

### 1B follow-up • recovery and discovery

Migration 20261216000400_access adds verification time and single-use link digests. Verification requires a matching signed-in user and expires after 60 minutes. Staff pages require verification. Password recovery expires after 15 minutes and revokes sessions. A reset proves email ownership. Regular customers can still shop before verification.

For ui.smoke.mjs use the local database, APP_ORIGIN=http://127.0.0.1:3102 and MAIL_MODE=local on the server. Local messages are private plaintext files in .env.mail and contain working links. Keep them out of version control and public directories. The test removes its own messages. For deployment configure HTTPS APP_ORIGIN and SMTP variables from env.example, disable local capture and test delivery separately. Provider delivery, MFA, audit logs, durable mail retries and authenticated cart merge remain open.

ESLint, production build with TypeScript, four unit tests, catalog regression and Chrome smoke tests passed. Chrome verified signup, email verification, role boundaries, saved addresses, checkout, mobile filter chips, password reset, session revocation, replay rejection and new login. Same-tab recovery initially retained the prior success message and passed after clearing state on link change. Results screenshots in verification cover 375, 768, 1024, 1440 and 1920 pixels. Manual review included phone and laptop layouts.

### Resend for account email

Verification and password recovery use Resend SMTP through Nodemailer. Set MAIL_MODE=resend, RESEND_API_KEY, MAIL_FROM on a verified domain and APP_ORIGIN matching the public HTTPS origin. Use private server environment settings and restart the server. Never commit a real key. MAIL_MODE=local captures files on loopback only. MAIL_MODE=smtp keeps custom SMTP available. Run node --test lib/mail.test.mjs to test transport selection without network delivery. Live delivery requires an authorized test recipient and configured Resend credentials.

### Order notification update • 17 December 2026

The 20261217000100_order_mail migration adds an optional receiptEmail and OrderMail queue. A pre-migration local database dump was created. Retain the additive tables on rollback and pause the retry scheduler. No historical orders are emailed. With mail configured, verified account orders use the verified address. Other shoppers may provide an optional email. No configured mail means checkout still works without collecting a receipt email.

Checkout queues a confirmation in the order transaction. Next.js processes up to five due messages after a successful checkout. Modes are isolated so local previews cannot drain into Resend. For independent retries configure ORDER_MAIL_SECRET and have a private scheduler POST to /api/internal/order-mail every minute with a Bearer token matching that secret. No scheduler is deployed here. Five attempts are allowed with increasing delays. Inspect unsent rows with attempts >= 5 for manual review. sentAt means local capture or transport acceptance, not inbox delivery.

For future shipping, payment and refund integrations call queueOrderMail(tx, config, order, event) from the trusted server transaction. Supply a stable event id, kind shipped with optional HTTPS trackingUrl, or kind payment or refund with amountPaise. Validate carrier state, captured funds and cumulative refund limits before calling. No shopper-supplied trigger is exposed. Checkout currently supports COD only. Follow-up templates have unit coverage but are not yet wired to carrier or payment events.

Local verification passed 12 unit tests, lint, production build, Chrome checkout with a single captured confirmation and catalog regression. No live mail was sent. Keep local captures private and remove them after testing. Restart with Resend configuration from env.example when credentials are ready.

### Catalog operations and fulfillment • 17 December 2026

The catalog and fulfillment migrations preserve existing products and orders. Backups were taken locally before each migration. Each SKU remains independently sellable. Combine SKUs by entering a shared variant group and distinct labels. Verified CATALOG and ADMIN staff can manage INR products and thresholds at /admin. Uncheck Published to archive. Changes record the actor, reason, stock and price history. Stock is deducted at COD checkout, with no expiring online payment holds yet. Buy now adds one and opens checkout for the full bag.

Account carts persist across devices. Signing in merges available guest quantities up to stock. The account history displays fulfillment steps. Verified ADMIN staff can process orders at /admin/orders. Advance only after each real event. Enter an HTTPS tracking link at shipment and record cash separately after delivery. Shipment and collection enqueue mail for eligible recipients. The workflow does not contact carriers or process money. Legacy purchases start at PLACED and need reconciliation before staff updates.

Run node inventory.smoke.mjs, node ui.smoke.mjs and node catalog.smoke.mjs on the local test configuration. Remaining launch work includes provider-backed payments and refunds, approved tax and shipping policies, coupon rules, cancellations and returns, reviews, notification operations, full RBAC, privacy tools, MFA, analytics, SEO, accessibility and deployment gates. Advanced PRD features remain on the phased roadmap.

### 17 December • Commerce rollout
See [COMMERCE.md](COMMERCE.md) for the operational guide, local tests and remaining activation gates for sections 06–14, 16 and 19. Production credentials and live deployment are pending. Apply the configuration gates before enabling payment or carrier requests.
