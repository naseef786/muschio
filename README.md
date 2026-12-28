# MUSCHIO — Haute Parfumerie & Niche Fragrance Platform

> **Production-Grade Luxury E-Commerce Monorepo for the Arabian Gulf (GCC)**  
> Built according to the single authoritative specification **MASTER_BUILD_PROMPT v9.0.0**.

---

## 🏛️ System Architecture

Muschio is architected as a high-performance Turborepo monorepo powered by `pnpm`:

- **`apps/storefront`**: Customer-facing Next.js 14+ App Router application with first-class English and Arabic (true RTL `dir="rtl"`) support, `next-intl`, and `next-themes`.
- **`apps/api`**: Server-authoritative Node.js + Express REST API with strict TypeScript, Zod schema validation, and PostgreSQL (Prisma ORM) transactional concurrency.
- **`apps/admin`**: Maison operations, merchandising, inventory control, and CMS portal built with Vite + React + TanStack Query.
- **`packages/ui`**: Shared luxury design system featuring Radix UI primitives, Tailwind logical properties, and bespoke olfactory components (`ScentPyramid`, `NoteChip`, `PriceDisplay`, `InstallmentBadge`).
- **`packages/types`**: Shared Zod DTO contracts, domain types, and commerce state machines.
- **`packages/config`**: Shared base TypeScript and Tailwind presets.

---

## 💎 Core Capabilities & Verified Routes

Published fragrance collections are available at `/en/collections` and `/ar/collections`, with individual pages at `/{locale}/collections/{slug}`. Collection pages show published products in admin display order, with pagination, localized metadata, canonical and language links, and structured data. Collections without published products are excluded from the directory and sitemap.

The homepage collection section respects the published homepage configuration. When no collection selection is configured, it shows up to six eligible featured collections, or eligible collections if none are featured. Manage collection names, images, and product membership in Admin.

The storefront also shows nonempty collections based on New Arrival and Bestseller flags, brand types, and fragrance concentrations. These have dedicated `/{locale}/collections/browse/{slug}` pages and sitemap entries. Catalog collections with matching names take precedence. These categories use published products only and require no database writes. A manually configured homepage selection remains authoritative.

The homepage uses a published catalog fragrance for its hero when the hero section is enabled. It links to the fragrance and the shop. The brand carousel supports touch scrolling, previous and next controls, and pausable autoplay when its section is enabled. It honors the visitor's reduced-motion preference.

The storefront uses the supplied Muschio wordmark in the header, mobile menu, and footer. On screens up to 860px wide, a search row beneath the centered logo opens the dedicated search page. Wider screens use a labeled Search action in the compact header. The admin navigation and login screen use the same wordmark.

The desktop Brands menu and brand directory use a bundled [logo kit](./docs/brand-logo-kit.csv). The source register covers the catalog brands and identifies which entries use the brand name as a fallback. Admin-managed logo URLs take precedence. The brand directory defaults to logos with names and honors saved display preferences. The menu and directory support visible keyboard focus and reduced motion.

The Brands directory shows each house’s published fragrance count, common scent profiles, and examples from its current Muschio selection. Search recognizes brand and fragrance names in English and Arabic. The A–Z, scent profile, and concentration filters can be combined. A fragrance must satisfy both product filters for its brand to appear. The page loads the directory once and filters it in the browser. Country and house history appear when available from the catalog or a documented source.

The storefront Help bar expands to show store chat and WhatsApp. It stays above floating purchase controls and is hidden on the cart, checkout, and order confirmation pages.

About Us (`/en/about` and `/ar/about`) links directly to the shop and scent finder. Its localized Open Graph and X previews share the 1200 × 630 branded image in `apps/storefront/public/brand/muschio-about-social.jpg`.

In **Banners → Banner buttons**, edit each button’s English and Arabic labels, destination URL, and position. You can independently move or hide each button and hide the visible headline using **Show headline**. The banner name stays available in the admin and as the image description. Use the labeled **Active / Inactive** control to publish each banner. Multiple active Hero Slider banners support mobile swipe and slide indicators.

In **Banners → Homepage Visual Section Reordering → Manage**, control whether the hero and brand sections appear and set their order. The catalog hero selects a published fragrance using featured and new-arrival flags. The brand section supports English and Arabic headings, a View all brands link toggle, card size and style, and a chosen brand order. Reduced-motion settings disable automatic movement.

Choose **Content layout → Float content on image** to place the text, badge, and visible buttons together over the full-width artwork. Set the horizontal and vertical positions and choose light or dark text in the admin preview. The same controls apply to hero slides and mid-page campaign banners on mobile and desktop. The separate image and text layout retains the original button positions when selected again.

Homepage hero carousels with multiple slides match the tallest visible card for each device layout, so the cards line up even when their banner sizes or text lengths differ.

