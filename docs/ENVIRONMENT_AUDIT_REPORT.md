# Environment audit and implementation report — 2026-12-03

## Executive summary and production-readiness verdict

Local API, storefront, and standalone admin configuration is now deterministic and checked before development startup. The existing approved database connection is unchanged across API and storefront local files. Local Stripe uses a test key and is disabled by default; mail and background reconciliation are disabled, media writes require a local opt-in, and payment settings are scoped separately from production. No deployment, migration, production dashboard change, live charge, shipment, or intentional production-data cleanup was performed.

**Not production-ready / not fully end-to-end certified.** Shared database orders and inventory have no persisted test/live provenance. Hosting dashboard variables and standalone admin rewrite remain unverified. The ignored production files were deliberately retained until their hosting dependencies can be verified.

## Before and after

| Area | Before | After |
| --- | --- | --- |
| API runtime | `dotenv.config()` from current working directory read `.env`; `.env.local` unused | Absolute-path `.env.local` in nonproduction; hosting injection in production; startup validation |
| Prisma CLI | Read `apps/api/.env` | Unchanged, documented; destructive seed guarded |
| Next storefront | Only `.env.production`; `next dev` had no app-local file | Ignored `.env.local` with local URLs and safe integration flags; Node startup validation; production file retained |
| Vite admin | Only `.env.production` with unused localhost/public variables | Ignored `.env.local`, local indicator, explicit same-origin Vite proxy |
| Tests | Database-backed specs could run against the shared URL | Default Vitest Prisma URL is localhost placeholder; 27 integration tests skip unless explicitly opted in |
| Payment settings | Global `payment_settings` ledger for every environment | Local/preview ledger IDs separated; production ID unchanged |
| Email / media / jobs | Local SMTP could send; local worker could reconcile shared reservations; Cloudinary writes available | Local email disabled/allowlisted; shared outbox bulk processing blocked; media writes opt-in; worker off |

## File tree and ownership

```text
apps/api/.env                    # retained, ignored, Prisma CLI source
apps/api/.env.local              # ignored, API local runtime
apps/api/.env.production         # retained, ignored; deployment dependency unverified
apps/api/.env.example            # tracked local template
apps/api/.env.production.example # tracked hosting template
apps/storefront/.env.local       # ignored, Next local dev/build
apps/storefront/.env.production  # retained, ignored; production-looking legacy values
apps/storefront/.env.example
apps/storefront/.env.production.example
apps/admin/.env.local            # ignored, Vite local marker
apps/admin/.env.production       # retained, ignored; unused legacy VITE values
apps/admin/.env.example
apps/admin/.env.production.example
docs/ENVIRONMENT_MANAGEMENT.md  # architecture, precedence, per-variable inventory
```

New variable names: `APP_ENV`, `NEXT_PUBLIC_APP_ENV`, `VITE_APP_ENV`, `EMAIL_DELIVERY_MODE`, `EMAIL_TEST_RECIPIENTS`, `ENABLE_BACKGROUND_JOBS`, `CLOUDINARY_WRITES_ENABLED`. No existing active variable was renamed. `VITE_API_URL`, `VITE_CLOUDINARY_*`, `REDIS_URL`, `DEEPSEEK_*`, `TABBY_*`, `TAMARA_*`, and `CLOUDINARY_URL` are present in legacy references/files but have no current source consumer. No actual env file was deleted because deployment configuration is not available to prove it obsolete.

The application and variable inventory, required/optional status, exposure, build/runtime stage, source, default, and validation are in [ENVIRONMENT_MANAGEMENT.md](./ENVIRONMENT_MANAGEMENT.md). Local file counts are API 32 names (6 public-prefixed, 26 server/operational), storefront 32 (6 public-prefixed, 26 server/operational), admin 1 public. Production template counts are API 34 (4 public-prefixed), storefront 41 (7 public-prefixed), admin 1 public. “Server/operational” includes nonsecret flags and URLs; it is not a count of secret credentials.

## Security and shared-database findings

The API `.env.local`, API `.env.production`, and storefront `.env.production` originally shared 18 identical core values. API `.env` added Stripe **test** settings. All current local `DATABASE_URL` values still match the original approved API `.env` target. Git ignores the actual env files; the file-name history audit found no tracked `.env`, `.env.local`, or `.env.production` file. This does not prove no credential ever appeared in another tracked file. A scan of 99 built public assets found no match for the 7 populated private values it checked. No secret values were printed or placed in documentation.

