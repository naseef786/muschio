# MUSCHIO — End-to-End Verification & Build Report

All browser workflows were executed against the compiled Next.js production server (`next start -p 3000`, build `task-4438`), Express production API (`node dist/server.js`, port `4000`), and Vite Admin preview server (`vite preview --port 5173`) connected to PostgreSQL/Neon (`6` migrations applied, up to date) with clean baseline data cleanup verified afterward.

## 1. Static Build, Lint, Typecheck & Unit/Integration Suite Results

| Gate / Command | Observed Result | Notes & Warnings |
| :--- | :--- | :--- |
| `pnpm typecheck` (`task-4629`) | **PASS** (`8 successful, 8 total`, exit `0`) | All 6 workspace packages typechecked; Admin bundle built (`index-BPoSuaES.js` 876.39 kB / 191.91 kB gzip, chunk size warning only). |
| `pnpm --filter @muschio/storefront build` (`task-4438`) | **PASS** (exit `0`) | Next.js 15.5.29 production build across 38 routes (`First Load JS shared by all 103 kB`, `/[locale]` `168 kB`, `/[locale]/product/[slug]` `181 kB`, `/[locale]/checkout` `175 kB`, `Middleware 50.3 kB`). |
| `pnpm --filter @muschio/storefront lint` | **PASS** (exit `0`) | `0` ESLint errors; `4` non-blocking warnings (`3` `@next/next/no-img-element` in `BrandDirectory.tsx` & `BrandLogoOrName.tsx`, `1` `react-hooks/exhaustive-deps` in `ProductImageGallery.tsx`). |
| `pnpm --filter @muschio/api test` (`task-4630`) | **28 files passed, 1 skipped (29); 165 tests passed, 5 skipped (170)** | `test/reviews.spec.ts` (`5 tests | 5 skipped`) skipped in suite; includes `storefront-design-config.spec.ts` (`3/3` passed) and isolated HTTP-mocked `stripe-lifecycle-mocked.spec.ts` (`3/3` passed). |

## 2. Browser E2E Suites Executed (`Playwright Chromium`)

### Suite A: Master UI/UX, Admin Design Studio & Buyer Checkout (`pw_master_ui_e2e.mjs`, `task-4478`)
- **Homepage & Collection Header (`390x844`):** `docOverflow: false`, `collectionTitle: "Curated Picks"`, `sameRow: true`, `firstCardWidth: 136px` (`2.87` cards across `390px`), `hasCountrySuffix: false`.
- **Shop 2-Column Mobile Grid (`390x844`):** `sameFirstRow: true`, `ratio: "1/1"`, `overflow: false`.
- **PDP Cleanup & Single-Image Rules (`390x844`):** `hasMaison: false`, `hasRituals: false`, `hasWhiteGlove: false`, `accordionCount: 3` (`DESCRIPTION`, `OLFACTORY NOTES & ARCHITECTURE`, `COMPLIMENTARY DELIVERY & RETURNS`), `hasTrack: true`, `singleImageDotsHidden: true`, `overflow: false`.
- **Arabic RTL Storefront:** `arabicRtlDir: "rtl"`.
- **Brand Directory & Search:** Default `layout: "list"`, `mode: "name_only"`, `count: "22 Brands"` (21 base + 1 temp test brand cleaned afterward), `imgCount: 0`; filtering by `"Amouage"` narrowed to `"1 Brands"`.
- **Admin RBAC & Draft/Publish Isolation:** Unauthenticated `PUT /api/v1/admin/design-config/draft` -> `401`; non-super-admin (`ORDER_MANAGER`) `POST /publish` -> `403`; Draft saved (`4/5`) while live Storefront remained `1/1`; Publishing applied `4/5` and `grid` layout immediately; Reset restored `list` layout cleanly.
- **Buyer Checkout & Outbox (`naseefac786@gmail.com`):** Direct API `POST /api/v1/checkout` with `CREDIT_CARD` rejected `503` without creating order or consuming inventory; COD checkout via UI as `naseefac786@gmail.com` created `MSC-2026-609697` and persisted `EMAIL` outbox job (`recipientEmail: "naseefac786@gmail.com"`, `state: "SENDING"`).

