# Mora on Vercel

## Prepare a protected preview

1. Import Akhilpatyal/Ecommerce-store as Next.js with the repository root as the project root. Use Node 24.x. The checked-in vercel.json runs npm ci and generates Prisma Client before the Next.js build. It never runs migrations.
2. Keep the first deployment protected and unpromoted. Check deployment protection before connecting the real database. Vercel normally treats main as production. Use a separate Neon branch and preview-scoped settings for test writes.
3. Set the server variables below in Vercel for the intended environment. Choose a stable HTTPS origin for each environment. If the domain becomes available only after initial setup, set APP_ORIGIN and redeploy before testing forms. Use that exact host in your browser.
4. For future releases, back up the target database and run npx prisma migrate deploy once in a trusted release environment with the target DIRECT_URL. Confirm npx prisma migrate status. Local Prisma commands use the local .env by default. The separate .env.neon file is never loaded automatically.
5. Verify the protected build, then promote only after the checks below pass. Do not use local smoke scripts against a cloud database.

## Environment checklist

| Name | Value |
| --- | --- |
| DATABASE_URL | Neon pooled URL for this environment, including TLS parameters. Keep DIRECT_URL on the migration machine. |
| APP_ORIGIN | Exact public HTTPS origin, no path or trailing slash. Used for form checks, links and SEO. |
| CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET | Server-side Cloudinary settings. Use a separate test cloud if needed. |
| MAIL_MODE, RESENDMAIL, MAIL_FROM | Set mode to resend, provide the Resend key and a sender on a verified domain. Use an isolated test sender or leave mail disabled on previews. |
| STAFF_TOTP_KEYS | Private JSON mapping of provisioned staff IDs to enrolled secrets. Follow COMMERCE.md before staff sign-in. |
| CRON_SECRET | Optional random bearer secret of at least 32 characters for the scheduled GET route. |

Never import local .env wholesale. It points at Docker. Keep keys out of NEXT_PUBLIC variables, Git, logs and screenshots. Use the payment and carrier settings in env.example only after provider testing. Keep PAYMENTS_LIVE and SHIPROCKET_CREATE off for previews.

## Background processing

Before accepting orders, choose one scheduler. For Vercel Cron on a plan supporting per-minute runs, set CRON_SECRET in Production and add this top-level property to vercel.json, then redeploy.

```json
"crons": [{ "path": "/api/internal/order-mail", "schedule": "* * * * *" }]
```

The scheduled GET requires the bearer token. Alternatively, use the existing authenticated POST worker with ORDER_MAIL_SECRET from OPERATIONS.md. Monitor failed counts as well as HTTP errors. Leave the scheduler off during preview testing. It can send messages and reconcile live payments.

## Release checks

- Check /api/products, product pages, typo search, image delivery, and the PDF font. A product with no photos uses the generated pack illustration.
- Verify prices and real stock before accepting sales. Catalog import preserves local quantities. Verify admin role and authenticator enrollment separately.
- On an isolated branch, test account verification and reset mail, cart, COD, inventory, one upload and order PDF. Check unauthorized GET and POST requests to /api/internal/order-mail return 403.
- Test payment webhooks and shipping separately before enabling them. Confirm backups, access protection and retries. Rolling back an app deployment does not undo database migrations.

See [Vercel environments](https://vercel.com/docs/deployments/environments) and [scheduled job authentication](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs).

## Repeatable release checks

Run `npm run lint`, `npm audit --omit=dev` and `npm run build` on Node 24. The build runs the unit suite first. Use `npm test` to run it separately. Keep the scoped Effect override until the installed Prisma configuration package depends on a patched version on its own.

With Chrome installed, run `npm run check:release` for the preview on port 3102, or `npm run check:release -- https://mora.theakhilpatyal.in` for production. This reads public pages and checks the catalog, sitemap, canonical link, mobile and desktop layouts, assets and Google sign-in control. It expects at least one published item and Google sign-in enabled. It never submits orders or signs in. Run the database-writing suites from COMMERCE.md only on an isolated local database.

The scheduled worker returns `checked` and `failed` for reconciliation, plus `sent` and `mailFailed` for email attempts. Monitor both failure counts even on HTTP 200. The one-shot maintenance command exits nonzero if either count is positive. A zero count cannot confirm a scheduler is running or that mail is configured. Verify scheduler history, actual test inbox delivery and provider dashboards separately before accepting orders.
