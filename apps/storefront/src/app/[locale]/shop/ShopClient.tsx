"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ShopCatalogPage, ShopFilters } from "@muschio/api";
import { customerCopy } from "../../../lib/customer-copy";
import { ProductCard } from "../../../components/product-card";
import {
  CatalogFilterBottomSheet,
  type CatalogSortOption,
} from "../../../components/CatalogFilterBottomSheet";
import { SlidersHorizontal, ArrowUpDown, X, Check } from "lucide-react";

const SHOP_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "curated", labelEn: "Recommended", labelAr: "موصى به" },
  { value: "price-asc", labelEn: "Price: Low to High", labelAr: "السعر: الأقل أولاً" },
  { value: "price-desc", labelEn: "Price: High to Low", labelAr: "السعر: الأعلى أولاً" },
  { value: "name", labelEn: "Alphabetically, A–Z", labelAr: "الاسم: أ–ي" },
];

interface ShopClientProps {
  locale: "en" | "ar";
  filters: ShopFilters;
  catalog: ShopCatalogPage;
  pageSize: number;
}

function shopHref(locale: string, filters: ShopFilters) {
  const { page, deal, availability, sort, ...values } = filters;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) query.set(key, value);
  if (deal) query.set("deal", "true");
  if (availability !== "all") query.set("availability", availability);
  if (sort !== "curated") query.set("sort", sort);
  if (page > 1) query.set("page", String(page));
  return `/${locale}/shop${query.size ? `?${query}` : ""}`;
}

