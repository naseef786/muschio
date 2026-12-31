"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { ProductCard, type ProductCardProps } from "./product-card";
import {
  CatalogFilterBottomSheet,
  type CatalogAvailabilityFilter,
  type CatalogBrandTypeOption,
  type CatalogFilterOption,
  type CatalogSortOption,
} from "./CatalogFilterBottomSheet";
import {
  buildCollectionHref,
  countActiveCollectionFilters,
  hasActiveCollectionFilters,
  type CollectionBrandOption,
  type CollectionProductFilters,
  type CollectionSortOption,
} from "../lib/collection-filters";
import { Link } from "../navigation";

const COLLECTION_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "curated", labelEn: "Recommended", labelAr: "موصى به" },
  { value: "price-asc", labelEn: "Price: Low to High", labelAr: "السعر: الأقل أولاً" },
  { value: "price-desc", labelEn: "Price: High to Low", labelAr: "السعر: الأعلى أولاً" },
  { value: "name", labelEn: "Alphabetically, A–Z", labelAr: "الاسم: أ–ي" },
];

interface CollectionProductsExplorerProps {
  locale: "en" | "ar";
  basePath: string;
  collectionName: string;
  filters: CollectionProductFilters;
  pageSize: number;
  total: number;
  totalUnfiltered: number;
  products: ProductCardProps[];
  brands: CollectionBrandOption[];
  brandTypes: CatalogBrandTypeOption[];
  families: CatalogFilterOption[];
  inStockCount: number;
  outOfStockCount: number;
  highestPrice: number;
}

