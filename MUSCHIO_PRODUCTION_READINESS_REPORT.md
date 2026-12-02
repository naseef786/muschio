# MUSCHIO — Production Readiness Report

**Final Verdict:** **READY FOR STRIPE CONFIGURATION AND FINAL VERIFICATION** *(Conditional Production Sign-Off — online card/wallet payments intentionally disabled `PAYMENTS_ENABLED=false` until Stripe live/test keys & webhook secret are supplied; physical iOS/Android & Playwright WebKit checks not executed on this Windows host).*

---

## Section A — Executive Architecture & Readiness Summary

- **Storefront:** Next.js 15.5.29 App Router (`apps/storefront`), bilingual EN/AR with full RTL (`dir="rtl"`), SSR live design system (`StorefrontDesignProvider`), and in-process `/api/v1/[...route]` REST handlers sharing business logic with `@muschio/api`.
- **API & Persistence:** Express REST API (`apps/api`) backed by Prisma 6.19.3 and PostgreSQL (Neon), synchronized cleanly across all 6 Prisma migrations (`prisma migrate status`: up to date).
- **Admin Dashboard:** React 18 / Vite 6 (`apps/admin`) with centralized **Storefront Design Studio** in `Settings` (Draft vs Published isolation, Live Responsive Preview, History/Rollback, `SUPER_ADMIN` RBAC) plus **CollectionModal** per-collection overrides & reset.
- **Media & Delivery:** Cloudinary uploads with collision/concurrency dedup and secure server signing; Delivery defaults fail-closed unless `DELIVERY_ENABLED=true` and `DELIVERY_RULES_JSON` are configured.

## Section B — Feature & Requirement Verification Status

| Area | Status | Evidence Reference |
| :--- | :--- | :--- |
| PDP Cleanup & 3 Exact Accordions | **PASS** | `pw_master_ui_e2e.mjs` (`task-4478`): `hasMaison: false`, `hasRituals: false`, `hasWhiteGlove: false`, 3 accordions (`DESCRIPTION`, `OLFACTORY NOTES & ARCHITECTURE`, `COMPLIMENTARY DELIVERY & RETURNS`). |
| Mobile Swipe Product Gallery (LTR & RTL) | **PASS** | `pw_supplemental_verify.mjs` (`task-4583`): 3-slide swipe + thumbnail sync (`thumb1Active: "true"`), single-image dots hidden (`task-4478`), broken-image fallback to `/product-placeholder.svg`, Arabic RTL `arPdpOverflow: false`. |
| Clean Footer Brand Names & Optional Toggle | **PASS** | `pw_master_ui_e2e.mjs`: default `hasCountrySuffix: false`; `pw_supplemental_verify.mjs`: `footerShowsCountryWhenToggled: true`. |
| Brand Directory & 5 Display Modes | **PASS** | Default `list` / `name_only` with search + A–Z filters (`task-4478`); `grid` + `logo_and_name` + broken-logo text fallback (`task-4583`). |
| Unified Collections, Product Cards & Overrides | **PASS** | `Curated Picks` + single-row `View All ->`, `1:1` `contain` cards (`2.87` cards at 390px), 2-col Shop/Wishlist mobile grids (`task-4478`); per-collection `4/5` override & reset to `1/1` (`task-4583`). |
| Admin Design Studio & RBAC | **PASS** | `401` unauth / `403` `ORDER_MANAGER` (`task-4478`); Draft isolation + Publish + Reset + Rollback (`storefront-design-config.spec.ts` `3/3` passed in `task-4630`). |
| Order Lifecycle, Returns, Refunds, Support & Notifications | **PASS** | `pw_lifecycle_and_support_e2e.mjs` (`task-4592`): server price enforcement, cancel + return restock rules, store credit, live polling updates, outbox persistence, unsigned webhook `401`. |
| Buyer Checkout & Unavailable Stripe Guard | **PASS (COD + Guard) / PENDING LIVE STRIPE** | `naseefac786@gmail.com` COD checkout -> `MSC-2026-609697` + `EMAIL` outbox (`task-4478`); `stripe-unavailable-notice` + disabled card radio (`task-4583`); `CREDIT_CARD` `503` rejection (`task-4478`); mocked Stripe lifecycle (`stripe-lifecycle-mocked.spec.ts` `3/3` in `task-4630`). Live Stripe test/prod charge **not run** until keys supplied. |

## Section C — Production Readiness Scorecard (Evidence-Based)

| Dimension | Score (/10) | Basis |
| :--- | :--- | :--- |
| Architecture & Business Authority | 9.5 | All pricing, VAT, inventory reservations, RBAC, design validation, and checkout availability enforced server-side. |
| Storefront UI/UX & Mobile Ergonomics | 9.5 | `0` horizontal overflow across 12 widths (`320`–`1920 px`), compact Level-inspired cards, RTL/LTR gallery parity. |
| Admin Usability & Governance | 9.5 | Draft/Published separation, live preview, per-collection inheritance/reset, `SUPER_ADMIN` enforcement, AuditLog trail. |
| Payment & External Integrations | 7.5 | Unconfigured-Stripe guard & isolated HTTP-mocked Stripe lifecycle pass completely; live Stripe session + webhook verification remains pending keys. |
| Automated Test & Build Rigor | 9.0 | Fresh Next/Vite/API/Types builds green; 28/29 Vitest files passed (`1` skipped file: 5 tests in `reviews.spec.ts`); 4 Playwright E2E scripts exited `0`. |