The first unguarded full API test invocation started database-backed specs against the shared database. It was stopped when discovered, after the returns spec completed. That spec had cleanup code for created orders/returns but did not clean up synthetic addresses and reused an arbitrary existing customer. The test fixture now creates its own customer and tracks its addresses for cleanup. A read-only check found **9** matching fixture addresses created in the last six hours; those records cannot be attributed uniquely to this run, so none was deleted. The new default test gate prevents recurrence. This is a remaining shared-data review item, not a claim that the earlier run had no effect.

Stripe webhooks verify signatures and livemode against the configured key and use event idempotency, but order records do not persist a reliable test/live flag. Local checkout could still alter real inventory, loyalty, customer history, and reports if manually enabled. Production fulfillment exclusion is not proved. The application currently has no direct courier-booking integration; no real shipment was created. Admin payment settings are environment-scoped, but other admin settings and commerce records remain shared.

## Validation performed

| Check | Result |
| --- | --- |
| `pnpm env:prepare` and `pnpm env:check` | Passed; no values displayed |
| `pnpm --filter @muschio/api test` | Passed: 161 tests; 27 database-backed tests skipped by default |
| `pnpm typecheck` | Passed: 8 Turbo tasks, after fixing Vite `ImportMeta` typing |
| `pnpm build` | Passed: API, admin, storefront; Next compiled and generated static pages |
| Focused post-build API and storefront typechecks | Passed |
| Focused runtime, Stripe, email, Cloudinary tests | Passed; 32 tests, 3 database-backed skipped |
| `pnpm --filter @muschio/api exec prisma validate` | Passed; no migration executed |
| API from repository root | Started with local/test/disabled/disabled diagnostics; `/health/live` and `/health/ready` returned 200; stopped afterward |
| Next local production-mode smoke | English and Arabic homepages, `/admin`, and read-only `/api/v1/products?limit=1` returned 200; stopped afterward |
| Next startup negative check | An inherited short JWT secret was rejected by the instrumentation hook; test process stopped afterward |
| Public bundle scan | Passed: 99 public assets, 7 populated private values, no matches |
| `git diff --check` | Passed (only Windows LF/CRLF notices) |

The first concurrent `pnpm typecheck` attempt failed with a Windows Prisma-client file lock while tests were running. Running checks sequentially passed. Build warnings remain for large admin chunks, Next `<img>` usage, a React hook dependency expression, next-intl webpack-cache parsing, and Prisma's deprecated `package.json#prisma` setting; these were not caused by the environment changes.

Customer/admin sign-in, controlled checkout, card authentication, webhook, refund, return, mail delivery, Apple Pay/Google Pay, and hosted production-deployment smoke tests were **not** completed. They would require an isolated fixture/provenance design, a local webhook signing secret, supported wallet browser/device context, and/or verified hosting configuration. None should be interpreted as passing.

## Required hosting review and remaining decisions

1. Confirm the API and Next hosting environments inject database URLs, JWT secrets, Stripe credentials/webhook secrets, mail provider settings, Cloudinary settings, CORS origins, canonical site URL, and `APP_ENV=production` (or `VERCEL_ENV=production`). `NODE_ENV=production` alone is insufficient.
2. Confirm live Stripe credentials exist **in the hosting dashboard**. The retained ignored `.env.production` files do not include a live Stripe secret; local code cannot prove production card payments are configured.
3. Confirm production admin hosting uses the embedded storefront `/admin`, or add a same-origin `/api/v1` rewrite for the separate Vite deployment. Its old `VITE_API_URL` file value is unused by source.
4. Decide and implement persisted order/payment test provenance plus exclusions in reports, fulfillment, inventory, loyalty, vouchers, and customer history before using shared-database payment E2E.
5. Verify and rotate any credentials if a broader Git-history/security-system audit finds exposure. This task did not alter Git history or provider credentials.
6. Review the 9 recent matching synthetic addresses and identify exact records from the interrupted earlier integration test before any cleanup; do not run broad deletion against shared data.

No production rollout or dashboard mutation occurred. See [ENVIRONMENT_MANAGEMENT.md](./ENVIRONMENT_MANAGEMENT.md) and the repository [RUNBOOK.md](../RUNBOOK.md) for local startup and troubleshooting.