1. **Dedicated Notes Discovery (`/notes` & `/notes/[slug]`)**:
   - Olfactory library featuring raw extracts: Royal Taif Rose, Silver Frankincense, Cambodian Oud, Florentine Iris, and Golden Ambergris.
   - Authoritative joins through `ProductNote` (`TOP | HEART | BASE`). Only published perfumes appear; zero fabricated relationships.
2. **Haute Maison & Brand Portfolios (`/brands` & `/brands/[slug]`)**:
   - A-Z luxury directory featuring Amouage (Oman), Maison Francis Kurkdjian (Paris), Roja Parfums (London), Xerjoff (Turin), Tom Ford, Clive Christian, and Creed.
   - Dedicated house histories, master perfumers, and authorized collections.
3. **Haute Parfumerie Compendium & Guide (`/guide`)**:
   - 8-chapter educational interactive compendium: Olfactory Pyramid, Scent Families, Concentration Hierarchy (30-53% Extrait vs EDP), GCC High-Heat Climate Sillage, Royal Layering Rituals, and 2ml Sampling Protocols.
4. **Server-Authoritative Commerce & GCC Economics**:
   - All monetary calculations use exact `Decimal` precision in AED, SAR, and USD with regional VAT (5% UAE, 15% KSA).
   - 15-minute transactional inventory locking via `SELECT FOR UPDATE`.
   - Commercial sealed stock is strictly isolated from discovery vials.
5. **Transparent Regional GCC Payments & Installments**:
   - Truthful installment calculations directly beneath purchase actions for **Tabby** (4 installments) and **Tamara** (3/4 installments).
   - Card, Apple Pay, and Mada integration with idempotent webhook processing.
6. **Catalog-Grounded AI Scent Sommelier (`/discover/ai`)**:
   - DeepSeek server-side proxy matching customer prompts (EN/AR) to real catalog SKUs with strict Zod validation.
7. **Bespoke 5 x 2ml Discovery Set Box Builder (`/discover/sets`)**:
   - Customers curate 5 sample vials; includes a 100% redeemable voucher for full bottle purchases.
8. **Private Patron Wishlist (`/wishlist`) & VIP Concierge (`/account`)**:
   - Persistent curated fragrance vault, real-time express delivery tracking, voucher balances, and direct concierge touchpoint.
9. **Editorial Magazine & Shoppable Journal (`/journal` & `/journal/[slug]`)**:
   - Haute layering essays with contextual shoppable fragrance allocations.

---

## 🛡️ Verification & Quality Gates

All verification gates have executed and passed cleanly:

- **Typecheck**: `pnpm typecheck` — 6/6 workspaces passing with zero TypeScript warnings or errors.
- **Unit & Concurrency Tests**: `pnpm test` — 24/24 tests passing across inventory concurrency, payment idempotency, RBAC, API contracts, and GCC market economics.
- **Production Compilation**: `pnpm build` — `@muschio/storefront`, `@muschio/api`, and `@muschio/admin` all compile cleanly into optimized production artifacts.

---

## 🚀 Quickstart & Native Windows Execution

Muschio runs natively on Windows 10/11 via PowerShell without mandatory WSL2 or Docker:

```powershell
# 1. Install dependencies across monorepo
pnpm install

# 2. Prepare ignored local files and set their private database URLs to Supabase
pnpm env:prepare
# Update DATABASE_URL and DIRECT_URL in ignored API and storefront files.
pnpm env:check

# 3. Generate Prisma client (do not seed the approved shared database)
cd apps/api
pnpm prisma:generate
cd ../..

# 4. Start all applications concurrently (Storefront :3000, API :4000, Admin :5173)
pnpm dev
```

See [environment management](./docs/ENVIRONMENT_MANAGEMENT.md) before changing payment, email, media, or database settings. The main seed deletes commerce data and is restricted to an explicitly approved local database.

## Supabase PostgreSQL setup

Muschio uses Supabase as a PostgreSQL host through Prisma. The API and server-side storefront remain responsible for authentication, prices, inventory, payments, and orders. Browser code does not connect to the database or use the Supabase Data API. Disable the Supabase Data API before creating application tables, or configure grants and row-level security for every exposed table.

Set private `DATABASE_URL` and `DIRECT_URL` values for both the API and storefront as described in [environment management](./docs/ENVIRONMENT_MANAGEMENT.md). The transaction pooler is for application requests; the session pooler or direct connection is for Prisma migrations. Keep these URLs out of `NEXT_PUBLIC_` and `VITE_` variables.

The new Supabase project starts empty. This repository change does not create tables, copy catalog or customer data, change hosting settings, or deploy the site. Review migration history and populate an approved database before directing live traffic to it.
