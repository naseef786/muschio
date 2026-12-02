# MUSCHIO — Responsive & Cross-Viewport Verification Report

**Test Environment:** Freshly compiled Next.js 15.5.29 production server (`http://127.0.0.1:3000`) tested with headless Chromium (`Playwright`) at mobile touch emulation (`hasTouch: true, isMobile: true`) and desktop viewports.  
**Important Scope Disclosure:** Viewport measurements and touch assertions were executed in headless Chromium emulation; WebKit (`webkit-2388`) binary is not installed on this Windows host, and physical iOS/Android hardware devices were not connected. Therefore, Safari/iOS WebKit rendering and physical touch feel remain inferred from standard CSS (`overflow-x-hidden`, `snap-x snap-mandatory`, `-webkit-overflow-scrolling: touch`) until tested on physical mobile devices.

## 1. 12-Width Horizontal Overflow Matrix (`/en` Storefront, Chromium)

Observed verbatim from `pw_master_ui_e2e.mjs` (`task-4478`, `runId: 8c2ea0`):

| Width (px) | `documentElement.scrollWidth` | `window.innerWidth` | Horizontal Overflow | Result |
| :--- | :--- | :--- | :--- | :--- |
| **320** | `320` | `320` | `false` | **PASS** |
| **360** | `360` | `360` | `false` | **PASS** |
| **375** | `375` | `375` | `false` | **PASS** |
| **390** | `390` | `390` | `false` | **PASS** |
| **414** | `414` | `414` | `false` | **PASS** |
| **430** | `430` | `430` | `false` | **PASS** |
| **768** | `768` | `768` | `false` | **PASS** |
| **820** | `820` | `820` | `false` | **PASS** |
| **1024** | `1024` | `1024` | `false` | **PASS** |
| **1280** | `1280` | `1280` | `false` | **PASS** |
| **1440** | `1440` | `1440` | `false` | **PASS** |
| **1920** | `1920` | `1920` | `false` | **PASS** |

## 2. Mobile Component Density & Layout Proportions (`390x844`)

- **Homepage Carousel (`Curated Picks`):**
  - Header layout: `sameRow: true` (`Curated Picks` at start, `View All ->` at end).
  - Card dimensions: `firstCardWidth: 136px`, `visibleCardsAt390: 2.87` (`>= 2` full cards + peeking next card, matching the `2–2.5` compact mobile carousel target).
  - Visual screenshot inspection (`mobile_product_carousel.png`): Clean `1:1` light frames with `object-contain` bottle preservation, 2-line title budget, brand + bottle size + price readable, zero overlap with horizontal swipe track.
- **Shop Listing Grid (`/en/shop`):**
  - First 4 cards rendered in a `2`-column mobile grid (`sameFirstRow: true`, `ratio: "1/1"`, `overflow: false`).
  - Visual screenshot inspection (`mobile_product_listing_grid.png`): Crisp 2-up columns with accessible Filter/Sort touch bars and zero clipped card metadata.
- **PDP Swipe Gallery (`/en/product/...` & `/ar/product/...`):**
  - Single-image product: pagination dots hidden (`singleImageDotsHidden: true`), `overflow: false`, exact 3 accordions (`DESCRIPTION`, `OLFACTORY NOTES & ARCHITECTURE`, `COMPLIMENTARY DELIVERY & RETURNS`).
  - Multi-image 3-slide product (`task-4583`, `runId: 21570e`): `slideCount: 3`, `dotCount: 3`, thumbnail click activates slide (`thumb1Active: "true"`), broken slide #2 falls back to `/product-placeholder.svg`, Arabic `/ar/product/...` renders `dir="rtl"` with `arPdpOverflow: false` (`pdp_gallery_multi_swipe.png`, `ar_rtl_pdp_gallery.png`).
- **Footer & Brand Directory (`390x844`):**
  - Footer brand links cleanly omit `(COUNTRY)` by default (`mobile_footer.png`).
  - Brand Directory defaults to compact `list` / `name_only` (`imgCount: 0`, A–Z filter bar, search input) and switches cleanly to `grid` (`brand_dir_grid_mode.png`).

## 3. Non-Blocking Engine Limitation Recorded

- **Headless WebKit Check:** `pw.webkit.launch()` returned `Executable doesn't exist at ...\ms-playwright\webkit-2388\Playwright.exe` (`tested: false` — WebKit browser binary not installed locally).
