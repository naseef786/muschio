# Operations Runbook — Muschio Luxury E-Commerce Platform

## Windows Setup & Daily Operations

### Prerequisites
- Node.js v20+ or v22+
- pnpm v9+ or v10+ (`npm install -g pnpm`)
- Supabase PostgreSQL project or an isolated local PostgreSQL instance

### Step 1: Install Monorepo Dependencies
```powershell
pnpm install
```

### Step 2: Local environment
```powershell
pnpm env:prepare
pnpm env:check
pnpm --filter @muschio/api prisma:generate
```
Existing ignored local files may still point to a shared database. **Do not run `prisma:seed`, `prisma:push`, a reset, or a migration against it.** The main seed now refuses any non-local database and requires an explicit destructive-seed flag. Review [environment management](./docs/ENVIRONMENT_MANAGEMENT.md) before testing commerce workflows.

### Homepage CMS winter fixture

The homepage introduction appears even when the CMS has no published sections or collections. The CMS controls which campaigns and collections appear below it. To prepare a local/dev winter merchandising preview, upload four approved images through Admin → Banners, then run the guarded fixture against an explicitly local/dev database:

```powershell
$env:APP_ENV = "local"
$env:MUSCHIO_HOMEPAGE_FIXTURE_CONFIRM = "LOCAL_DEV_ONLY"
$env:MUSCHIO_WINTER_IMAGE_1 = "https://res.cloudinary.com/<cloud>/image/upload/<asset-1>"
$env:MUSCHIO_WINTER_IMAGE_2 = "https://res.cloudinary.com/<cloud>/image/upload/<asset-2>"
$env:MUSCHIO_WINTER_IMAGE_3 = "https://res.cloudinary.com/<cloud>/image/upload/<asset-3>"
$env:MUSCHIO_WINTER_IMAGE_4 = "https://res.cloudinary.com/<cloud>/image/upload/<asset-4>"
pnpm --filter @muschio/api homepage:seed-winter
```

The fixture refuses preview/production modes, requires existing Cloudinary HTTPS URLs, selects already-published products, creates the winter collection and assignments, publishes four CMS banners and four sections, and saves the homepage collection configuration. It performs no Cloudinary upload, production write, deployment, or external service mutation.

### Product image migration

The product-image migration is deterministic and idempotent. It matches local archive files to products by normalized brand and product name, reuses existing assets by their generated public IDs, and updates Supabase in verified batches of 25. It never clears unmatched products and never overwrites or deletes Cloudinary assets.

```powershell
pnpm --filter @muschio/api media:migrate-products --source="D:/Muschio/combined images for muschio"
pnpm --filter @muschio/api media:migrate-products --source="D:/Muschio/combined images for muschio" --apply
```

Run the dry run first. The apply command only uploads a missing deterministic asset when `CLOUDINARY_WRITES_ENABLED=true`; otherwise it fails closed. Review the reported unmatched and ambiguous products before any follow-up mapping. After apply, verify the `DATABASE_BATCH_VERIFIED` lines and query Supabase for old-account versus new-account URL counts.

For manual corrections, open **Admin → Products → Edit Product** and update the photo gallery. **Update Product** saves the gallery on its own when the photos are the only edited fields. The first photo is the storefront cover. Reopen the editor to verify the saved order, then use **View Storefront Page** to check the customer view.

### Supabase connection setup

The API and server-side storefront use Prisma against the same Supabase PostgreSQL database. Configure `DATABASE_URL` with the Supabase transaction pooler (port 6543, `pgbouncer=true`, `sslmode=require`) for runtime traffic. Configure `DIRECT_URL` with the session pooler (port 5432) for Prisma migration tooling; a direct URL also works where IPv6 is available. Copy the exact hosts and usernames from the Supabase project Connect dialog. Keep both values private and set them separately in each deployed service. Replace any stale database URLs in ignored local files before using `pnpm env:prepare`, which preserves existing secret values.

The browser does not use the Supabase Data API. Disable it before creating application tables, or configure grants and row-level security for every exposed table. Keep authentication and commerce authorization in the existing API.

A fresh Supabase project has no Muschio tables or catalog data until an approved schema setup and import occur. Do not switch live traffic to an empty database. Before any production schema change, reconcile Prisma migration history, rehearse against an isolated database, back up the target, and use `prisma migrate status` to verify the planned state. Production migration, data import, hosting changes, and deployment require separate approval.

