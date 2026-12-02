# MUSCHIO — UI/UX & Architecture Implementation Report

## 1. Overview of Implemented Architecture

A centralized **Storefront Design System** (`StorefrontDesignConfig`) now governs collection layouts, product cards, brand directory presentation, PDP image galleries, and footer brand suffix visibility from a single validated configuration contract (`packages/types/src/design.ts`).

### Configuration Flow

1. **Contract (`packages/types/src/design.ts`)**: Defines Zod schemas (`StorefrontDesignConfigSchema`, `CollectionTemplateConfigSchema`, `BrandDirectoryConfigSchema`, `ProductGalleryConfigSchema`, `FooterDesignConfigSchema`, `CollectionOverrideEntrySchema`, `SafeDestinationUrlSchema`) and `resolveCollectionTemplate(globalTemplate, override)`.
2. **Authoritative Backend (`apps/api/src/services/settings.service.ts`)**:
   - `getPublishedDesignConfig()`, `getDesignConfigState()`, `saveDesignDraft()`, `publishDesignConfig()`, `resetDesignConfig()`, `rollbackDesignConfig()`, `setCollectionOverride()`, and `resolveCollectionTemplateFor()`.
   - Rejects malformed inputs (`400 INVALID_DESIGN_CONFIG` / `INVALID_COLLECTION_OVERRIDE`), persists version history in `BusinessEvent`, records `AuditLog`, and revalidates Next.js `/en` and `/ar` layouts on publish/reset/rollback/override changes.
3. **API & RBAC (`apps/storefront/src/app/api/v1/[...route]/route.ts`, `apps/api/src/routes/index.ts`, `apps/storefront/src/lib/admin-rbac.ts`)**:
   - Public read: `GET /api/v1/design-config`
   - `SUPER_ADMIN` only (`401`/`403` enforced): `GET /api/v1/admin/design-config`, `PUT /api/v1/admin/design-config/draft`, `POST /api/v1/admin/design-config/publish`, `POST /api/v1/admin/design-config/reset`, `POST /api/v1/admin/design-config/rollback`, `PATCH`/`POST /api/v1/admin/collections/:id/design`.

## 2. Storefront Component & Page Changes

- **Product Details Page (`apps/storefront/src/components/product-experience.tsx`, `delivery-panel.tsx`, `ProductImageGallery.tsx`)**:
  - Removed `Maison & Perfumer Details`, `Rituals & Warm-Climate Wear`, and `White-Glove Delivery Details`.
  - Retained exact 3 accordions in order: `Description`, `Olfactory Notes & Architecture`, `Complimentary Delivery & Returns`.
  - Implemented `ProductImageGallery` with mobile CSS `snap-x snap-mandatory`, `IntersectionObserver` slide sync with thumbnail strip, RTL `dir="rtl"` compatibility, auto-hidden dots for single-image products (`images.length <= 1`), modal zoom, optional arrows, and automatic `/product-placeholder.svg` fallback on broken image loads.
- **Footer (`apps/storefront/src/components/footer.tsx`, `apps/storefront/src/app/[locale]/layout.tsx`)**:
  - Removed `(COUNTRY)` suffix from footer brand links by default (`footerDesign.showBrandCountry = false`); toggling `showBrandCountry` on displays `(COUNTRY)` where populated.
- **Brand Directory (`apps/storefront/src/components/BrandDirectory.tsx`, `apps/storefront/src/app/[locale]/brands/page.tsx`)**:
  - Default mode: `layout: "list"`, `displayMode: "name_only"`, `sortOrder: "az"`, `showSearch: true`, `showAlphabetFilter: true`, `showBrandCount: true`.
  - Supports all 5 modes (`name_only`, `logo_and_name`, `image_and_name`, `logo_only`, `image_only`), A–Z filtering and grouping, and automatic text fallback if a brand logo or image fails to load.
- **Collections & Product Cards (`apps/storefront/src/components/collection-slider.tsx`, `product-card.tsx`, `apps/storefront/src/app/globals.css`, `apps/storefront/src/app/[locale]/page.tsx`, `wishlist/page.tsx`)**:
  - Global template defaults: `headerStyle: "compact"`, `showEyebrow: false`, `showDescription: false`, `showViewAll: true`, `viewAllPosition: "right"`, `imageRatio: "1/1"`, `imageFit: "contain"`, `nameMaxLines: 2`, `smallMobileCards: 2`, `standardMobileCards: 2.5`, `tabletCards: 3`, `desktopCards: 5`, `mobileGridColumns: 2`, `cardSize: "compact"`.
  - Default initial homepage slider title changed cleanly to `"Curated Picks"`.
  - CSS-variable driven carousel card widths (`.muschio-carousel-card` in `globals.css`) and explicit Tailwind desktop column lookup classes (`DESKTOP_GRID_CLASSES`) prevent dynamic utility purging.
  - Per-collection overrides inherit every unspecified field from `collectionTemplate` via `resolveCollectionTemplate()` and revert cleanly on reset.

## 3. Admin Panel Additions

- **`apps/admin/src/components/StorefrontDesignStudio.tsx` & `apps/admin/src/App.tsx`**: Integrated inside `Settings` tab with 5 focused sections, Draft vs Published status badge, Live Responsive Preview toggle (Mobile / Tablet / Desktop), Save Draft, Publish Live, Reset Defaults, and Version History rollback. Stabilized hook refs (`authTokenHeader`, `onPublishedConfigChange` ref) to prevent redundant refetch cycles.
- **`apps/admin/src/components/CollectionModal.tsx`**: Added explicit `Use Global Template` vs `Customize Collection Design` toggle and `Reset to Global Template` action inside per-collection create/edit modals.

## 4. Key Files Created or Modified

- **New Files**: `packages/types/src/design.ts`, `apps/api/test/storefront-design-config.spec.ts`, `apps/api/test/stripe-lifecycle-mocked.spec.ts`, `apps/storefront/src/components/ProductImageGallery.tsx`, `apps/storefront/src/components/BrandDirectory.tsx`, `apps/storefront/src/context/storefront-design-context.tsx`, `apps/admin/src/components/StorefrontDesignStudio.tsx`.
- **Modified Core Files**: `packages/types/src/index.ts`, `apps/api/src/services/settings.service.ts`, `apps/api/src/services/checkout.service.ts`, `apps/api/src/routes/index.ts`, `apps/storefront/src/app/api/v1/[...route]/route.ts`, `apps/storefront/src/lib/admin-rbac.ts`, `apps/storefront/src/lib/api.ts`, `apps/storefront/src/app/globals.css`, `apps/storefront/src/app/[locale]/layout.tsx`, `apps/storefront/src/app/[locale]/page.tsx`, `apps/storefront/src/app/[locale]/brands/page.tsx`, `apps/storefront/src/app/[locale]/wishlist/page.tsx`, `apps/storefront/src/app/[locale]/checkout/page.tsx`, `apps/storefront/src/components/product-experience.tsx`, `apps/storefront/src/components/product-card.tsx`, `apps/storefront/src/components/collection-slider.tsx`, `apps/storefront/src/components/footer.tsx`, `apps/admin/src/components/CollectionModal.tsx`, `apps/admin/src/App.tsx`.