export function CollectionProductsExplorer({
  locale,
  basePath,
  collectionName,
  filters,
  pageSize,
  total,
  totalUnfiltered,
  products,
  brands,
  brandTypes,
  families,
  inStockCount,
  outOfStockCount,
  highestPrice,
}: CollectionProductsExplorerProps) {
  const ar = locale === "ar";
  const c = (en: string, arabic: string) => (ar ? arabic : en);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [searchInput, setSearchInput] = useState(filters.q);
  const [priceInput, setPriceInput] = useState({
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
  });
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const priceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestFilters = useRef(filters);

  useEffect(() => {
    latestFilters.current = filters;
  }, [filters]);

  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);

  useEffect(() => {
    clearTimeout(priceTimer.current);
    setPriceInput({ minPrice: filters.minPrice, maxPrice: filters.maxPrice });
    return () => clearTimeout(priceTimer.current);
  }, [filters.minPrice, filters.maxPrice]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const updateFilters = (patch: Partial<CollectionProductFilters>, replace = false) => {
    const next: CollectionProductFilters = {
      ...latestFilters.current,
      ...patch,
      page: patch.page ?? 1,
    };
    const nextHref = buildCollectionHref(basePath, next);
    const currHref = buildCollectionHref(basePath, latestFilters.current);
    if (nextHref === currHref) return;
    latestFilters.current = next;
    startTransition(() => {
      const fullHref = `/${locale}${nextHref}`;
      if (replace) router.replace(fullHref, { scroll: false });
      else router.push(fullHref, { scroll: false });
    });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      updateFilters({ q: value.trim() }, true);
    }, 280);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearTimeout(searchTimer.current);
    updateFilters({ q: searchInput.trim() }, true);
  };

  const handlePriceChange = (key: "minPrice" | "maxPrice", value: string) => {
    if (!/^\d{0,8}(\.\d{0,2})?$/.test(value)) return;
    const next = { ...priceInput, [key]: value };
    setPriceInput(next);
    clearTimeout(priceTimer.current);
    priceTimer.current = setTimeout(() => {
      updateFilters(
        {
          minPrice: /^\d+(\.\d{1,2})?$/.test(next.minPrice) ? next.minPrice : "",
          maxPrice: /^\d+(\.\d{1,2})?$/.test(next.maxPrice) ? next.maxPrice : "",
        },
        true,
      );
    }, 350);
  };

  const clearAll = () => {
    clearTimeout(searchTimer.current);
    clearTimeout(priceTimer.current);
    setSearchInput("");
    setPriceInput({ minPrice: "", maxPrice: "" });
    updateFilters({
      q: "",
      brand: "",
      brandType: "",
      family: "",
      availability: "all",
      minPrice: "",
      maxPrice: "",
      sort: "curated",
      page: 1,
    });
  };

  const activeFilterCount = countActiveCollectionFilters(filters);
  const hasAnyActive = hasActiveCollectionFilters(filters);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const activeBrand = brands.find((b) => b.slug === filters.brand);
  const activeFamily = families.find((f) => f.slug === filters.family);

  return (
    <div className="space-y-5">
      {/* Search, Filter & Sort Toolbar */}
      <div
        data-testid="collection-filter-toolbar"
        className="space-y-3 rounded-xl border border-luxury-border bg-luxury-surface p-3.5 sm:p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* Search within collection */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-luxury-muted"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={c(`Search in ${collectionName}…`, `ابحث داخل ${collectionName}…`)}
              aria-label={c(`Search in ${collectionName}`, `ابحث داخل ${collectionName}`)}
              data-testid="collection-search-input"
              className="w-full min-h-[42px] rounded-full border border-luxury-borderBold bg-luxury-canvas ps-10 pe-10 py-2 text-sm text-luxury-text placeholder:text-luxury-muted focus:border-luxury-text focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  clearTimeout(searchTimer.current);
                  updateFilters({ q: "" }, true);
                }}
                aria-label={c("Clear search", "مسح البحث")}
                className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-luxury-muted hover:text-luxury-text"
              >
                <X size={15} />
              </button>
            )}
          </form>

          {/* Filter & Sort Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              data-testid="collection-filter-button"
              className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-full border border-luxury-borderBold bg-luxury-canvas px-4 py-2 text-xs sm:text-sm font-medium text-luxury-text hover:border-luxury-text transition-colors"
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>{c("Filters", "التصفية")}</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-luxury-text px-1.5 text-[11px] font-semibold text-luxury-canvas">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div className="relative flex-1 sm:flex-none">
              <ArrowUpDown
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-luxury-muted"
              />
              <select
                value={filters.sort}
                onChange={(e) =>
                  updateFilters({ sort: e.target.value as CollectionSortOption })
                }
                aria-label={c("Sort fragrances", "ترتيب العطور")}
                data-testid="collection-sort-select"
                className="w-full sm:w-auto min-h-[42px] appearance-none rounded-full border border-luxury-borderBold bg-luxury-canvas ps-9 pe-8 py-2 text-xs sm:text-sm font-medium text-luxury-text hover:border-luxury-text focus:border-luxury-text focus:outline-none cursor-pointer"
              >
                {COLLECTION_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {ar ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Horizontal Brand Filter Bar when collection spans multiple brands */}
        {brands.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => updateFilters({ brand: "" })}
              className={`shrink-0 min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !filters.brand
                  ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                  : "border-luxury-borderBold bg-luxury-canvas text-luxury-text hover:border-luxury-text"
              }`}
            >
              {c("All Brands", "جميع الماركات")}
            </button>
            {brands.map((b) => {
              const selected = filters.brand === b.slug;
              return (
                <button
                  key={b.slug}
                  type="button"
                  onClick={() => updateFilters({ brand: selected ? "" : b.slug })}
                  data-testid={`collection-brand-chip-${b.slug}`}
                  className={`shrink-0 min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                      : "border-luxury-borderBold bg-luxury-canvas text-luxury-text hover:border-luxury-text"
                  }`}
                >
                  {b.name} ({b.count})
                </button>
              );
            })}
          </div>
        )}

        {/* Active Filter Chips & Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-luxury-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <span data-testid="collection-result-count">
              {hasAnyActive
                ? c(
                    `Showing ${total} of ${totalUnfiltered} fragrances`,
                    `عرض ${total} من أصل ${totalUnfiltered} عطر`,
                  )
                : c(`${totalUnfiltered} fragrances`, `${totalUnfiltered} عطر`)}
            </span>

            {filters.q && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  updateFilters({ q: "" });
                }}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>“{filters.q}”</span>
                <X size={11} />
              </button>
            )}
            {activeBrand && (
              <button
                type="button"
                onClick={() => updateFilters({ brand: "" })}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>{activeBrand.name}</span>
                <X size={11} />
              </button>
            )}
            {filters.brandType && (
              <button
                type="button"
                onClick={() => updateFilters({ brandType: "" })}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>
                  {filters.brandType === "NICHE"
                    ? c("Niche", "نيش")
                    : c("Designer", "مصممين")}
                </span>
                <X size={11} />
              </button>
            )}
            {activeFamily && (
              <button
                type="button"
                onClick={() => updateFilters({ family: "" })}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>{ar ? activeFamily.nameAr || activeFamily.nameEn : activeFamily.nameEn}</span>
                <X size={11} />
              </button>
            )}
            {filters.availability !== "all" && (
              <button
                type="button"
                onClick={() => updateFilters({ availability: "all" })}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>
                  {filters.availability === "in_stock"
                    ? c("In Stock", "متوفر")
                    : c("Out of Stock", "نفذت الكمية")}
                </span>
                <X size={11} />
              </button>
            )}
            {(filters.minPrice || filters.maxPrice) && (
              <button
                type="button"
                onClick={() => updateFilters({ minPrice: "", maxPrice: "" })}
                className="inline-flex items-center gap-1 rounded-full bg-luxury-surface2 px-2.5 py-1 text-[11px] text-luxury-text"
              >
                <span>
                  {filters.minPrice ? `AED ${filters.minPrice}` : "AED 0"} –{" "}
                  {filters.maxPrice ? `AED ${filters.maxPrice}` : c("Any", "الكل")}
                </span>
                <X size={11} />
              </button>
            )}
          </div>

          {hasAnyActive && (
            <button
              type="button"
              onClick={clearAll}
              data-testid="collection-clear-filters"
              className="inline-flex items-center gap-1 font-medium text-luxury-text underline underline-offset-4 hover:opacity-80"
            >
              <RotateCcw size={12} />
              <span>{c("Clear all", "مسح الكل")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Grid or Empty State */}
      <div className={pending ? "opacity-60 transition-opacity" : "transition-opacity"}>
        {products.length === 0 ? (
          <div
            data-testid="collection-empty-results"
            className="rounded-xl border border-luxury-border bg-luxury-surface px-6 py-14 text-center space-y-4"
          >
            <p className="font-serif text-xl text-luxury-text">
              {c("No matching fragrances in this collection", "لا توجد عطور مطابقة في هذه المجموعة")}
            </p>
            <p className="text-sm text-luxury-muted">
              {c(
                "Try a different search word or clear your filters to see all linked items.",
                "جرّب كلمة بحث مختلفة أو امسح عوامل التصفية لعرض جميع العطور.",
              )}
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-luxury-text bg-luxury-text px-6 py-2 text-xs font-medium text-luxury-canvas hover:opacity-90 transition-opacity"
            >
              <RotateCcw size={14} />
              <span>{c("Clear Filters", "مسح التصفية")}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
            {products.map((product) => (
              <ProductCard key={product.slug} {...product} locale={locale} />
            ))}
          </div>
        )}
      </div>

      {/* Pagination preserving active search & filters */}
      {total > 0 && pages > 1 && (
        <nav
          aria-label={c("Collection pages", "صفحات المجموعة")}
          className="mt-8 flex flex-wrap items-center justify-between gap-4"
        >
          {filters.page > 1 ? (
            <Link
              className="underline underline-offset-4 text-sm"
              href={buildCollectionHref(basePath, { ...filters, page: filters.page - 1 })}
            >
              {c("Previous", "السابق")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-luxury-muted">
            {c(`Page ${filters.page} of ${pages}`, `صفحة ${filters.page} من ${pages}`)}
          </span>
          {filters.page < pages ? (
            <Link
              className="underline underline-offset-4 text-sm"
              href={buildCollectionHref(basePath, { ...filters, page: filters.page + 1 })}
            >
              {c("Next", "التالي")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}

      {/* Reused Filter Bottom Sheet / Drawer */}
      <CatalogFilterBottomSheet
        showOnDesktop={true}
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        locale={locale}
        activeCount={activeFilterCount}
        resultCount={total}
        sort={filters.sort}
        onSortChange={(val) => updateFilters({ sort: val as CollectionSortOption })}
        sortOptions={COLLECTION_SORT_OPTIONS}
        availability={filters.availability}
        onAvailabilityChange={(val: CatalogAvailabilityFilter) =>
          updateFilters({ availability: val })
        }
        inStockCount={inStockCount}
        outOfStockCount={outOfStockCount}
        minPrice={priceInput.minPrice}
        maxPrice={priceInput.maxPrice}
        onMinPriceChange={(val) => handlePriceChange("minPrice", val)}
        onMaxPriceChange={(val) => handlePriceChange("maxPrice", val)}
        highestPrice={highestPrice}
        brandType={filters.brandType || null}
        onBrandTypeChange={(val) =>
          updateFilters({
            brandType: val === "NICHE" || val === "DESIGNER" ? val : "",
          })
        }
        brandTypeOptions={brandTypes}
        families={families}
        selectedFamily={filters.family}
        onFamilyChange={(slug) => updateFilters({ family: slug })}
        onClearAll={clearAll}
      />
    </div>
  );
}