### Maintenance mode

In production, customer pages and shopping API requests show a 503 maintenance response if the database is unreachable, no products are published, or a super admin enables manual maintenance in **Admin → Settings**. Admin pages and routes remain available, as do signed provider webhooks and internal notification processing. The manual switch is stored in the `BusinessEvent` ledger with an admin audit entry; it requires a working database and admin sign-in. Turning manual maintenance off does not override an unavailable database or empty catalog. New requests check `/api/maintenance-status` with a five-second per-instance cache to limit database use and allow changes to propagate quickly.

The maintenance page uses the local Muschio wordmark and branded image from `apps/storefront/public/brand`, so those static assets remain available even if the API or database is down. Check `/en` and `/ar` at desktop and mobile widths when changing this page; the response must remain a non-cacheable 503 with a working email contact link.

### Step 3: Run Development Servers
```powershell
pnpm dev
```
- Storefront: `http://localhost:3000`
- REST API: `http://localhost:4000/api/v1`
- Admin Operations Portal: `http://localhost:5173`

The local admin proxies `/api` requests through the storefront on port 3000. If sign-in reports an empty or invalid response, confirm the storefront is running and ready before retrying. Do not put seeded or production administrator credentials in the admin UI or client bundle.

### Vercel routing

The public Vercel project uses `apps/storefront` as its Root Directory and the standard Next.js preset. Its `apps/storefront/vercel.json` builds the shared types and API package before Next.js. Next.js serves `/api/v1/*`, `/api/products`, `/api/maintenance-status`, `/admin`, localized admin paths, and customer pages. Do not enable Vercel Services for this app while its middleware emits an Edge function: the Services deployment was rejected after the build. The Express server is not a separate public service yet. Do not add an `API_INTERNAL_URL` binding or route `/api/(.*)` to Express until the missing routes and authorization behavior have been migrated and verified.

The `apps/admin/vercel.json` and `apps/api/vercel.json` files remain for their existing standalone project layouts. For the storefront deployment, keep server-side `API_URL` on that deployment's own origin or unset; a different API origin would make server-side and browser requests use different implementations. Review each deployment environment separately before changing traffic. Run `pnpm test:deployment`, `pnpm typecheck`, `pnpm test`, and `pnpm build` locally before requesting approval for a deployment.

### Domain and email on Vercel

Use `www.muschio.ae` as the production storefront domain and redirect `muschio.ae` to it with a permanent 308. The registrar delegates DNS to Vercel nameservers. Keep the Zoho Mail MX records (`mx.zoho.com` priority 10, `mx2.zoho.com` priority 20, `mx3.zoho.com` priority 50), the single apex SPF record for Zoho, the `zmail._domainkey` DKIM TXT record, and the existing Zoho and Google verification TXT records in the active Vercel DNS zone. Do not replace the nameservers or DNS zone without preserving these mail records. Check public NS, MX, SPF, and DKIM answers after any DNS change.

The Vercel storefront project holds `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `ADMIN_NOTIFICATION_EMAIL` in its environment settings. Keep credentials as secret values, scoped to the intended deployment environments. `EmailService` uses `SMTP_FROM` when `EMAIL_FROM` is unset and `ADMIN_NOTIFICATION_EMAIL` for replies when `EMAIL_REPLY_TO` and `SUPPORT_EMAIL` are unset. Set `NEXT_PUBLIC_SITE_URL` and `STOREFRONT_URL` to `https://www.muschio.ae` in Production, and keep browser API calls on `/api/v1`. Confirm the sender address is accepted by Zoho and perform an approved real inbox test only after a successful deployment.

### Local environment isolation

- Set `NEXT_PUBLIC_SITE_URL` to the storefront's public origin for the target environment. The sitemap, robots.txt, and storefront canonical metadata use this origin first, followed by `NEXT_PUBLIC_STORE_URL` and `STOREFRONT_URL`. Verify the localized Contact, About, Delivery, Privacy, and Terms URLs in the sitemap and check that each page declares its own canonical URL.
- Legacy URLs such as `/contact` redirect to the localized page. URLs without a locale use the language cookie when present and default to English. These responses use private, no-store caching so shared caches cannot reuse one visitor's language for another.

