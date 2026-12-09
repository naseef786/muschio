"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpDown, Check, ChevronDown, Clock, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useRouter } from "../../../navigation";
import { muschioApi } from "../../../lib/api";
import { customerCopy } from "../../../lib/customer-copy";
import {
  deleteRecentSearch,
  purgeRecentSearches,
  pushRecentSearch,
  readRecentSearches,
  subscribeRecentSearches,
} from "../../../lib/recent-searches";
import {
  CatalogFilterBottomSheet,
  type CatalogAvailabilityFilter,
  type CatalogSortOption,
} from "../../../components/CatalogFilterBottomSheet";
import { ProductCard } from "../../../components/product-card";
import { ProductGridSkeleton } from "../../../components/skeletons";

export type SearchResult = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  brandName: string;
  brandType?: string;
  concentration: string;
  price: number;
  compareAtPrice?: number | null;
  image: string;
  secondaryImage?: string;
  images?: string[];
  inStock?: boolean;
  scentFamily?: string;
  scentFamilySlug?: string;
  topAccords: string[];
  prominentNotes: string[];
  variants?: Array<{
    id: string;
    sku: string;
    volume: string;
    volumeMl: number;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    isSampleVial: boolean;
  }>;
};

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "curated", labelEn: "Recommended", labelAr: "موصى به" },
  { value: "name", labelEn: "Alphabetically, A–Z", labelAr: "أبجدياً: أ–ي" },
  { value: "price-low", labelEn: "Price: Low to High", labelAr: "السعر: من الأقل للأعلى" },
  { value: "price-high", labelEn: "Price: High to Low", labelAr: "السعر: من الأعلى للأقل" },
];

const POPULAR_NOTES = [
  { en: "Oud", ar: "عود" },
  { en: "Amber", ar: "عنبر" },
  { en: "Vanilla", ar: "فانيليا" },
  { en: "Rose", ar: "ورد" },
  { en: "Saffron", ar: "زعفران" },
  { en: "Musk", ar: "مسك" },
];

