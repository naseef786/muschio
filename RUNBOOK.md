# Operations Runbook — Muschio Luxury E-Commerce Platform

## Windows Setup & Daily Operations

### Prerequisites
- Node.js v20+ or v22+
- pnpm v9+ or v10+ (`npm install -g pnpm`)
- PostgreSQL instance (Neon, Supabase, or local PostgreSQL)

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
The approved database is shared. **Do not run `prisma:seed`, `prisma:push`, a reset, or a migration against it.** The main seed now refuses any non-local database and requires an explicit destructive-seed flag. Review [environment management](./docs/ENVIRONMENT_MANAGEMENT.md) before testing commerce workflows.

### Step 3: Run Development Servers
```powershell
pnpm dev
```
- Storefront: `http://localhost:3000`
- REST API: `http://localhost:4000/api/v1`
- Admin Operations Portal: `http://localhost:5173`

The local admin proxies `/api` requests through the storefront on port 3000. If sign-in reports an empty or invalid response, confirm the storefront is running and ready before retrying. Do not put seeded or production administrator credentials in the admin UI or client bundle.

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
- The checkout summary quotes active promotions before payment and includes them in the amount shown to the customer. For an order before dispatch, open **Track Order** and use **Cancel Order** or **Request Cancellation** under **Order Actions**; paid requests require staff review. The confirmation page also links to that action while the order is eligible.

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

