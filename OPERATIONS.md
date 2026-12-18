# Mora operations

Run from the ecommerce folder. Keep database archives private. They contain customer records and session data.

- Run `node scripts/backup.mjs` for the local Docker database. It streams a new archive, checks that pg_restore can read it and retains previous copies. Schedule daily with the project folder as working directory if desired. Arrange encrypted offsite storage, retention and restore drills before launch.
- Run one instance of `node scripts/maintenance.mjs --loop` under your process manager, or schedule `node scripts/maintenance.mjs` every minute. Set APP_ORIGIN to the full store URL and use the same private ORDER_MAIL_SECRET of at least 32 characters on the worker and app. A run can contact payment and email providers. Check failed counts and monitor the last successful run. Keep local mail mode for development.
- In Admin, use Import or export inventory. Download batches of 100 INR products. Preview before saving. Keep each SKU and revision paired. A blank revision creates a product. Re-export if concurrent changes are reported.
- Order downloads use historical INR totals. Review non-Latin product names for font coverage. GST invoices require separate tax configuration.
- Customers can opt into synced history in Account. Disabling it clears synced views. Watch updates appear in Account. No marketing email is sent.
