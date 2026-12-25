# Muschio environment management

## Outcome and scope

The three runtimes have separate ignored local configuration. The repository targets Supabase PostgreSQL; ignored local files and hosting variables must be updated separately. No database migration or data cleanup was performed. The Next storefront also hosts a large `/api/v1` route that imports `@muschio/api`, so it legitimately needs server-only database, authentication, payment, and mail variables. The standalone Vite admin uses same-origin `/api/v1` and the local Vite proxy points to the storefront on port 3000. The Express API on port 4000 is a second API entry point, not the target of the local admin proxy.

Before: the API runtime read `apps/api/.env` by working directory, its `.env.local` was ignored by the loader, both frontends lacked `.env.local`, the admin production file contained a localhost API URL that the code did not use, and `next build` could load private values from `apps/storefront/.env.production`. The API `.env.local`, API `.env.production`, and storefront `.env.production` held the same 18 core values; API `.env` added Stripe test settings. The env files are Git-ignored. The local storefront therefore had no deterministic configuration while its production-mode build had production-looking configuration.

After: `pnpm env:prepare` writes ignored `.env.local` files without displaying values. `pnpm env:check` validates local modes and destinations; each app's dev command runs its check. The API's loader uses an absolute path to `.env.local`, so its runtime no longer depends on the shell directory. The API `.env` remains for Prisma CLI compatibility. Express validates at startup; Next validates its Node runtime through instrumentation. Production API startup uses injected variables; Vercel sets `VERCEL_ENV=production`, or another host must set `APP_ENV=production`. `NODE_ENV=production` alone never authorizes live integrations. Next and Vite load their own `.env.local` in local development/builds; externally injected values take precedence. Production files were retained because deployment dashboard configuration has not been inspected; they are ignored by Git and must not be copied into browser code.

## File and command matrix

| Runtime | Development source | Local API destination | Production source | Payment / email / jobs | Validation |
| --- | --- | --- | --- | --- | --- |
| API (Express) | `apps/api/.env.local` | Self, port 4000 | Hosting environment (`APP_ENV=production` or Vercel production) | Test Stripe only; mail disabled or allowlisted; jobs off locally | `env:check api`, startup validation |
| Storefront (Next) | `apps/storefront/.env.local` | Same-origin `/api/v1` on port 3000 | Hosting build/runtime variables; ignored `.env.production` only if deliberately present | Embedded API inherits test Stripe and mail policy; no periodic job | `env:check storefront`, payment/mail guards |
| Admin (Vite) | `apps/admin/.env.local` | Vite proxy to storefront port 3000 | Hosting build variable `VITE_APP_ENV=production` | No private credentials; same-origin API | `env:check admin`, local banner |

`pnpm env:prepare` preserves existing secret values and copies the already-configured Stripe **test** key from API `.env` to local API/storefront files. It sets `PAYMENTS_ENABLED=false`, `EMAIL_DELIVERY_MODE=disabled`, and `ENABLE_BACKGROUND_JOBS=false`. It refuses to proceed if the existing Stripe key is not a test key. Re-running it resets those local safety flags, so enable controlled allowlisted testing manually afterward. It does not modify the shared database or any production file.

Normal commands:

```powershell
pnpm env:prepare
pnpm env:check
pnpm dev
pnpm --filter @muschio/api dev
pnpm --filter @muschio/admin dev
pnpm --filter @muschio/storefront dev
```

For a local production-mode smoke build, keep `.env.local` in place. Next gives `.env.local` precedence over `.env.production`; production framework mode does not make `APP_ENV=production`. Never set `APP_ENV=production` on a laptop. In production, configure private values in the hosting dashboard at runtime and `NEXT_PUBLIC_` values at build time. Do not upload the ignored local files. Vite's `VITE_` values are embedded at build time.

The standalone Vite admin build has no deployed `/api/v1` rewrite in this repository. Use the admin embedded at the storefront `/admin`, or configure a same-origin hosting rewrite before deploying Vite separately. The old `VITE_API_URL` and `VITE_CLOUDINARY_*` definitions are unused by admin source and must not be treated as API routing or storage configuration.

## Variable inventory

