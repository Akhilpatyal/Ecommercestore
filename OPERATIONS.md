# Mora operations

Run from the ecommerce folder. Keep database archives private. They contain customer records and session data.

- Run `node scripts/backup.mjs` for the local Docker database. It streams a new archive, checks that pg_restore can read it and retains previous copies. Schedule daily with the project folder as working directory if desired. Arrange encrypted offsite storage, retention and restore drills before launch.
- Run one instance of `node scripts/maintenance.mjs --loop` under your process manager, or schedule `node scripts/maintenance.mjs` every minute. Set APP_ORIGIN to the full store URL and use the same private ORDER_MAIL_SECRET of at least 32 characters on the worker and app. A run can contact payment and email providers. Check failed counts and monitor the last successful run. Keep local mail mode for development.
- In Admin, use Import or export inventory. Download batches of 100 INR products. Preview before saving. Keep each SKU and revision paired. A blank revision creates a product. Re-export if concurrent changes are reported.
- Order downloads use historical INR totals. Review non-Latin product names for font coverage. GST invoices require separate tax configuration.
- Customers can opt into synced history in Account. Disabling it clears synced views. Watch updates appear in Account. No marketing email is sent.

## Optional customer emails

Customers can choose five topics at /account#emails after verifying their email address. All five start off. The settings cover bag reminders, price drops, restocks, review invitations and recommendations. Watching a product alone does not grant consent. The confirmation link and one-click POST turn off all optional messages. Receipts, password resets and other account messages stay separate.

### Release and activation

1. Back up the database and apply migration 20261219000100_email_preferences before deploying the new app. Keep MARKETING_EMAILS unset or false for the first deployment and for every preview.
2. Run npm test and npm run build. Run node campaigns.smoke.mjs against an isolated local ecommerce database on loopback with no other subscribers or pending payments. It opens a local server on port 3117, uses MAIL_MODE=local, creates fixtures and removes them on completion. Never use production data for this test.
3. Confirm the production sender, MAIL_MODE=resend, MAIL_FROM, RESENDMAIL and HTTPS APP_ORIGIN. Verify that one authenticated scheduler already calls /api/internal/order-mail as described in VERCEL.md. This deployment does not provision a scheduler. Keep the existing order job running even when campaigns are disabled.
4. Once ready for live delivery, set MARKETING_EMAILS=true in Production and redeploy. Verify delivery with an opted-in test inbox. To pause optional delivery, set the flag to false and redeploy. This keeps preferences and order processing intact.
5. Monitor campaignChecked, campaignSent and campaignFailed on every run. The worker checks up to five eligible subscribers per run. Each profile is checked at most every 15 minutes during normal operation. Delivery attempts retry after one and two hours while still eligible, with three attempts maximum. Inspect exhausted CampaignMail records with attempts >= 3 and sentAt null. Keep logs and database exports private. Unsubscribe URLs are bearer links and must not be logged.

### Timing and eligibility

- A bag reminder requires 4 to 72 hours of inactivity on the newest remaining cart line and enough stock for the whole bag.
- Watched products must be published, purchasable and in INR. Price emails are sent once per product and reduced price. Restock emails are sent once per product watched while unavailable.
- Recommendations start two days after delivery and use another available item in the same category. Review invitations start after three days and skip reviewed products. Both consider the latest five delivered, unrefunded orders within 14 days.
- Only bag lines updated and orders delivered since the most recent preference save qualify. A subscriber can receive at most one optional message per 24 hours. Delivery history is separate per mode. The unsubscribe page needs no login and a plain GET never changes preferences.

## Mora Circle

Verified customers join from My account → Mora Circle. Enrollment is optional. Purchases created before enrollment do not earn points. The program has no cash payout. Member, Gold, Platinum and Black are status labels based on net eligible spend, starting at ₹0, ₹5,000, ₹15,000 and ₹30,000 respectively. All tiers earn the same rate.

- Each paid, delivered order earns one whole point per ₹50 of net payment, rounded down per order. Cash on delivery requires collection confirmation.
- A first-time buyer can enter another member's code when joining. Both members earn 25 points once, on the first paid delivery worth at least ₹500. A refund below that threshold reverses both bonuses and does not reset eligibility.
- Redemption starts **off**. A verified administrator can enable or pause it in Admin → Commerce → Mora Circle. Check the business margins before enabling. The checkout offers the maximum usable points at ₹1 per point, up to 20% of the subtotal. A coupon and points cannot be combined.
- Redemption is recorded with the order. Cancellation or full refund restores all redeemed points. Partial refunds restore a cumulative proportional amount rounded down. Earned points and tier spend are recalculated when refunds succeed. A negative balance blocks redemption until future credits cover it.
- Admin adjustments use the member code. Each adjustment requires a customer-visible reason and a nonzero whole number between −1,000 and 1,000. Corrections should be separate entries with a reason. Check the adjustment history before retrying a request after a connection issue. Adjustments do not change tier spend.

Apply migration 20261219000200_mora_circle before release. Run node circle.smoke.mjs only against an isolated local ecommerce database and preview on port 3102 in local mail mode. It temporarily toggles the local redemption switch, runs fixture purchases, checks balances and restores the switch. Do not roll back to a release without Circle processing while discounted purchases are open. Pausing redemptions keeps refund processing active.

## Mora Concierge

The shop works without a cloud API key. A local text classifier handles shopping intents. The catalog enforces published status, INR prices, availability and budget. Review highlights select sentences from up to 30 recent approved reviews, with separate excerpts for higher and lower ratings when available. They are excerpts and may be incomplete. The chat keeps eight exchanges in session storage in the current tab. Clear removes them. Past answers reflect prices at the time of the conversation.

### Optional cloud interpretation

In the server environment use one of these pairs, then restart locally or redeploy Vercel. Do not use NEXT_PUBLIC variables. Leave CONCIERGE_PROVIDER unset for local-only operation.

- For Groq, set CONCIERGE_PROVIDER=groq and GROQ_API_KEY. The default model is openai/gpt-oss-20b.
- For Gemini, set CONCIERGE_PROVIDER=gemini and GEMINI_API_KEY. The default model is gemini-3.1-flash-lite.
- CONCIERGE_MODEL optionally overrides the selected model. Choose a model supporting JSON output on that provider. Check the project's usage and spending limits before enabling external requests.

The cloud option is unchecked when the panel opens. When selected, only the shopper’s current question is submitted for search interpretation. The prompt may contain information entered by the shopper. Review the provider's data terms before enabling this option. The application sends no account records, previous messages, product reviews or order details with it. Provider failures or quota responses fall back to the local classifier. Model output can suggest an intent, keyword and maximum budget. Product links, prices and stock come from the store.

Run npm test for local model and simulated provider checks. With the four-item Mora sample catalog and a local preview on port 3102, run node concierge.smoke.mjs for browser checks. To test a real provider, choose the cloud checkbox and use a nonpersonal query. A successful interpretation displays the provider name below the answer.