export function ShopClient({ locale, filters, catalog, pageSize }: ShopClientProps) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const [searchInput, setSearchInput] = useState(filters.search);
  const [priceInput, setPriceInput] = useState({ minPrice: filters.minPrice, maxPrice: filters.maxPrice });
  const priceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestFilters = useRef(filters);
  useEffect(() => {
    latestFilters.current = filters;
  }, [filters]);
  useEffect(() => setSearchInput(filters.search), [filters.search]);
  useEffect(() => {
    clearTimeout(priceTimer.current);
    setPriceInput({ minPrice: filters.minPrice, maxPrice: filters.maxPrice });
    return () => clearTimeout(priceTimer.current);
  }, [filters.minPrice, filters.maxPrice]);

  const { page: currentPage, search, sort, availability, minPrice, maxPrice } = filters;
  const selectedBrandType = filters.brandType || null;
  const selectedBrand = filters.brand || null;
  const selectedFamily = filters.family;
  const selectedProfile = filters.profile;
  const selectedTag = filters.tag || null;
  const selectedCollection = filters.collection || null;
  const dealOnly = filters.deal;
  const { brands, families, profiles, tags, products, total, highestPrice, inStockCount, outOfStockCount } = catalog;
  const brandOption = brands.find((brand) => brand.slug === selectedBrand || brand.name.toLowerCase() === selectedBrand?.toLowerCase());

  const updateFilters = (patch: Partial<ShopFilters>, replace = false) => {
    const next = { ...latestFilters.current, ...patch, page: 1 };
    const href = shopHref(locale, next);
    if (href === shopHref(locale, latestFilters.current)) return;
    latestFilters.current = next;
    startTransition(() => {
      if (replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    });
  };
  const setSelectedBrandType = (brandType: string | null) => updateFilters({ brandType: brandType || "" });
  const setSelectedBrand = (brand: string | null) => updateFilters({ brand: brand || "" });
  const setSelectedFamily = (family: string) => updateFilters({ family });
  const setSelectedProfile = (profile: string) => updateFilters({ profile });
  const setSelectedTag = (tag: string | null) => updateFilters({ tag: tag || "" });
  const setSelectedCollection = (collection: string | null) => updateFilters({ collection: collection || "" });
  const setDealOnly = (deal: boolean) => updateFilters({ deal });
  const setSearch = (search: string) => {
    setSearchInput(search);
    updateFilters({ search: search.trim() });
  };
  const setSort = (sort: string) => updateFilters({
    sort: sort === "name" || sort === "price-asc" || sort === "price-desc" ? sort : "curated",
  });
  const setAvailability = (availability: ShopFilters["availability"]) => updateFilters({ availability });
  const changePrice = (key: "minPrice" | "maxPrice", value: string) => {
    if (!/^\d{0,8}(\.\d{0,2})?$/.test(value)) return;
    const next = { ...priceInput, [key]: value };
    setPriceInput(next);
    clearTimeout(priceTimer.current);
    priceTimer.current = setTimeout(() => {
      updateFilters({
        minPrice: next.minPrice.replace(/\.$/, ""),
        maxPrice: next.maxPrice.replace(/\.$/, ""),
      }, true);
    }, 400);
  };
  const clearPrices = () => {
    clearTimeout(priceTimer.current);
    setPriceInput({ minPrice: "", maxPrice: "" });
    updateFilters({ minPrice: "", maxPrice: "" });
  };
  const clearAllFilters = () => {
    clearTimeout(priceTimer.current);
    setSearchInput("");
    setPriceInput({ minPrice: "", maxPrice: "" });
    updateFilters({
      brandType: "", brand: "", family: "", profile: "", tag: "", collection: "",
      search: "", deal: false, availability: "all", minPrice: "", maxPrice: "", sort: "curated",
    });
  };

  const totalPages = Math.ceil(total / pageSize);
  const paginationHref = (page: number) => shopHref(locale, { ...filters, page });
  const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const hasActiveFilters = Boolean(
    selectedBrandType ||
      selectedBrand ||
      selectedFamily ||
      selectedProfile ||
      selectedTag ||
      selectedCollection ||
      search.trim() ||
      dealOnly ||
      availability !== "all" ||
      minPrice.trim() ||
      maxPrice.trim(),
  );

  const activeFilterCount = [
    selectedBrandType ? 1 : 0,
    selectedBrand ? 1 : 0,
    selectedFamily ? 1 : 0,
    selectedProfile ? 1 : 0,
    selectedTag ? 1 : 0,
    selectedCollection ? 1 : 0,
    dealOnly ? 1 : 0,
    search.trim() ? 1 : 0,
    availability !== "all" ? 1 : 0,
    minPrice.trim() || maxPrice.trim() ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 md:py-10 bg-white dark:bg-neutral-950 font-sans">
      {/* 1. Header & Product Count */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-neutral-100 dark:border-neutral-800">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-neutral-900 dark:text-neutral-50 font-normal">
            {c("Shop fragrances", "تسوق العطور")}
          </h1>
        </div>
        <div className="text-sm text-neutral-600 dark:text-neutral-300 font-sans" aria-live="polite">
          {total > 0 ? (
            <>
              {c("Showing", "عرض")}{" "}
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, total)}
              </span>{" "}
              {c("of", "من")}{" "}
              <span className="font-medium text-neutral-900 dark:text-neutral-100">{total}</span>{" "}
              {c(total === 1 ? "Product" : "Products", "منتج")}
            </>
          ) : (
            <>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">0</span>{" "}
              {c("Products", "منتج")}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col flex-wrap items-stretch gap-2 py-4 sm:flex-row">
      <form
        role="search"
        className="flex min-w-0 flex-1 gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(searchInput);
        }}
      >
        <input
          type="search"
          maxLength={160}
          aria-label={c("Search fragrances", "ابحث عن العطور")}
          placeholder={c("Search by fragrance, brand or note", "ابحث باسم العطر أو العلامة أو المكوّن")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded border border-luxury-border bg-luxury-canvas px-3 text-base"
        />
        <button type="submit" className="editorial-button-secondary min-h-11 px-4">
          {c("Search", "بحث")}
        </button>
      </form>
      <select
        aria-label={c("Brand", "العلامة التجارية")}
        value={brandOption?.slug || ""}
        onChange={(event) => setSelectedBrand(event.target.value)}
        className="min-h-11 rounded border border-luxury-border bg-luxury-canvas px-3 text-base sm:max-w-56"
      >
        <option value="">{c("All brands", "كل العلامات التجارية")}</option>
        {brands.map((brand) => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}
      </select>
      <button type="button" onClick={() => setMobileFilterOpen(true)} className="editorial-button-secondary hidden min-h-11 items-center gap-2 px-4 md:inline-flex">
        <SlidersHorizontal size={16} aria-hidden="true" />{c("Filters", "تصفية")}
      </button>
      </div>

      {/* 2. Desktop Filter & Sort Toolbar */}
      <div className="hidden md:flex flex-wrap gap-3 items-center justify-between py-4 border-b border-neutral-100 dark:border-neutral-800 text-xs">
        {/* Left: Filter Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Maison Category Tabs */}
          <div className="flex border border-neutral-200 dark:border-neutral-800 rounded-sm overflow-hidden bg-white dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setSelectedBrandType(null)}
              className={`px-3 py-1.5 transition-colors ${selectedBrandType === null
                  ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-medium"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                }`}
            >
              {c("All Maisons", "كل الدور")}
            </button>
            <button
              type="button"
              onClick={() => setSelectedBrandType("NICHE")}
              className={`px-3 py-1.5 border-s border-neutral-200 dark:border-neutral-800 transition-colors ${selectedBrandType === "NICHE"
                  ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-medium"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                }`}
            >
              {c("Haute Niche", "نيش")}
            </button>
            <button
              type="button"
              onClick={() => setSelectedBrandType("DESIGNER")}
              className={`px-3 py-1.5 border-s border-neutral-200 dark:border-neutral-800 transition-colors ${selectedBrandType === "DESIGNER"
                  ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-medium"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                }`}
            >
              {c("Designer Privé", "ديزاينر")}
            </button>
          </div>

          {/* Scent Family Dropdown */}
          <select
            value={selectedFamily}
            onChange={(e) => setSelectedFamily(e.target.value)}
            className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 text-xs rounded-sm focus:outline-none focus:border-neutral-900 dark:focus:border-white"
          >
            <option value="">{c("All Scent Families", "جميع العائلات العطرية")}</option>
            {families.map((fam) => (
              <option key={fam.slug} value={fam.slug}>
                {isAr ? fam.nameAr : fam.nameEn}
              </option>
            ))}
          </select>

          {/* Scent Profile Dropdown */}
          <select
            value={selectedProfile}
            onChange={(e) => setSelectedProfile(e.target.value)}
            className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 text-xs rounded-sm focus:outline-none focus:border-neutral-900 dark:focus:border-white"
          >
            <option value="">{c("All Scent Profiles", "جميع المجموعات العطرية")}</option>
            {profiles.map((prof) => (
              <option key={prof.slug} value={prof.slug}>
                {isAr ? prof.nameAr : prof.nameEn}
              </option>
            ))}
          </select>

          {/* Tag Filter Dropdown */}
          <select
            value={selectedTag || ""}
            onChange={(e) => setSelectedTag(e.target.value || null)}
            className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 text-xs rounded-sm focus:outline-none focus:border-neutral-900 dark:focus:border-white"
          >
            <option value="">{c("All Tags & Curations", "جميع التصنيفات والمختارات")}</option>
            {tags.map((tg) => (
              <option key={tg.id || tg.slug} value={tg.slug}>
                {isAr ? tg.nameAr : tg.nameEn}
              </option>
            ))}
          </select>
        </div>

        {/* Right: Sort By */}
        <div className="flex items-center gap-2">
          <span className="text-neutral-400">{c("Sort by:", "ترتيب حسب:")}</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 text-xs rounded-sm focus:outline-none focus:border-neutral-900 dark:focus:border-white"
          >
            <option value="curated">{c("Muschio Curated", "ترشيحات موسكيو")}</option>
            <option value="price-asc">{c("Price: Low to High", "السعر: الأقل أولاً")}</option>
            <option value="price-desc">{c("Price: High to Low", "السعر: الأعلى أولاً")}</option>
            <option value="name">{c("Alphabetical: A–Z", "الاسم: أ–ي")}</option>
          </select>
        </div>
      </div>

      {/* 2b. Scent Profiles Strip */}
      {profiles.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto py-2.5 border-b border-luxury-border text-xs no-scrollbar">
          <span className="text-[11px] text-luxury-muted shrink-0 font-medium">{c("Scent Profiles:", "المجموعات العطرية:")}</span>
          {profiles.slice(0, 14).map((prof) => {
            const isSelected = selectedProfile === prof.slug || selectedProfile === prof.id;
            const count = typeof prof.productCount === "number" ? prof.productCount : null;
            return (
              <button
                key={prof.id || prof.slug}
                type="button"
                onClick={() => setSelectedProfile(isSelected ? "" : prof.slug)}
                className={`inline-flex min-h-8 items-center gap-2 rounded-full border py-1 ps-1.5 pe-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                    : "border-luxury-borderBold bg-luxury-surface text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2"
                }`}
              >
                {prof.imageUrl ? (
                  <span
                    className={`relative size-5 shrink-0 overflow-hidden rounded-full border ${
                      isSelected ? "border-white/25" : "border-luxury-border"
                    }`}
                  >
                    <img
                      src={prof.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </span>
                ) : (
                  <span
                    className="ms-1 size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: prof.colorHex || "#46513B" }}
                  />
                )}
                <span>{isAr ? prof.nameAr : prof.nameEn}</span>
                {count !== null && (
                  <span
                    className={`text-[10px] tabular-nums ${
                      isSelected ? "opacity-75" : "text-luxury-muted"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 2c. Featured Tags Trending Strip */}
      {tags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto py-2.5 border-b border-neutral-100 dark:border-neutral-800 text-xs no-scrollbar">
          <span className="text-[11px] text-neutral-400 shrink-0 font-medium">{c("Trending Curations:", "المختارات الأكثر طلباً:")}</span>
          {tags.filter((t) => t.isFeatured).slice(0, 8).map((tagItem) => {
            const isSelected = selectedTag === tagItem.slug || selectedTag === tagItem.id;
            return (
              <button
                key={tagItem.id || tagItem.slug}
                type="button"
                onClick={() => setSelectedTag(isSelected ? null : tagItem.slug)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${isSelected
                    ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm"
                    : "bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800"
                  }`}
              >
                {tagItem.colorHex && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: tagItem.colorHex }}
                  />
                )}
                <span>{isAr ? tagItem.nameAr : tagItem.nameEn}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Mobile Talabat-Style Pill Filter & Sort Toolbar */}
      <div className="no-scrollbar flex md:hidden items-center gap-2 overflow-x-auto py-3 border-b border-neutral-100 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 py-1.5 px-3.5 border rounded-full text-xs font-medium transition-colors ${
            activeFilterCount > 0
              ? "border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950"
              : "border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
          }`}
        >
          <SlidersHorizontal size={14} />
          <span>{c("Filter", "تصفية")}</span>
          {activeFilterCount > 0 && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] flex items-center justify-center font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileSortOpen(true)}
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 py-1.5 px-3.5 border rounded-full border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100"
        >
          <ArrowUpDown size={14} />
          <span>{c("Sort", "ترتيب")}</span>
        </button>

        <button
          type="button"
          onClick={() => setAvailability(availability === "in_stock" ? "all" : "in_stock")}
          className={`inline-flex min-h-9 shrink-0 items-center justify-center py-1.5 px-3.5 border rounded-full text-xs font-medium transition-colors ${
            availability === "in_stock"
              ? "border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950"
              : "border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
          }`}
        >
          {c("In stock", "متوفر")}
        </button>

        <button
          type="button"
          onClick={() => setSelectedBrandType(selectedBrandType === "NICHE" ? null : "NICHE")}
          className={`inline-flex min-h-9 shrink-0 items-center justify-center py-1.5 px-3.5 border rounded-full text-xs font-medium transition-colors ${
            selectedBrandType === "NICHE"
              ? "border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950"
              : "border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
          }`}
        >
          {c("Niche", "نيش")}
        </button>
      </div>

      {/* 4. Active Filter Chips & Clear All */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap py-3 border-b border-neutral-100 dark:border-neutral-800 text-xs">
          <span className="text-luxury-muted me-1">{c("Active Filters:", "الفلاتر النشطة:")}</span>
          {selectedBrandType && (
            <span className="filter-chip">
              {selectedBrandType === "NICHE" ? "Haute Niche" : "Designer Privé"}
              <button
                type="button"
                onClick={() => setSelectedBrandType(null)}
                aria-label="Remove filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {selectedFamily && (
            <span className="filter-chip">
              {selectedFamily}
              <button
                type="button"
                onClick={() => setSelectedFamily("")}
                aria-label="Remove filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {selectedProfile && (
            <span className="filter-chip">
              <span>
                {c("Profile: ", "المجموعة: ")}
                {profiles.find((p) => p.slug === selectedProfile || p.id === selectedProfile)?.[isAr ? "nameAr" : "nameEn"] || selectedProfile}
              </span>
              <button
                type="button"
                onClick={() => setSelectedProfile("")}
                aria-label="Remove scent profile filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {selectedTag && (
            <span className="filter-chip">
              <span>
                {tags.find((t) => t.slug === selectedTag || t.id === selectedTag)?.[isAr ? "nameAr" : "nameEn"] || selectedTag}
              </span>
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                aria-label="Remove tag filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {selectedCollection && (
            <span className="filter-chip">
              <span>{c("Collection: ", "المجموعة: ")}{selectedCollection}</span>
              <button
                type="button"
                onClick={() => setSelectedCollection(null)}
                aria-label="Remove collection filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {dealOnly && (
            <span className="filter-chip bg-accent/10 border-accent/30 text-accent font-medium">
              {c("Privé Deals & Offers", "عروض وصفقات حصرية")}
              <button
                type="button"
                onClick={() => setDealOnly(false)}
                aria-label="Remove deal filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {availability !== "all" && (
            <span className="filter-chip">
              {availability === "in_stock" ? c("In stock", "متوفر") : c("Out of stock", "غير متوفر")}
              <button
                type="button"
                onClick={() => setAvailability("all")}
                aria-label="Remove availability filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {(minPrice.trim() || maxPrice.trim()) && (
            <span className="filter-chip">
              {c("Price:", "السعر:")} {minPrice.trim() || "0"}–{maxPrice.trim() || "∞"} {c("AED", "د.إ")}
              <button
                type="button"
                onClick={clearPrices}
                aria-label="Remove price filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {search.trim() && (
            <span className="filter-chip">
              &ldquo;{search}&rdquo;
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Remove search filter"
              >
                <X size={12} />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs text-neutral-400 hover:text-neutral-900 dark:hover:text-white underline underline-offset-4 ms-2"
          >
            {c("Clear All", "مسح الكل")}
          </button>
        </div>
      )}

      {/* 5. Product Grid & Pagination */}
      <div className="pt-6" aria-busy={pending}>
        {total === 0 ? (
          <div className="py-20 text-center space-y-4">
            <p className="font-serif text-2xl text-luxury-text">
              {c("No fragrances found", "لم يتم العثور على عطور")}
            </p>
            <p className="text-xs text-luxury-muted max-w-sm mx-auto">
              {c(
                "Try a different search or clear your filters.",
                "جرّب كلمات بحث أخرى أو امسح الفلاتر.",
              )}
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="editorial-button-secondary text-xs px-6 py-2.5 inline-block mt-2"
            >
              {c("Reset Filters", "إعادة ضبط الفلاتر")}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
              {products.map((product) => (
                <ProductCard
                  key={product.id || product.slug}
                  slug={product.slug}
                  nameEn={product.nameEn}
                  nameAr={product.nameAr}
                  brand={product.brand}
                  brandType={product.brandType}
                  concentration={product.concentration}
                  price={product.price}
                  compareAtPrice={product.compareAtPrice}
                  variants={product.variants}
                  image={product.images[0] || "/product-placeholder.svg"}
                  secondaryImage={product.images[1]}
                  images={product.images}
                  locale={locale}
                  prefetch={false}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav aria-label={c("Shop pages", "صفحات المتجر")} className="mt-10 flex flex-wrap items-center justify-center gap-2 border-t border-luxury-border pt-6">
                {currentPage > 1 && (
                  <Link prefetch={false} href={paginationHref(currentPage - 1)} className="inline-flex min-h-11 items-center rounded border border-luxury-border px-3 text-sm">
                    {c("Previous", "السابق")}
                  </Link>
                )}
                {pageNumbers.map((page, index) => (
                  <React.Fragment key={page}>
                    {index > 0 && page - (pageNumbers[index - 1] ?? page) > 1 && <span aria-hidden="true">…</span>}
                    {page === currentPage ? (
                      <span aria-current="page" className="grid size-11 place-items-center rounded bg-neutral-950 text-sm text-white dark:bg-white dark:text-neutral-950">{page}</span>
                    ) : (
                      <Link prefetch={false} href={paginationHref(page)} aria-label={c(`Page ${page}`, `الصفحة ${page}`)} className="grid size-11 place-items-center rounded border border-luxury-border text-sm">
                        {page}
                      </Link>
                    )}
                  </React.Fragment>
                ))}
                {currentPage < totalPages && (
                  <Link prefetch={false} href={paginationHref(currentPage + 1)} className="inline-flex min-h-11 items-center rounded border border-luxury-border px-3 text-sm">
                    {c("Next", "التالي")}
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </div>

      {/* 6. Mobile Bottom Sheet Filter (Talabat Style) */}
      <CatalogFilterBottomSheet
        showOnDesktop
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        locale={locale}
        activeCount={activeFilterCount}
        resultCount={total}
        sort={sort}
        onSortChange={setSort}
        sortOptions={SHOP_SORT_OPTIONS}
        availability={availability}
        onAvailabilityChange={setAvailability}
        inStockCount={inStockCount}
        outOfStockCount={outOfStockCount}
        minPrice={priceInput.minPrice}
        maxPrice={priceInput.maxPrice}
        onMinPriceChange={(value) => changePrice("minPrice", value)}
        onMaxPriceChange={(value) => changePrice("maxPrice", value)}
        highestPrice={highestPrice}
        brandType={selectedBrandType}
        onBrandTypeChange={setSelectedBrandType}
        families={families}
        selectedFamily={selectedFamily}
        onFamilyChange={setSelectedFamily}
        profiles={profiles}
        selectedProfile={selectedProfile}
        onProfileChange={setSelectedProfile}
        tags={tags}
        selectedTag={selectedTag}
        onTagChange={setSelectedTag}
        onClearAll={clearAllFilters}
      />

      {/* 7. Mobile Sort Drawer */}
      {mobileSortOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end md:hidden"
          onClick={() => setMobileSortOpen(false)}
        >
          <div
            className="w-full bg-luxury-canvas p-6 rounded-t-sm border-t border-luxury-border shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-luxury-border">
              <h3 className="font-serif text-lg font-medium text-luxury-text">
                {c("Sort Fragrances", "ترتيب العطور")}
              </h3>
              <button
                type="button"
                onClick={() => setMobileSortOpen(false)}
                className="p-1 text-luxury-text"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-1">
              {[
                { label: c("Muschio Curated", "ترشيحات موسكيو"), value: "curated" },
                { label: c("Price: Low to High", "السعر: الأقل أولاً"), value: "price-asc" },
                { label: c("Price: High to Low", "السعر: الأعلى أولاً"), value: "price-desc" },
                { label: c("Alphabetical: A–Z", "الاسم: أ–ي"), value: "name" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSort(opt.value);
                    setMobileSortOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-3 text-xs text-start ${sort === opt.value
                      ? "font-medium text-luxury-text bg-luxury-surface border border-luxury-borderBold"
                      : "text-luxury-muted hover:text-luxury-text"
                    }`}
                >
                  <span>{opt.label}</span>
                  {sort === opt.value && <Check size={14} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
