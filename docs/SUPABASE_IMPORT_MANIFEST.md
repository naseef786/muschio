# Supabase Migration & Import Manifest (Draft for Review)

**Date:** 2026-12-26  
**Status:** **BLOCKED PENDING SOURCE NEON RECOVERY & EXPLICIT APPROVAL** — no writes have been made to Supabase.

## Verified Environment Findings (No Credentials Printed)

| Target | Host / Ref | Current State |
| --- | --- | --- |
| Live `www.muschio.ae` API | `ep-rough-wildflower-beinoaye-pooler.c-9.us-east-2.aws.neon.tech:5432` (**Neon**) | **Unreachable** — `/api/v1/brands`, `/notes`, `/banners`, `/sections`, `/scent-profiles`, `/discovery-sets/samples` return HTTP 500 `Can't reach database server`. `/api/v1/products?limit=1` returns HTTP 503 `CATALOG_UNAVAILABLE`. |
| Local `.env*` (`apps/api` & `apps/storefront`, both `.env.local` and `.env.production`) | `aws-1-eu-west-1.pooler.supabase.com` (**Supabase PostgreSQL 17.12**, `refHash=51225fb6f03d`) | **Empty** — `0` tables across all application schemas (`APP_TABLES_ALL_SCHEMAS: []`). |
| Live `www.muschio.ae/en/brands` (21 brands, sum `productCount = 34`) | Next.js stale Data Cache (`fetch(..., { next: { revalidate: 60 } })`) | Serves last cached 200 OK JSON from Neon before outage: Armani (11), Atkinsons (3), Azzaro (3), BDK Parfums (11), Burberry (5), Creed (1). **Not a complete DB backup.** |
| Local working-tree backup | `D:\muschio-backups\2026-12-26-pre-audit\` | **Verified** — 678 files copied (SHA-256 hash match verified on `page.tsx`), plus `git-status.txt`, `git-log.txt`, `git-unstaged.patch`, `git-staged.patch`. Excludes `.env*` secrets. |
| Vercel MCP account | `team_iUsZrmdXtez7RYYF3uf1OQ3r` (`360kidsappdevteam`) | Does not match Muschio project org (`team_jSXGFGatc24k1RrGmA9ViuPX`). Cannot inspect deployed SHA, runtime env, or logs via MCP. |

## Required Prisma Migration Sequence (12 Migrations)

All migrations exist under `apps/api/prisma/migrations/` and must be applied **first** on an isolated staging Supabase project, then verified with `prisma migrate status`:

1. `20261003000000_init`
2. `20261112000000_add_loyalty_reservations`
3. `20261113000000_add_payment_intent_reference`
4. `20261114000000_sync_schema_drift`
5. `20261201000000_add_human_support_chat`
6. `20261202000000_add_customer_notifications_and_outbox`
7. `20261205000000_add_guest_order_recovery`
8. `20261210000000_add_product_seo_metadata`
9. `20261210010000_add_brand_seo_metadata`
10. `20261220000000_add_billing_documents`
11. `20261220010000_add_shipment_delivery_agent`
12. `20261226000000_add_scent_profiles` (added after catching missing `ScentProfile` / `ProductScentProfile` tables during fresh Supabase migration verification)

Command (after approving target staging/production database):

```powershell
pnpm --filter @muschio/api exec prisma migrate deploy
pnpm --filter @muschio/api exec prisma migrate status
```

## Source Export & Idempotent Import Procedure

Tool: `apps/api/scripts/catalog-data-transfer.ts`

1. **Restore/connect read-only access to the source Neon DB** (or obtain a Neon `pg_dump`/branch export). Note: `pg_dump`/`psql` are not currently installed on this Windows host.
2. **Export read-only bundle + checksum + media URL manifest** outside the repository:
   ```powershell
   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=export --out=D:\muschio-backups\neon-export
   ```
   Produces `catalog-cms-data.json`, `media-manifest.json`, and `manifest.json` (with `dataSha256` and table counts).
3. **Dry-run import into staging Supabase** (reads & verifies checksum, prints before/after count plan, zero writes):
   ```powershell
   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=import --bundle=D:\muschio-backups\neon-export --target=staging
   ```
4. **Apply import into staging Supabase** (preserving all UUIDs, FK-safe transaction order, idempotent `upsert`, excluding banners & settings unless explicitly approved):
   ```powershell
   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=import --bundle=D:\muschio-backups\neon-export --target=staging --apply
   ```
   Add `--include-banners` and/or `--include-settings` **only after** reviewing the exported records for placeholder offers (`MUSCHIO20`, `850 AED`), unverified shipping claims, or assumed `280 AED` discovery-set pricing.
5. **Production import** requires explicit approval and the safety flag `--target=production --apply --approve-production-import`.

## Entities Included (In FK-Safe Order)

- Taxonomy: `Brand`, `ScentFamily` (two-pass for `parentId`), `ScentProfile`, `Accord`, `Perfumer`, `Collection`, `Occasion`, `Season`, `Tag`, `Note`
- Catalog & Stock: `Product`, `ProductVariant`, `Inventory` (real quantities; never invented)
- Relationships: `ProductNote`, `ProductAccord`, `ProductPerfumer`, `ProductCollection`, `ProductOccasion`, `ProductSeason`, `ProductTag`, `ProductScentProfile`, `ProductRelation`
- CMS (strictly opt-in for banners/settings): `HomepageSection`, `Banner` (`--include-banners`), `BlogCategory`, `BlogPost`, `BusinessEvent` (`--include-settings`: only `store_settings`, `storefront_design_config`, `delivery_settings`, `policy_settings`, `hero_design`, `BANNER_LAYOUT`)

## Rollback & Restore Procedure

1. Take a Supabase PITR snapshot / `pg_dump` before any production migration or import.
2. Source code rollback: restore from `D:\muschio-backups\2026-12-26-pre-audit\source` or apply `git-unstaged.patch` / `git-staged.patch`.
3. Database rollback: restore Supabase to the pre-migration snapshot/dump; verify table counts against `manifest.json`.
4. Do **not** run `apps/api/prisma/seed.ts` or `apps/api/scripts/seed-25-products.js` against Supabase production as a substitute for the real Neon catalog.

## Post-Import Verification Checklist

- Confirm `prisma migrate status` reports all 11 migrations applied with zero drift.
- Confirm source vs. destination row counts match for all exported entities.
- Confirm `/api/v1/products`, `/api/v1/brands`, `/api/v1/notes`, `/api/v1/scent-profiles`, `/api/v1/content/sections`, `/api/v1/content/banners`, `/api/v1/settings`, and `/api/maintenance-status` all return expected HTTP 200 (or 503 when unavailable/empty).
- Verify no placeholder campaigns (`MUSCHIO20`, `Private Client Reserve`), unapproved `280 AED` discovery-set prices/vouchers, or unverified `500 AED` delivery promises appear unless explicitly published in Admin.
- Verify `/en`, `/ar`, `/en/shop`, `/ar/shop`, `/en/brands`, `/ar/brands`, `/en/notes`, `/ar/notes`, `/en/discover/sets`, `/ar/discover/sets`.