- `next dev` and local `next build` load the ignored storefront `.env.local` before `.env.production`. The running Express API loads its own `.env.local` by absolute module path. Prisma CLI tooling still reads `apps/api/.env`.
- On a product detail page, verify that the brand link is bold at 24 px and the product title is 16 px on mobile and desktop. Check that long names wrap in both locales and that the brand link shows a visible keyboard focus indicator.
- The approved shared database remains the target. Local tests can still change real inventory and customer records; use only controlled fixtures. Normal API unit tests cannot connect to it by default.
- Live Stripe credentials are blocked outside an explicit production deployment, including local production-mode builds. Local email is disabled unless `EMAIL_DELIVERY_MODE=allowlist` and `EMAIL_TEST_RECIPIENTS` is set. Local background reconciliation is disabled.
- When testing checkout on a phone through a local HTTP/LAN URL, the browser may not expose `crypto.subtle`. The checkout fingerprint must still work there so an order can be submitted and a retry can recognize the same pending order.
- A successful guest checkout returns an order-specific signed tracking token for the confirmation link. If the storefront session changes after submission, that token lets the confirmation page retrieve the same order without relying on an order number or email alone.
- The browser also keeps that order-specific token locally, so a bare confirmation URL can reopen the order in the same browser. On a different browser or origin, use the signed link from the order email; an order number alone does not authorize private details.
- For an older guest order whose local email was skipped, an authenticated order administrator can open its detail modal and select **Customer Link**. This creates a signed confirmation link for that order without exposing private details through the bare order number.
- After a Stripe test payment, rechecking the return page must leave a captured payment and previously committed stock unchanged, even if operations has advanced the order to `FULFILLING`. Check the stock ledger for one fulfillment deduction per ordered unit before treating the order test as complete.
- Track Order shows one payment confirmation per order and describes status changes using each event's recorded status. A completed refund shows its own milestone; duplicate historical payment audit rows remain available to operations but do not repeat in the customer timeline.
- On Order Confirmation and Track Order, **View & Print Receipt** opens the dedicated, itemized HTML receipt in a new tab; use its print control to save a PDF. **Download Receipt** saves that HTML receipt. Check that neither action prints the surrounding storefront page.
- In Admin order details, **View & Print Receipt** loads the same receipt with the current administrator token. The admin order panel must not appear in the printed document. Card brand and last four digits display only when provided by a payment event; tax uses the order's stored amount.
- The checkout summary quotes active promotions before payment and includes them in the amount shown to the customer. For an order before dispatch, open **Track Order** and use **Cancel Order** or **Request Cancellation** under **Order Actions**; paid requests require staff review. The confirmation page also links to that action while the order is eligible.

### Banner design and product SEO import

In **Admin → Banners → Global Hero Design**, save the shared layout, size, typography, surface, border, overlay and button design for all `HERO_SLIDER` campaigns. Existing and future hero slides use that saved design; other banner slots keep their own design controls. Each slide retains its artwork, bilingual copy, links, schedule, sort order and device visibility. The first global save starts from the first hero's current design. The shared configuration is stored in the BusinessEvent ledger, so no banner schema migration is required.

Bulk Excel product import persists `metaTitle` and `metaDescription` as the product's English SEO metadata. The uploader also accepts `SEO Title`/`Meta Title` and `SEO Description`/`Meta Description` headings. Storefront product metadata uses these saved values before its fallback text, and the product page title uses the saved title exactly. A workbook uploaded before the product SEO migration must be re-imported to restore those values; the original workbook is not stored by the backend.

### Email design and previews

Customer and admin emails share the `email-template.ts` layout: the storefront PNG wordmark, a white card on a neutral background, readable text and black action buttons. It covers order, payment, delivery, cancellation, return, refund, verification, support reply, contact acknowledgement/admin alert, newsletter and diagnostic messages. Arabic notifications retain RTL layout. SMTP and SendGrid embed the logo as an inline attachment; if the asset is temporarily unavailable, the email retains its public logo URL and readable alt text. Confirm the configured storefront origin serves `/brand/muschio-wordmark.png`.

Order emails show stored amounts, including zero tax and actual shipping, without calculating VAT or inventing delivery promises. Return emails do not promise voucher bonuses, expiry or settlement windows unless supplied. Contact admin messages set Reply-To to the customer; customer messages retain the configured support reply address. Plain-text alternatives include codes, references and action URLs.