### Suite B: Multi-Image PDP Gallery, Fallbacks, Overrides & Stripe-Unavailable UI (`pw_supplemental_verify.mjs`, `task-4583`)
- **3-Image PDP Gallery:** `slideCount: 3`, `dotCount: 3`, thumbnail #2 click activated `thumb1Active: "true"`, broken image #3 fell back cleanly to `/product-placeholder.svg`.
- **Arabic RTL 3-Image PDP:** `arDir: "rtl"`, `arPdpOverflow: false`.
- **Checkout Stripe-Unavailable Banner:** `stripeNoticeVisible: true`, `cardDisabled: true` (after waiting for `/api/v1/payments/availability`).
- **Per-Collection Override & Reset:** Override `imageRatio: "4/5"` returned `overrideStatus: 200` and rendered `data-image-ratio="4/5"` on homepage; reset (`overrideEnabled: false`) reverted section to `1/1`.
- **Brand Directory Broken Logo & Footer Toggle:** Broken logo URL retained brand name (`brokenBrandStillHasText: true`); enabling `footer.showBrandCountry: true` rendered `(COUNTRY)` suffixes (`footerShowsCountryWhenToggled: true`).

### Suite C: Admin Media Library, Banners, Collections & Houses (`pw_admin_e2e.mjs`, `task-4501`)
- **Cloudinary Media Upload & Dedup:** Sequential & concurrent uploads created distinct `public_id`s and images (`concDistinctIds: true`, `concDistinctImages: true`), Arabic slug normalized, search lookup worked.
- **Banners:** Desktop & mobile distinct artwork uploaded, desktop hide toggle removed slide without blank gap, mobile slide updated cleanly, layout `BusinessEvent` preserved on toggle and removed on delete.
- **Collections & Houses:** Live Storefront visibility badge & unfeature hiding verified; House card suppressed descriptions cleanly.

### Suite D: Full Order Lifecycle, Cancellation, Returns, Refunds, Support & Notifications (`pw_lifecycle_and_support_e2e.mjs`, `task-4592`)
- **Order Lifecycle & Pricing Integrity:** Server rejected `clientTotalOverride: 1` (`serverTotalAmount: 900`), progressed `FULFILLING` -> `SHIPPED` (`UAE-TRK-582aa5`) -> `DELIVERED`, reflected on customer `/en/track`.
- **Cancellations & Inventory:** Unpaid direct cancel restored stock; paid pre-dispatch cancel entered `CANCEL_REQUESTED` and restored stock on admin approval.
- **Returns & Refunds:** Over-quantity return blocked `400`, opened inspection blocked restock, pristine inspection restocked once (`pristineReturnRestockedOnce: true`), manual refund reference validation enforced, store credit voucher (`CREDIT-RET-232156`) and refund summary reflected on customer track page.
- **Human Support Chat:** Offline acknowledgement, staff reply visibility, internal note hidden from customer (`internalNoteHiddenFromCustomer: true`), customer reopen flow, and cross-customer `403` isolation verified.
- **Live Updates, Outbox & Webhook Security:** Customer track view updated without reload (`customerUpdatedWithoutRefresh: true`), notifications badge decremented (`26` -> `25`), unauthenticated notifications (`401`) and unsigned email webhooks (`401`) rejected.

## 3. Clean DB & Media State After All Runs

Verified by `cleanup_audit.mjs` + direct Prisma query (`task-4623`): `cleaned: true`, `deletedCloud: 0`, `leftoverBrands: []`, `leftoverProds: []`, `leftoverCols: []`, `leftoverAdmins: []`, `leftoverCusts: []`. Baseline Neon state restored (`brands: 21`, `products: 67`, `collections: 3`, `orders: 6`, `customers: 3`, `admins: 3`, `outbox: 1`).