The table covers variables consumed by source or Prisma schema. `L` means local ignored file, `H` hosting injection. `R` is runtime/server; `B` build-time public. Optional entries show their behavior when absent. Secrets are never shown here.

| Variable(s) | Owner / purpose | Private? | Required and validation / default | Source / phase |
| --- | --- | --- | --- | --- |
| `APP_ENV`, `VERCEL_ENV`, `NODE_ENV` | API/server deployment identity | no | `APP_ENV` local/preview/production; Vercel production identifies deployment; Node uses standard values | L/H, R |
| `DATABASE_URL` | API + Next embedded API, Supabase transaction pooler | yes | required at runtime; production host must be Supabase; use port 6543 with `pgbouncer=true` and `sslmode=require` | L/H, R |
| `DIRECT_URL` | Prisma CLI, Supabase session pooler or direct connection | yes | required for schema/migration commands; use port 5432 and never run destructive commands on a shared DB | API `.env`/H, CLI |
| `PORT` | Express listen port; Next SSR fallback | no | optional, 1–65535; defaults 4000 for Express, 3000 for Next fallback | L/H, R |
| `API_URL` | Next server-side API destination | no | optional; local same-origin explicit, otherwise Next resolver fallback | L/H, R |
| `NEXT_PUBLIC_API_URL` | Next browser/server API base | no | local `/api/v1`; browser same-origin by default | L/H, B/R |
| `NEXT_PUBLIC_SITE_URL` | SEO, sitemap, SSR URL, API health | no | local origin validated by env:check; production canonical origin | L/H, B/R |
| `NEXT_PUBLIC_STORE_URL`, `NEXT_PUBLIC_STOREFRONT_URL`, `STOREFRONT_URL` | storefront link generation and WhatsApp | no | optional; code has legacy production-domain fallback | L/H, B/R |
| `CORS_ORIGIN` | Express browser origins | no | optional legacy allowlist; if set must be origin list, no localhost in production | L/H, R |
| `JWT_SECRET`, `ADMIN_JWT_SECRET` | API + Next token signing | yes | required at API startup, minimum 32 chars | L/H, R |
| `CRON_SECRET` | protected internal job endpoint | yes | optional unless cron used; endpoint requires 32+ chars | H, R |
| `PAYMENTS_ENABLED`, `PAYMENT_PROVIDER` | API + Next payment capability | no | boolean true/false; provider currently stripe; default off | L/H, R |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe calls and signed webhooks | yes | required together if Stripe enabled; live key forbidden outside production deployment | L/H, R |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | API payment health diagnostic only | no | optional; no browser Stripe SDK consumer currently | H, B/R |
| `EMAIL_DELIVERY_MODE`, `EMAIL_TEST_RECIPIENTS` | local mail policy | recipients private | disabled by default outside production; allowlist requires exact recipients; production sends normally | L/H, R |
| `SENDGRID_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | API + Next mail transports | yes except host/port/secure | optional provider; SMTP needs host/user/pass; default port 587; secure parsed explicitly | L/H, R |
| `EMAIL_FROM`, `SMTP_FROM`, `EMAIL_REPLY_TO`, `SUPPORT_EMAIL`, `ADMIN_NOTIFICATION_EMAIL` | mail sender, reply-to, admin alerts | address private operational data | optional with legacy fallback addresses | L/H, R |
| `SENDGRID_WEBHOOK_PUBLIC_KEY`, `EMAIL_WEBHOOK_SECRET` | signed mail delivery webhook | public key no, HMAC secret yes | optional; required for corresponding verification mode | H, R |
| `ENABLE_BACKGROUND_JOBS` | Express inventory reconciliation interval | no | true/false; off by default and forbidden outside production | L/H, R |
| `CLOUDINARY_WRITES_ENABLED` | Local media-write opt-in | no | true/false; off by default outside production | L/H, R |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | API + Next media operations | API key/secret private | optional until media operations; all needed for signed operations | L/H, R |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | browser CDN URL construction | no | optional; code has legacy cloud fallback | L/H, B |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_PHONE` | Next WhatsApp API | yes | optional; integration unavailable without credentials | H, R |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` | Next WhatsApp fallback | yes | optional; no send without configured credentials | H, R |
| `VITE_APP_ENV` | standalone admin local marker | no | local/production marker; local set by prepare script | L/H, B |
| `VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `NEXT_PHASE` | framework hosting/build signals | no | host-provided, not manually configured | H, R/B |
| `VITEST`, `RUN_DATABASE_INTEGRATION_TESTS` | test isolation | no | integration tests off unless explicit opt-in; never opt in on shared DB | test process, R |