## Section D — Environment Variable Template for Production Services

Configure these on the respective production hosts (**never commit secret values into git**):

### Storefront (`apps/storefront` on Vercel) & API (`apps/api`)
```env
NODE_ENV=production
DATABASE_URL="postgresql://<user>:<password>@<neon-host>/<db>?sslmode=require"
DIRECT_URL="postgresql://<user>:<password>@<neon-direct-host>/<db>?sslmode=require"

API_URL="https://www.muschio.ae"
NEXT_PUBLIC_SITE_URL="https://www.muschio.ae"
NEXT_PUBLIC_API_URL="/api/v1"
STOREFRONT_URL="https://www.muschio.ae"
CORS_ORIGIN="https://www.muschio.ae,https://admin.muschio.ae"

JWT_SECRET="<32+ char random secret>"
ADMIN_JWT_SECRET="<32+ char random secret>"
CRON_SECRET="<32+ char random secret>"

# Stripe Payments (set PAYMENTS_ENABLED=true ONLY after both Stripe keys below are populated)
PAYMENTS_ENABLED=false
PAYMENT_PROVIDER=stripe
STRIPE_SECRET_KEY="sk_live_or_test_placeholder"
STRIPE_WEBHOOK_SECRET="whsec_placeholder"

# Delivery Rules
DELIVERY_ENABLED=true
DELIVERY_RULES_JSON='[{"id":"uae-standard","country":"AE","name":"White-Glove UAE Courier","nameAr":"توصيل الإمارات السريع","feeFils":0,"freeAboveFils":50000,"minBusinessDays":1,"maxBusinessDays":2}]'

# Media & Email & AI
CLOUDINARY_URL="cloudinary://<api_key>:<api_secret>@<cloud_name>"
CLOUDINARY_CLOUD_NAME="<cloud_name>"
CLOUDINARY_API_KEY="<api_key>"
CLOUDINARY_API_SECRET="<api_secret>"
EMAIL_FROM="Muschio Haute Parfumerie <orders@muschio.ae>"
SENDGRID_API_KEY="<sendgrid_key>"
EMAIL_WEBHOOK_SECRET="<webhook_secret>"
DEEPSEEK_API_KEY="<deepseek_key>"
```

### Standalone Admin (`apps/admin` if hosted separately)
```env
VITE_API_URL="https://www.muschio.ae/api/v1"
VITE_CLOUDINARY_CLOUD_NAME="<cloud_name>"
VITE_CLOUDINARY_API_KEY="<api_key>"
```

## Section E — Stripe Activation & Webhook Setup Checklist

1. **Stripe Dashboard → Developers → API keys:** Copy Secret Key (`sk_test_...` for staging verification first, then `sk_live_...` for production) into `STRIPE_SECRET_KEY` on both `apps/api` and `apps/storefront`.
2. **Stripe Dashboard → Developers → Webhooks:** Add endpoint `https://www.muschio.ae/api/v1/webhooks/stripe` listening at minimum for `checkout.session.completed`, `checkout.session.expired`, and `charge.refunded`. Copy Signing Secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.
3. **Toggle Feature Flag:** Change `PAYMENTS_ENABLED=true` on `apps/api` and `apps/storefront`, then **redeploy / restart** both services.
4. **Post-Activation Live Test (`naseefac786@gmail.com`):** Run one minimal real/test Stripe checkout -> verify `checkout.session.completed` captures payment and enqueues confirmation email -> verify admin refund marks order `REFUNDED`.

## Section F — Remaining Known Non-Code Limitations & Skipped Checks

- **Headless WebKit & Physical Devices:** WebKit (`webkit-2388`) Playwright binary is absent on this Windows workstation and physical iOS Safari / Android Chrome devices were not connected. Run `npx playwright install webkit` and smoke-test `/en/product/[slug]` swipe track on an iPhone Safari before advertising broad iOS verification.
- **Vitest Skipped File:** `apps/api/test/reviews.spec.ts` reported `5 tests | 5 skipped` in the full Vitest run (`28 passed | 1 skipped (29 files)`, `165 passed | 5 skipped (170 tests)`).
- **Standalone ESLint Warnings:** `4` non-blocking warnings remain in `@muschio/storefront` (`BrandDirectory.tsx`, `BrandLogoOrName.tsx`, `ProductImageGallery.tsx`), plus Vite chunk-size advisory (`index-BPoSuaES.js` 876.39 kB).

## Section G — Deployment & Instant Rollback Guide

1. **Before Deploying:** Ensure `npx prisma migrate deploy` has applied all 6 migrations against target `DATABASE_URL` (`6 migrations found in prisma/migrations`, already verified up to date on Neon).
2. **Deploy Storefront & API:** Build `@muschio/types`, `@muschio/api`, `@muschio/storefront`, and `@muschio/admin` (all verified green with exit `0`), keeping `PAYMENTS_ENABLED=false` until Stripe keys are pasted.
3. **Storefront UI Rollback (Zero Redeploy):** In Admin Panel → **Settings → Storefront Design System → Publishing & History**, click **Restore** on any previous published snapshot (or click **Reset Defaults**).
4. **Code Rollback:** Revert to commit `ab6f150` if a full application rollback is ever needed (new `BusinessEvent` records are additive and non-destructive to existing catalog/order schemas).