Run `pnpm --filter @muschio/api exec tsx ../../scripts/preview-emails.ts` to generate 64 local fixture previews in the temporary `muschio-email-previews` directory. The script intercepts every send and performs no delivery or database writes. Review order, contact, support, verification and newsletter samples at mobile/desktop widths in English/Arabic. Provider tests mock SMTP/SendGrid; real inbox rendering requires an explicitly authorized test send after deployment.

### Search experience

The dedicated search screen has one labelled search field. Recent searches store the last eight submitted or selected terms in local browser storage; typing alone does not add partial words. Customers can remove one term or clear all, and history persists across reloads. Search requests debounce and cancel stale results. Filters appear alongside results and work in the mobile sheet or desktop dialog; failures have a retry action.

“Most searched” uses completed, recognized catalog terms from the last 30 days, with at least three recorded completions per term. No customer identifiers or arbitrary entered text are stored in these statistics. Until statistics exist, the page labels its note shortcuts “Try a scent.” Featured products are labelled “Worth discovering,” and brand links lead to their catalog pages. Test English and Arabic at 390px and desktop widths; confirm the site header does not add a second search field.

### SEO verification and rollout

The December 10 SEO audit crawled 628 production sitemap URLs and found 76 repeated-brand titles and 38 redirected or noncanonical sitemap URLs, primarily note aliases shadowing real catalog entries. Current catalog paths now look up published records before legacy aliases; unknown note slugs no longer use substring matches. New product, brand and note URL changes record redirects in the same transaction, resolving old URLs directly to the record's current published URL.

Product, brand and note SEO inputs persist through their admin save paths. Apply both Product and Brand SEO migrations before deploying the new Prisma client. Re-import or re-save metadata previously discarded by older code. Public metadata titles bypass the parent title template; page and sitemap language alternates match. Sign-in and utility pages use `noindex` and remain crawlable so search engines can read that directive. API crawling remains blocked.

Shop pagination has crawlable numbered links and its own canonical URLs; filtered combinations are `noindex`. Product offers use the same initial size selection as the customer view. Social fallback images use the PNG brand icon, and structured images use absolute URLs. Sitemap generation fails on database outages instead of returning an incomplete success response.

Run `node scripts/audit-seo.mjs https://www.muschio.ae` after rollout to repeat the read-only crawl. Automated tests cover metadata, indexing rules, input validation, URL history, note matching, structured data and sitemap outages. Search Console coverage, search snippets and rankings require a separate check after search engines recrawl the deployment.

Each localized homepage has one visible H1 and a page-specific browser title, description, and social preview. CMS campaign headlines use H2 on both mobile and desktop. Check the rendered `/en` and `/ar` pages for one H1, a title that names Muschio once, a canonical URL for the current locale, and reciprocal language links. Discovery sets render the current published offer and sample names in the initial HTML. The client refreshes availability before purchase, and the API validates the set when it is added to the bag.

### Admin count semantics

- The sidebar Orders badge is the server total across all order statuses. The Orders list loads the most recent 100 records by default; its row count is not the database total.
- The sidebar Products badge is the server total including published products and drafts. The Products page shows those two counts separately.
- Order and product lists are kept in memory, not browser storage. Server totals refresh at login, every minute, and after relevant admin changes. If refresh fails, the last confirmed totals remain visible and are marked as possibly out of date.

### Admin order status controls

- Order status changes appear in the admin only after the API confirms them. A rejected transition leaves the previous status visible and shows the server error. Orders already dispatched cannot be cancelled through the status control; use the delivery or return workflow.

### Step 4: Quality & Verification Gates

Product-image smoke check: product cards and the product-detail image use matching frosted-glass previous/next buttons and a compact dot rail. There is no visible **View product** overlay. On product cards, buttons and dots change photos; touch swipes and wheel/trackpad movement do not change photos. Image/title links still open product details, and wishlist toggling remains independent. Check multi-image wraparound, selecting dots, thumbnail synchronization on the detail page, reduced motion, keyboard focus/arrows, light/dark themes, and English/Arabic layouts. Single-image products show no arrows or dots. Check at 320px, 390px and desktop widths; collection scrolling must still work.