Legacy root `.env.example` also names `REDIS_URL`, `DEEPSEEK_*`, `TABBY_*`, `TAMARA_*`, `CLOUDINARY_URL`, `VITE_API_URL`, and `VITE_CLOUDINARY_*`. Current application source does not consume them. Do not populate them merely because they appear in that aggregate template. Delivery settings are admin-managed, not environment variables.

## Shared database, tests, and external services

The Prisma client and schema remain in place, and the repository now targets Supabase PostgreSQL. Ordinary Vitest runs route any accidental Prisma use to a localhost placeholder and database-backed specs skip unless `RUN_DATABASE_INTEGRATION_TESTS=true`. The destructive main seed rejects shared/remote database hosts and requires a separate explicit flag. Do not run `prisma db push`, `migrate dev`, `migrate deploy`, reset, or either seed against a shared database without a separately reviewed change plan. Do not change global admin payment/delivery settings during local tests.

Stripe test keys prevent live charges, but they do **not** isolate database orders, inventory, reports, or fulfillment. Admin payment settings use a separate local/preview BusinessEvent aggregate; production continues to read `payment_settings`, so a local admin toggle cannot change production payment availability. Other settings remain shared. There is no persisted test/live provenance on orders and no guaranteed exclusion of test transactions from reports. Accordingly, payment lifecycle E2E, refunds, inventory, returns, and production fulfillment were not exercised against the shared database. A schema and workflow design is needed before claiming full end-to-end isolation. Webhooks already verify signatures and event livemode against the configured key, but shared-db provenance remains a blocker.

Local email defaults to simulation even if SMTP credentials exist. To test real email to the approved address, set `EMAIL_DELIVERY_MODE=allowlist` and `EMAIL_TEST_RECIPIENTS` to that address in the ignored local file. Other recipients remain simulated. Bulk outbox processing and retries are blocked outside production to avoid consuming production jobs from the shared queue. Cloudinary uploads, deletes, and signed-upload generation are blocked locally unless `CLOUDINARY_WRITES_ENABLED=true` is explicitly set. Direct local events can still create records in the shared database during manually initiated checkout, so use controlled fixtures only. WhatsApp/third-party messaging needs a separate recipient gate before testing with live credentials.

## Git, hosting, and troubleshooting

Actual `.env*` files are ignored; `.env.example` and `.env.production.example` are tracked. No actual secret values belong in Git, frontend `NEXT_PUBLIC_`/`VITE_` variables, CI logs, issue text, or support screenshots. The retained local `.env.production` files are not committed. If an old secret was ever committed, rotate it in the provider and hosting dashboard; deleting a file does not remove Git history. This audit did not rewrite history or rotate credentials.

Production dashboard review is still needed: verify `APP_ENV`/`VERCEL_ENV`, database and direct URLs, JWT secrets, Stripe live key and webhook secret, SMTP/SendGrid, Cloudinary, CORS origins, canonical URL, cron secret, and build-time public values. `PAYMENTS_ENABLED` is an infrastructure gate; admin-managed payment methods cannot override it. Standalone admin hosting needs a same-origin API rewrite. No external dashboard was changed.

If `pnpm env:check` fails, inspect variable **names and formats** in the relevant ignored file. If local Next resolves a production API, inspect `API_URL` and `NEXT_PUBLIC_API_URL` and restart after changing a build-time public variable. If Prisma CLI reads the wrong URL, remember it reads `apps/api/.env`, not the API runtime `.env.local`. For a new variable, add the server-side consumer, validation, both app templates, this inventory, and a focused test; use a public prefix only when browser code needs the value. Rotate credentials at the provider, update hosting, then update ignored local files without committing them.

Production readiness: **not yet certified**. The code-level local isolation is improved, but hosting variables, browser bundles, standalone admin rewrite, shared-database order provenance, and destructive E2E workflows need separate verification before launch.
