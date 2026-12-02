# MUSCHIO — Admin Storefront Settings Guide

**Access Path:** Admin Panel → **Settings** → **Storefront Design System & Pages**  
**Required Role:** `SUPER_ADMIN` (`ORDER_MANAGER` and lower roles receive `403 FORBIDDEN` on write/publish actions).

## 1. Draft vs Published Workflow (Safe Editing)

- **Save Draft:** Persists edits strictly to the Draft slot in `BusinessEvent` (`STOREFRONT_DESIGN_DRAFT`) without changing what shoppers see on `/en` or `/ar`. Use **Live Preview (Draft)** with the Mobile / Tablet / Desktop toggles to inspect proportions before going live.
- **Publish Live:** Validates the full schema on the API server, records a timestamped snapshot in **Publishing & History**, updates live configuration immediately, and triggers Next.js layout cache revalidation across `/en` and `/ar` (no redeployment required).
- **Reset Defaults:** Restores the factory baseline (`1:1` `contain` product cards, compact `"Curated Picks"` carousel, list-mode `name_only` Brand Directory, mobile swipe PDP gallery, clean brand-only footer) and publishes immediately.
- **Rollback Version:** Open **Publishing & History** to restore any previous published snapshot with one click.

## 2. Settings Reference by Tab

### Tab 1: Design System — Collection Templates & Cards
Controls global collection slider/grid sections across Homepage, Shop, House pages, and Wishlist:
- **Layout:** `Carousel` (default) or `Grid`
- **Header Style:** `Compact` (default single-row title + View All) or `Editorial`
- **Title Size & Weight:** `sm` / `md` (default) / `lg`; `normal` / `medium` (default) / `semibold`
- **Product Image Ratio & Fit:** `1/1` (default) / `4/5` / `3/4`; `contain` (default, preserves bottle aspect without cropping) / `cover`
- **Card Size & Max Title Lines:** `compact` (default) / `standard` / `spacious`; `1`, `2` (default), or `3` lines
- **Cards Visible by Breakpoint:** Small Mobile (`2`), Mobile (`2.5`), Tablet (`3`), Desktop (`5`), Mobile Grid Cols (`2`)
- **View All Controls:** `Show View All` toggle, Position (`Same Row End` default / `Below`), bilingual EN/AR labels
- **Optional Chrome Toggles:** `Collection Filters` (on), `Wishlist Icon` (on), `Brand Name` (on), `Bottle Size` (on), `Discount Badge` (on), `Desktop Arrows` (on); off by default: `Show Eyebrow`, `Show Description`, `Card Borders`, `Card Shadows`, `Mobile Arrows`, `Carousel Dots`, `Autoplay`.

### Tab 2: Pages — Brand Directory
Controls `/en/brands` and `/ar/brands`:
- **Headings & Copy:** Bilingual EN/AR heading (`Explore the Houses` / `استكشف دور العطور`), optional subtitle & description
- **Layout Mode:** `List` (default) or `Grid`
- **Display Mode:** `Name Only` (default), `Logo + Name`, `Image + Name`, `Logo Only`, `Image Only`
- **Sorting & Navigation:** `A–Z` (default), `Z–A`, `Custom`; `Search Bar`, `A–Z Filters`, `Brand Count`, `A–Z Grouping`
- **Visual Options:** `Logo Size` (`sm`/`md`/`lg`), `Image Aspect` (`1/1`/`4/3`/`16/9`), `Name Alignment`, `Mobile`/`Tablet`/`Desktop` grid columns, `Show Logo`, `Show Image`, `Show Descriptions`, `Show Country`, `Show Type`, `Card Borders`.

### Tab 3: Pages — Product Image Gallery
Controls mobile & desktop gallery on `/product/[slug]`:
- `Mobile Swipe Carousel` (enabled by default), `Show Thumbnails` (on), `Thumbnail Position` (`bottom`/`side`), `Pagination Dots` (on for `>1` image; automatically hidden for single-image products), `Image Fit` (`contain`/`cover`), `Aspect Ratio` (`4/5`/`1/1`/`3/4`), `Zoom` (on), `Nav Controls` (on).

### Tab 4: Navigation & Footer
- `Show Brand Country Suffix in Footer`: disabled by default so Footer brand links show clean house names (`Amouage`, `Burberry`); enable to append `(<country>)` when present.

### Tab 5: Publishing & History
- Inspect timestamped `Published` snapshots and click **Restore** on any entry to roll back live configuration safely.

## 3. Per-Collection Overrides & Global Inheritance

1. Open Admin Panel → **Collections** → Create or Edit a collection.
2. In the **Storefront Presentation** section of the Collection Modal:
   - Leave **Use Global Template** selected to automatically inherit all global Design System settings.
   - Switch to **Customize Collection Design** to override specific fields (e.g., `imageRatio: "4/5"`, `desktopCards`, `showOnHomepage`, `homepageOrder`, or custom safe `viewAllHref`).
   - Click **Reset to Global Template** at any time to delete the override (`overrideEnabled: false`) and immediately resume global template inheritance.