On mobile product details, a vertical drag starting on the main image must scroll the page, while a horizontal swipe can change gallery images when enabled. The thumbnail strip below the image is hidden on mobile and remains available on desktop. The floating rounded action dock is hidden below the desktop breakpoint.

Home offer-card smoke check: discounted products use the shared product-card image controls and pricing layout.

Shopping bag smoke check: on a phone, open the bag from the header or by adding a product. Press Back and confirm the drawer closes, scrolling resumes, and the current page stays in place. Press Forward to reopen the drawer. Check that the close button and backdrop dismiss it in one step, and that Back after following a drawer link returns to the original page with the drawer closed. Repeat in English and Arabic.

```powershell
# Run linting across all monorepo workspaces
pnpm run lint

# Run TypeScript typechecks across all monorepo workspaces
pnpm run typecheck

# Run unit, integration, and security tests
pnpm run test

# Run production build validation across all workspaces
pnpm run build
```

Database-backed review integration tests are disabled by default so a normal
developer `DATABASE_URL` cannot be polluted with test reviews. Run them only
against an isolated test database with `RUN_DATABASE_INTEGRATION_TESTS=true`.

The storefront production build keeps PDFKit external so Node can resolve the
package's runtime data files. The billing renderer imports the ESM entry point
when generating a PDF. When changing billing PDF dependencies or assets,
run `pnpm exec turbo run build --filter=@muschio/storefront --force` and confirm
that page-data collection completes. Check
`apps/storefront/.next/server/app/api/v1/[...route]/route.js.nft.json`
for the billing fonts and wordmark from `apps/api/assets` and PDFKit's
`standard-fonts` files, including the shared glyph data under `chunks`.

### Release & Production Migration Sequence

Before deploying the current changes to production:

1. **Pre-migration backup / isolated database**: Back up the target and rehearse changes against a separate staging database before applying schema changes.
2. **Apply pending migrations first**:
   - `20261210000000_add_product_seo_metadata`
   - `20261210010000_add_brand_seo_metadata`
   - `20261220000000_add_billing_documents` (additive `BillingDocument` and `BillingDocumentSequence` tables with `BillingDocumentType` and `BillingDocumentStatus` enums)
   - `20261220010000_add_shipment_delivery_agent` (additive optional `outForDeliveryAt`, `deliveryAgentName`, `deliveryAgentPhone`, `deliveryAgentVehicle`, `deliveryWindow` columns on `Shipment`)
   Run `pnpm --filter @muschio/api exec prisma migrate deploy` against the target production database and verify `prisma migrate status` reports clean.

### Order Cancellation & Progress Tracking

If order requests fail, Admin Orders displays a load error with a retry button.
Track Order asks the customer to retry after a server or network error. If
both screens fail after a release with Prisma error `P2022`, check migration
status and follow the production migration sequence above.

- **Self-service cancellation eligibility (`OrderLifecycleService.getCustomerCancellationEligibility`)**:
  - Customers can cancel orders while in `PENDING`, `PAYMENT_PENDING`, `AUTHORIZED`, `PAYMENT_FAILED`, or `PAID` (subject to the guest cancellation policy for paid guest orders).
  - Self-service cancellation closes once the order enters `FULFILLING`. Concurrent cancellation and fulfillment transitions are serialized with PostgreSQL `SELECT ... FOR UPDATE` row locking so exactly one wins; if fulfillment wins, the API returns `409 PREPARATION_STARTED` and the UI refreshes the order state.
  - For captured payments, cancellation triggers an idempotent refund attempt (`muschio-cancel-refund-${orderId}`) via `PaymentService.refundOrder` and exposes the actual refund status (`SUCCEEDED`, `PENDING`, `PENDING_REFUND`, or `FAILED`) on both storefront and admin views.
  - `AdminService.updateOrderStatus` delegates to `OrderLifecycleService.adminTransitionOrderStatus` so admin transitions share the same state machine, `BusinessEvent` ledger, fulfillment/shipment sync, and `AuditLog`.