export function SearchPageClient({
  locale,
  initialQuery,
  initialFamilies,
  initialPopular = [],
  trendingBrands = [],
}: {
  locale: "en" | "ar";
  initialQuery: string;
  initialFamilies: Array<{ slug: string; nameEn: string; nameAr: string }>;
  initialPopular?: SearchResult[];
  trendingBrands?: Array<{ slug: string; name: string }>;
}) {
  const isAr = locale === "ar";
  const router = useRouter();
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [query, setQuery] = useState(initialQuery);
  const [family, setFamily] = useState("");
  const [brandType, setBrandType] = useState<string | null>(null);
  const [availability, setAvailability] = useState<CatalogAvailabilityFilter>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("curated");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(Boolean(initialQuery.trim()));
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);

  useEffect(() => {
    setRecentSearches(readRecentSearches());
    return subscribeRecentSearches(setRecentSearches);
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setResults([]);
      setLoading(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      muschioApi
        .searchCatalog(clean, { limit: 48 })
        .then((items) => {
          if (!active) return;
          setResults(items as SearchResult[]);
          if (clean.length >= 2 && items.length > 0) {
            setRecentSearches(pushRecentSearch(clean));
          }
        })
        .catch(() => {
          if (active) setResults([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const hasQuery = query.trim().length > 0;
  const activeDataset = hasQuery ? results : initialPopular;

  const { highestPrice, inStockCount, outOfStockCount } = useMemo(() => {
    let maxP = 0;
    let inStock = 0;
    let outStock = 0;
    for (const item of activeDataset) {
      const price = Number(item.price || 0);
      if (price > maxP) maxP = price;
      if (item.inStock === false) outStock += 1;
      else inStock += 1;
    }
    return {
      highestPrice: maxP,
      inStockCount: inStock,
      outOfStockCount: outStock,
    };
  }, [activeDataset]);

  const filteredAndSortedResults = useMemo(() => {
    const minVal = minPrice.trim() ? Number(minPrice) : null;
    const maxVal = maxPrice.trim() ? Number(maxPrice) : null;

    const filtered = activeDataset.filter((item) => {
      if (family && item.scentFamilySlug !== family && item.scentFamily !== family) {
        return false;
      }
      if (brandType && item.brandType && item.brandType !== brandType) {
        return false;
      }
      if (availability === "in_stock" && item.inStock === false) {
        return false;
      }
      if (availability === "out_of_stock" && item.inStock !== false) {
        return false;
      }
      const price = Number(item.price || 0);
      if (minVal !== null && Number.isFinite(minVal) && price < minVal) {
        return false;
      }
      if (maxVal !== null && Number.isFinite(maxVal) && price > maxVal) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sort === "price-low") return sorted.sort((a, b) => a.price - b.price);
    if (sort === "price-high") return sorted.sort((a, b) => b.price - a.price);
    if (sort === "name") return sorted.sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    return sorted;
  }, [activeDataset, family, brandType, availability, minPrice, maxPrice, sort]);

  const activeFilterCount =
    (family ? 1 : 0) +
    (brandType ? 1 : 0) +
    (availability !== "all" ? 1 : 0) +
    (minPrice.trim() || maxPrice.trim() ? 1 : 0) +
    (sort !== "curated" ? 1 : 0);

  const clearFiltersOnly = () => {
    setFamily("");
    setBrandType(null);
    setAvailability("all");
    setMinPrice("");
    setMaxPrice("");
    setSort("curated");
  };

  const applySearchTerm = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setQuery(clean);
    setRecentSearches(pushRecentSearch(clean));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim().length >= 2) {
      setRecentSearches(pushRecentSearch(query.trim()));
    }
  };

  const renderProductCard = (item: SearchResult) => (
    <div
      key={item.id || item.slug}
      onClick={() => {
        if (query.trim().length >= 2) {
          setRecentSearches(pushRecentSearch(query.trim()));
        }
      }}
    >
      <ProductCard
        locale={locale}
        slug={item.slug}
        nameEn={item.nameEn}
        nameAr={item.nameAr}
        brand={item.brandName}
        brandType={item.brandType}
        concentration={item.concentration}
        price={item.price}
        compareAtPrice={item.compareAtPrice}
        image={item.image || "/product-placeholder.svg"}
        secondaryImage={item.secondaryImage}
        images={item.images}
        variants={item.variants}
      />
    </div>
  );

  return (
    <section
      className="mx-auto max-w-[1440px] min-h-[70vh] px-4 pt-3 pb-8 sm:px-6 sm:py-8 lg:px-10"
      dir={isAr ? "rtl" : "ltr"}
    >
      {/* Compact Talabat-style Search Header */}
      <div className="mb-3.5 flex flex-col gap-3 sm:mb-6">
        <div className="hidden items-baseline justify-between gap-3 sm:flex">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-luxury-text sm:text-3xl">
            {c("Search", "البحث")}
          </h1>
          <span className="text-xs text-luxury-muted">
            {hasQuery
              ? `${filteredAndSortedResults.length} ${c(filteredAndSortedResults.length === 1 ? "item" : "items", "منتج")}`
              : c("Popular & Recent", "الأكثر بحثاً وحديثاً")}
          </span>
        </div>

        <h1 className="sr-only sm:hidden">{c("Search Fragrances", "البحث عن العطور")}</h1>

        <form onSubmit={handleSubmit} className="flex w-full items-center gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={c("Go back", "رجوع")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-luxury-borderBold bg-luxury-surface text-luxury-text sm:hidden"
          >
            <ArrowLeft size={18} className="rtl:rotate-180" />
          </button>

          <div className="relative flex-1">
            <Search
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-luxury-muted"
            />
            <input
              autoFocus
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={c("Search perfume, brand, or note", "ابحث باسم العطر أو الدار أو النوتة")}
              className="min-h-11 w-full rounded-full border border-luxury-borderBold bg-luxury-surface ps-10 pe-10 text-sm text-luxury-text placeholder:text-luxury-muted transition-colors focus:border-luxury-text focus:outline-none sm:min-h-12 sm:rounded-2xl sm:ps-11 sm:text-base"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={c("Clear search", "مسح البحث")}
                className="absolute end-2.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-luxury-muted hover:bg-luxury-surface2 hover:text-luxury-text"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Talabat-style Mobile Horizontal Filter & Sort Pill Strip */}
      <div className="no-scrollbar -mx-4 mb-4 flex items-center gap-2 overflow-x-auto border-b border-luxury-border/70 px-4 pb-3 md:hidden">
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            activeFilterCount > 0
              ? "border-luxury-text bg-luxury-text text-luxury-canvas"
              : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
          }`}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>{c("Filter", "تصفية")}</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-luxury-canvas px-1 text-[10px] font-bold text-luxury-text">
              {activeFilterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileSortOpen(true)}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            sort !== "curated"
              ? "border-luxury-text bg-luxury-text text-luxury-canvas"
              : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
          }`}
        >
          <ArrowUpDown size={13} aria-hidden="true" />
          <span>{c("Sort by", "ترتيب")}</span>
          <ChevronDown size={13} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (maxPrice === "500" && !minPrice) {
              setMaxPrice("");
            } else {
              setMinPrice("");
              setMaxPrice("500");
            }
          }}
          className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            maxPrice === "500" && !minPrice
              ? "border-luxury-text bg-luxury-text text-luxury-canvas"
              : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
          }`}
        >
          {c("Under 500 AED", "أقل من ٥٠٠ د.إ")}
        </button>

        <button
          type="button"
          onClick={() => setAvailability(availability === "in_stock" ? "all" : "in_stock")}
          className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            availability === "in_stock"
              ? "border-luxury-text bg-luxury-text text-luxury-canvas"
              : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
          }`}
        >
          {c("In stock", "متوفر")}
        </button>

        <button
          type="button"
          onClick={() => setBrandType(brandType === "NICHE" ? null : "NICHE")}
          className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            brandType === "NICHE"
              ? "border-luxury-text bg-luxury-text text-luxury-canvas"
              : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
          }`}
        >
          {c("Niche", "نيش")}
        </button>

        {initialFamilies.slice(0, 5).map((fam) => {
          const active = family === fam.slug;
          return (
            <button
              key={fam.slug}
              type="button"
              onClick={() => setFamily(active ? "" : fam.slug)}
              className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                  : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
              }`}
            >
              {isAr ? fam.nameAr : fam.nameEn}
            </button>
          );
        })}
      </div>

      {/* Desktop Filter & Sort Row */}
      <div className="mb-6 hidden items-center justify-between gap-4 border-b border-luxury-border pb-4 md:flex">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex overflow-hidden rounded-xl border border-luxury-borderBold bg-luxury-surface text-xs">
            {[
              { label: c("All", "الكل"), value: null },
              { label: c("Niche", "نيش"), value: "NICHE" },
              { label: c("Designer", "ديزاينر"), value: "DESIGNER" },
            ].map((opt) => (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => setBrandType(opt.value)}
                className={`px-3.5 py-2 transition-colors ${
                  brandType === opt.value
                    ? "bg-luxury-text font-medium text-luxury-canvas"
                    : "text-luxury-muted hover:text-luxury-text"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label={c("Filter by family", "التصفية حسب العائلة")}
            value={family}
            onChange={(event) => setFamily(event.target.value)}
            className="min-h-9 rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 text-xs text-luxury-text focus:border-luxury-text focus:outline-none"
          >
            <option value="">{c("All families", "كل العائلات")}</option>
            {initialFamilies.map((item) => (
              <option key={item.slug} value={item.slug}>
                {isAr ? item.nameAr : item.nameEn}
              </option>
            ))}
          </select>

          <select
            aria-label={c("Availability", "التوفر")}
            value={availability}
            onChange={(event) => setAvailability(event.target.value as CatalogAvailabilityFilter)}
            className="min-h-9 rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 text-xs text-luxury-text focus:border-luxury-text focus:outline-none"
          >
            <option value="all">{c("All availability", "جميع الحالات")}</option>
            <option value="in_stock">{c("In stock", "متوفر")}</option>
            <option value="out_of_stock">{c("Out of stock", "غير متوفر")}</option>
          </select>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFiltersOnly}
              className="text-xs font-medium text-accent hover:underline"
            >
              {c("Clear filters", "مسح الفلاتر")}
            </button>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-luxury-muted" htmlFor="search-sort-desktop">
          <span>{c("Sort:", "ترتيب:")}</span>
          <select
            id="search-sort-desktop"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            className="min-h-9 rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 text-xs text-luxury-text focus:border-luxury-text focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {c(opt.labelEn, opt.labelAr)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Discovery Panel when search query is empty: Recents + Trending + Popular Bottles */}
      {!hasQuery && (
        <div className="space-y-7 pb-8">
          {/* Recent Searches */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-luxury-text">
                <Clock size={14} className="text-accent" aria-hidden="true" />
                <span>{c("Recent Searches", "عمليات البحث الأخيرة")}</span>
              </h2>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRecentSearches(purgeRecentSearches())}
                  className="text-xs font-medium text-luxury-muted hover:text-luxury-text"
                >
                  {c("Clear all", "مسح الكل")}
                </button>
              )}
            </div>

            {recentSearches.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex min-h-9 items-center overflow-hidden rounded-full border border-luxury-borderBold bg-luxury-surface text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applySearchTerm(term)}
                      className="flex items-center gap-1.5 py-1.5 ps-3 pe-2 text-luxury-text hover:text-accent"
                    >
                      <Clock size={12} className="text-luxury-muted" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={c(`Remove ${term}`, `إزالة ${term}`)}
                      onClick={() => setRecentSearches(deleteRecentSearch(term))}
                      className="py-1.5 pe-2.5 ps-1 text-luxury-muted hover:text-luxury-text"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-luxury-muted">
                {c(
                  "Your recent searches will appear here. Try tapping a note or brand below.",
                  "ستظهر عمليات بحثك الأخيرة هنا. جرّب اختيار نوتة أو دار عطور أدناه.",
                )}
              </p>
            )}
          </div>

          {/* Popular Notes & Houses */}
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-luxury-text">
              <Sparkles size={14} className="text-accent" aria-hidden="true" />
              <span>{c("Popular Searches", "الأكثر بحثاً")}</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR_NOTES.map((note) => {
                const label = c(note.en, note.ar);
                return (
                  <button
                    key={note.en}
                    type="button"
                    onClick={() => applySearchTerm(note.en)}
                    className="inline-flex min-h-9 items-center rounded-full border border-luxury-borderBold bg-luxury-surface2/70 px-3.5 py-1.5 text-xs font-medium text-luxury-text transition-colors hover:border-luxury-text"
                  >
                    {label}
                  </button>
                );
              })}
              {trendingBrands.slice(0, 6).map((brand) => (
                <button
                  key={brand.slug}
                  type="button"
                  onClick={() => applySearchTerm(brand.name)}
                  className="inline-flex min-h-9 items-center rounded-full border border-luxury-borderBold bg-luxury-surface px-3.5 py-1.5 text-xs font-medium text-luxury-text transition-colors hover:border-accent hover:text-accent"
                >
                  {brand.name}
                </button>
              ))}
            </div>
          </div>

          {/* Curated Popular Listing (filtered cleanly if pills selected!) */}
          {filteredAndSortedResults.length > 0 && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-normal text-luxury-text sm:text-xl">
                  {c("Popular Fragrances", "العطور الأكثر طلباً")}
                </h2>
                <span className="text-xs text-luxury-muted">
                  {filteredAndSortedResults.length} {c("items", "منتج")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
                {filteredAndSortedResults.map(renderProductCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search Results */}
      {hasQuery && (
        <div className="pb-10">
          {loading ? (
            <div className="py-4">
              <ProductGridSkeleton count={8} />
            </div>
          ) : filteredAndSortedResults.length === 0 ? (
            <div className="rounded-2xl border border-luxury-border bg-luxury-surface2/40 px-6 py-16 text-center space-y-3">
              <p className="font-serif text-xl text-luxury-text">
                {c(`No fragrances matched “${query}”`, `لا توجد نتائج مطابقة لـ “${query}”`)}
              </p>
              <p className="text-xs text-luxury-muted sm:text-sm">
                {c(
                  "Try another perfume name, brand, note, or clear active filters.",
                  "جرّب البحث باسم عطر آخر أو مسح الفلاتر الحالية.",
                )}
              </p>
              {(activeFilterCount > 0 || query) && (
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={clearFiltersOnly}
                      className="rounded-full border border-luxury-borderBold bg-luxury-surface px-5 py-2 text-xs font-medium text-luxury-text"
                    >
                      {c("Reset filters", "إعادة ضبط الفلاتر")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="rounded-full bg-luxury-text px-5 py-2 text-xs font-medium text-luxury-canvas"
                  >
                    {c("Clear search", "مسح البحث")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
              {filteredAndSortedResults.map(renderProductCard)}
            </div>
          )}
        </div>
      )}

      {/* Talabat-style Mobile Quick Sort Bottom Sheet */}
      {mobileSortOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileSortOpen(false)}
          dir={isAr ? "rtl" : "ltr"}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={c("Sort Fragrances", "ترتيب العطور")}
            onClick={(e) => e.stopPropagation()}
            className="w-full overflow-hidden rounded-t-3xl border-t border-luxury-borderBold bg-luxury-canvas pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-18px_48px_rgba(0,0,0,0.22)] animate-slide-up"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1 w-11 rounded-full bg-luxury-borderBold" />
            </div>
            <div className="flex items-center justify-between border-b border-luxury-border px-5 py-3">
              <h2 className="text-lg font-semibold text-luxury-text">
                {c("Sort by", "ترتيب حسب")}
              </h2>
              <button
                type="button"
                onClick={() => setMobileSortOpen(false)}
                aria-label={c("Close sort", "إغلاق")}
                className="flex size-8 items-center justify-center rounded-full border border-luxury-borderBold bg-luxury-surface text-luxury-text"
              >
                <X size={16} />
              </button>
            </div>
            <div className="divide-y divide-luxury-border/60 px-5 py-1">
              {SORT_OPTIONS.map((opt) => {
                const active = sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setSort(opt.value);
                      setMobileSortOpen(false);
                    }}
                    className="flex min-h-12 w-full items-center justify-between py-2.5 text-start text-sm"
                  >
                    <span className={active ? "font-semibold text-luxury-text" : "text-luxury-muted"}>
                      {c(opt.labelEn, opt.labelAr)}
                    </span>
                    <span
                      className={`flex size-5 items-center justify-center rounded-full border ${
                        active
                          ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                          : "border-luxury-borderBold"
                      }`}
                    >
                      {active && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Talabat / Reference Mobile Bottom Sheet Filter */}
      <CatalogFilterBottomSheet
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        locale={locale}
        activeCount={activeFilterCount}
        resultCount={filteredAndSortedResults.length}
        sort={sort}
        onSortChange={setSort}
        sortOptions={SORT_OPTIONS}
        availability={availability}
        onAvailabilityChange={setAvailability}
        inStockCount={inStockCount}
        outOfStockCount={outOfStockCount}
        minPrice={minPrice}
        maxPrice={maxPrice}
        onMinPriceChange={setMinPrice}
        onMaxPriceChange={setMaxPrice}
        highestPrice={highestPrice}
        brandType={brandType}
        onBrandTypeChange={setBrandType}
        families={initialFamilies}
        selectedFamily={family}
        onFamilyChange={setFamily}
        onClearAll={clearFiltersOnly}
      />
    </section>
  );
}