- **Single milestone mapping (`apps/api/src/services/order-milestones.ts`)**:
  - `buildOrderMilestones()` merges equivalent order, fulfillment/shipment, payment, and refund events into canonical customer-facing milestones (`Order Placed`, `Preparing`, `Shipped`, `Delivered`), eliminating duplicate `Preparing Order`, `Dispatched`/`ORDER SHIPPED`, and `Delivered`/`ORDER DELIVERED` entries.
  - A `PAID` order awaiting fulfillment never displays `Preparing` as active or completed.
  - A `CANCELLED` order stops progressing toward delivery.
  - Legitimate multi-shipment records (distinct tracking numbers) and distinct partial refunds are preserved. Historical timestamps are never invented (`null` when unrecorded).
  - Storefront order confirmation and tracking pages share the accessible `<OrderProgressTracker />` component (horizontal on desktop, vertical on mobile, English/Arabic RTL).

### Billing Documents, PDFs & Status Emails

- **Immutable PDF issuance (`apps/api/src/services/billing-document.service.ts` & `billing-pdf.service.ts`)**:
  - Sequential gapless numbering uses PostgreSQL atomic upserts in `BillingDocumentSequence` (`INV-YYYY-XXXXXX`, `TINV-YYYY-XXXXXX`, `RCP-YYYY-XXXXXX`, `CN-YYYY-XXXXXX`).
  - `ORDER_INVOICE` (or `TAX_INVOICE` when a valid 15-digit UAE VAT TRN is configured) is issued on order placement.
  - `PAYMENT_RECEIPT` is issued strictly after payment capture (`verify-session`, Stripe webhook, COD collection, or admin COD `PAID`/`DELIVERED`).
  - `CREDIT_NOTE` is issued on confirmed refund or store-credit settlement and links back to the original invoice number.
  - PDFs use embedded static `NotoSans` and `NotoSansArabic` TTF fonts (`apps/api/assets/fonts/`) supporting English (LTR) and Arabic (RTL) with multi-page pagination and repeating table headers.
  - Generated PDF bytes and SHA-256 hash are stored in `BillingDocument` and served with `Cache-Control: no-store, private` so email attachments, storefront downloads, and admin previews/downloads serve the exact same byte-for-byte document.
- **Compliance & Release Blockers**:
  - If the merchant's 15-digit UAE Federal Tax Authority TRN (`companyTrn` in Admin → Settings → Policies) is missing or invalid, invoices are issued clearly marked as non-tax commercial documents (`MISSING_MERCHANT_TRN`) rather than fabricating a TRN.
  - UAE MoF PINT-AE structured XML e-invoicing via an Accredited Service Provider (ASP) is required for B2B/B2G from Jan/Jul 2027; B2C consumer orders are currently exempt.
- **Historical Orders**:
  - Orders missing required historical line items or containing invalid negative totals are recorded as `BLOCKED` (`MISSING_HISTORICAL_DATA`) with an actionable remediation message rather than fabricating values.
- **Notifications & Attachments**:
  - `NotificationService` supports `DOCUMENT_READY` follow-up emails (deduplicated per document ID) and automatically attaches the issued `BillingDocument` PDF in `EmailService` on SMTP and SendGrid transports, while retaining the authorized download link in the email body and plain-text alternative.
  - Email or PDF generation failures never roll back a committed order, payment, refund, or shipment update.
3. **Deploy application**: Deploy the updated API, Admin, and Storefront builds (`pnpm build` verified locally).
4. **Post-deployment verification**:
   - Run `node scripts/audit-seo.mjs https://www.muschio.ae` to verify live sitemap URLs, canonicals, titles, and descriptions.
   - Re-import or re-save any product/brand SEO metadata previously discarded before the SEO migrations.
   - Verify `/brand/muschio-wordmark.png` is reachable over HTTPS on the production storefront origin and run an explicitly authorized test email send to confirm real inbox rendering (Gmail/Outlook/Apple Mail).
   - Verify Search Console sitemap submission and recrawl status separately after deployment.

Latest local verification gate results (2026-12-10):
- `pnpm --filter @muschio/api test`: 35 files passed, 8 files / 29 tests skipped (all DB-gated integration suites), 257 tests passed, 0 failed.
- `pnpm typecheck`: passed across all 6 workspaces.
- `pnpm lint`: passed across all workspaces (4 pre-existing `@next/next/no-img-element` / `react-hooks/exhaustive-deps` warnings in storefront).
- `pnpm build`: passed across `@muschio/types`, `@muschio/admin`, `@muschio/api`, and `@muschio/storefront`.
- `pnpm env:bundle-check`: passed (0 secret matches in public bundles).

