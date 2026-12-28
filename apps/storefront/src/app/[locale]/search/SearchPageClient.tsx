"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Clock3, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { Link } from "../../../navigation";
import { muschioApi } from "../../../lib/api";
import { customerCopy } from "../../../lib/customer-copy";
import { deleteRecentSearch, purgeRecentSearches, pushRecentSearch, readRecentSearches, subscribeRecentSearches } from "../../../lib/recent-searches";
import { CatalogFilterBottomSheet, type CatalogAvailabilityFilter, type CatalogSortOption } from "../../../components/CatalogFilterBottomSheet";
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

const SEARCH_RESULT_LIMIT = 48;

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "curated", labelEn: "Recommended", labelAr: "موصى به" },
  { value: "name", labelEn: "Alphabetically, A–Z", labelAr: "أبجدياً: أ–ي" },
  { value: "price-low", labelEn: "Price: Low to High", labelAr: "السعر: من الأقل للأعلى" },
  { value: "price-high", labelEn: "Price: High to Low", labelAr: "السعر: من الأعلى للأقل" },
];

const DISCOVERY_NOTES = [
  { en: "Oud", ar: "عود" },
  { en: "Amber", ar: "عنبر" },
  { en: "Vanilla", ar: "فانيليا" },
  { en: "Rose", ar: "ورد" },
  { en: "Saffron", ar: "زعفران" },
  { en: "Musk", ar: "مسك" },
];

export function SearchPageClient({ locale, initialQuery, initialFamilies, initialPopular = [], trendingBrands = [], mostSearched = [] }: {
  locale: "en" | "ar";
  initialQuery: string;
  initialFamilies: Array<{ slug: string; nameEn: string; nameAr: string }>;
  initialPopular?: SearchResult[];
  trendingBrands?: Array<{ slug: string; name: string }>;
  mostSearched?: string[];
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const [query, setQuery] = useState(initialQuery);
  const [family, setFamily] = useState("");
  const [brandType, setBrandType] = useState<string | null>(null);
  const [availability, setAvailability] = useState<CatalogAvailabilityFilter>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("curated");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(initialQuery.trim().length >= 2);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const pendingCommit = useRef("");
  const completedQuery = useRef("");
  const recorded = useRef(new Set<string>());
  const inputRef = useRef<HTMLInputElement>(null);
  const cleanQuery = query.trim();
  const hasQuery = cleanQuery.length > 0;

  useEffect(() => {
    setRecentSearches(readRecentSearches());
    return subscribeRecentSearches(setRecentSearches);
  }, []);
  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);
  useEffect(() => {
    const onPopState = () => {
      const nextQ = new URLSearchParams(window.location.search).get("q") || "";
      setQuery(nextQ);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const syncUrlQuery = (term: string, push = false) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const trimmed = term.trim();
    if (trimmed) url.searchParams.set("q", trimmed);
    else url.searchParams.delete("q");
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next === current) return;
    if (push) window.history.pushState(null, "", next);
    else window.history.replaceState(null, "", next);
  };

  const recordCompleted = (term: string) => {
    const key = term.toLowerCase();
    if (recorded.current.has(key)) return;
    recorded.current.add(key);
    void muschioApi.recordSearch(term).catch(() => null);
  };
  const remember = (term: string) => {
    if (term.length < 2) return;
    setRecentSearches(pushRecentSearch(term));
    pendingCommit.current = term;
    if (completedQuery.current === term && results.length > 0) recordCompleted(term);
  };
  const applySearchTerm = (term: string) => {
    clearFilters();
    setQuery(term);
    remember(term);
    syncUrlQuery(term, true);
    inputRef.current?.focus();
  };

  useEffect(() => {
    if (cleanQuery.length < 2) {
      setResults([]); setLoading(false); setError(false); completedQuery.current = "";
      if (!cleanQuery) syncUrlQuery("", false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoading(true); setError(false);
    const timer = window.setTimeout(async () => {
      try {
        syncUrlQuery(cleanQuery, false);
        const items = await muschioApi.searchCatalog(cleanQuery, { limit: SEARCH_RESULT_LIMIT, signal: controller.signal, strict: true });
        if (!active) return;
        setResults(items);
        completedQuery.current = cleanQuery;
        if (pendingCommit.current === cleanQuery && items.length > 0 && !recorded.current.has(cleanQuery.toLowerCase())) {
          recorded.current.add(cleanQuery.toLowerCase());
          void muschioApi.recordSearch(cleanQuery).catch(() => null);
        }
      } catch { if (active) { setResults([]); setError(true); } }
      finally { if (active) setLoading(false); }
    }, 300);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
  }, [cleanQuery, retry]);

  const filtered = useMemo(() => {
    const items = results.filter((item) => {
      if (family && item.scentFamilySlug !== family) return false;
      if (brandType && item.brandType !== brandType) return false;
      if (availability === "in_stock" && item.inStock === false) return false;
      if (availability === "out_of_stock" && item.inStock !== false) return false;
      if (minPrice && item.price < Number(minPrice)) return false;
      if (maxPrice && item.price > Number(maxPrice)) return false;
      return true;
    });
    if (sort === "price-low") items.sort((a, b) => a.price - b.price);
    if (sort === "price-high") items.sort((a, b) => b.price - a.price);
    if (sort === "name") items.sort((a, b) => (isAr ? a.nameAr : a.nameEn).localeCompare(isAr ? b.nameAr : b.nameEn));
    return items;
  }, [results, family, brandType, availability, minPrice, maxPrice, sort, isAr]);
  const activeFilters = [family, brandType, availability !== "all", minPrice || maxPrice].filter(Boolean).length;
  function clearFilters() { setFamily(""); setBrandType(null); setAvailability("all"); setMinPrice(""); setMaxPrice(""); }
  const renderCard = (item: SearchResult) => <div key={item.id || item.slug} onClick={() => { if (hasQuery) remember(cleanQuery); }}>
    <ProductCard locale={locale} slug={item.slug} nameEn={item.nameEn} nameAr={item.nameAr} brand={item.brandName}
      brandType={item.brandType} concentration={item.concentration} price={item.price} compareAtPrice={item.compareAtPrice}
      image={item.image || "/product-placeholder.svg"} secondaryImage={item.secondaryImage} images={item.images} variants={item.variants} />
  </div>;
  const suggestions = mostSearched.length ? mostSearched : DISCOVERY_NOTES.map((note) => c(note.en, note.ar));
  const clearSearch = () => { setQuery(""); clearFilters(); syncUrlQuery("", false); inputRef.current?.focus(); };

  return <section dir={isAr ? "rtl" : "ltr"} className="mx-auto min-h-[70vh] max-w-[1280px] px-4 pb-14 pt-5 sm:px-6 sm:pt-8 lg:px-10">
    <div className="mb-7 rounded-3xl border border-luxury-border bg-luxury-surface2/50 p-4 sm:mb-9 sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
        <div><h1 className="text-xl font-semibold tracking-tight text-luxury-text sm:text-3xl">{c("Find your next favourite", "اعثر على عطرك المفضل")}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-luxury-muted">{c("A perfume, a brand, a note. Start here.", "عطر أو علامة تجارية أو نوتة عطرية. ابدأ هنا.")}</p></div>
        <span className="hidden size-11 items-center justify-center rounded-full border border-luxury-border bg-luxury-surface text-luxury-text sm:flex"><Search size={19} /></span>
      </div>
      <form role="search" onSubmit={(event) => { event.preventDefault(); remember(cleanQuery); syncUrlQuery(cleanQuery, true); inputRef.current?.blur(); }} className="flex min-h-14 items-center gap-2 rounded-2xl border border-luxury-borderBold bg-luxury-surface p-1.5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-luxury-text/20">
        <Search size={20} aria-hidden="true" className="ms-2 shrink-0 text-luxury-muted" />
        <label className="sr-only" htmlFor="catalog-search">{c("Search fragrances, brands or notes", "ابحث عن العطور والعلامات والنوتات")}</label>
        <input ref={inputRef} id="catalog-search" type="search" autoComplete="off" maxLength={100} enterKeyHint="search" value={query}
          onChange={(event) => { setQuery(event.target.value); if (event.target.value.trim().length >= 2) setLoading(true); }}
          onKeyDown={(event) => { if (event.key === "Escape") clearSearch(); }}
          placeholder={c("Search fragrances, brands or notes", "ابحث عن عطر أو علامة أو نوتة")}
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-luxury-text outline-none focus-visible:outline-none placeholder:text-luxury-muted [&::-webkit-search-cancel-button]:hidden" />
        {hasQuery && <button type="button" onClick={clearSearch} aria-label={c("Clear search", "مسح البحث")} className="flex size-10 shrink-0 items-center justify-center rounded-xl text-luxury-muted hover:bg-luxury-surface2"><X size={18} /></button>}
        <button type="submit" aria-label={c("Search", "بحث")} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-luxury-text text-luxury-canvas hover:opacity-80"><ArrowRight size={19} className="rtl:rotate-180" /></button>
      </form>
    </div>

    {!hasQuery ? <div className="space-y-8 sm:space-y-10">
      <div className="grid gap-7 md:grid-cols-2 md:gap-10">
        <div>
          <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 text-base font-semibold text-luxury-text"><Clock3 size={17} />{c("Recent searches", "عمليات البحث الأخيرة")}</h2>
            {recentSearches.length > 0 && <button onClick={() => setRecentSearches(purgeRecentSearches())} className="min-h-10 text-sm text-luxury-muted underline underline-offset-4">{c("Clear all", "مسح الكل")}</button>}</div>
          {recentSearches.length ? <ul className="divide-y divide-luxury-border">{recentSearches.slice(0, 5).map((term) => <li key={term} className="flex items-center gap-1">
            <button onClick={() => applySearchTerm(term)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-start text-sm text-luxury-text"><Clock3 size={15} className="shrink-0 text-luxury-muted" /><span className="truncate">{term}</span></button>
            <button onClick={() => setRecentSearches(deleteRecentSearch(term))} aria-label={c(`Remove ${term}`, `إزالة ${term}`)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-luxury-muted hover:bg-luxury-surface2"><X size={16} /></button>
          </li>)}</ul> : <div className="rounded-2xl border border-dashed border-luxury-borderBold p-5"><p className="text-sm text-luxury-muted">{c("Your next discovery starts here.", "اكتشافك القادم يبدأ هنا.")}</p><p className="mt-2 text-sm leading-relaxed text-luxury-muted">{c("Searches you submit stay on this device, ready for next time.", "تُحفظ عمليات البحث التي ترسلها على هذا الجهاز لتعود إليها لاحقاً.")}</p></div>}
        </div>
        <div><h2 className="mb-3 flex min-h-10 items-center gap-2 text-base font-semibold text-luxury-text"><Sparkles size={17} />{mostSearched.length ? c("Most searched", "الأكثر بحثاً") : c("Try a scent", "جرّب نوتة عطرية")}</h2>
          <div className="grid grid-cols-2 gap-2">{suggestions.slice(0, 6).map((term, index) => <button key={term} onClick={() => applySearchTerm(term)} className="group flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl border border-luxury-border px-3 py-2 text-start text-sm text-luxury-text transition-colors hover:border-luxury-text hover:bg-luxury-surface2">
            <span className="text-xs tabular-nums text-luxury-muted">{String(index + 1).padStart(2, "0")}</span><span className="min-w-0 flex-1 break-words">{term}</span><ArrowUpRight size={15} className="shrink-0 text-luxury-muted rtl:-scale-x-100" />
          </button>)}</div>
        </div>
      </div>
      {trendingBrands.length > 0 && <div><div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-luxury-text">{c("Explore brands", "اكتشف العلامات")}</h2><Link href="/brands" className="inline-flex min-h-10 items-center gap-1 text-sm text-luxury-muted">{c("View all", "عرض الكل")}<ArrowRight size={14} className="rtl:rotate-180" /></Link></div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">{trendingBrands.slice(0, 6).map((brand) => <Link key={brand.slug} href={`/brands/${brand.slug}`} className="group flex min-h-20 items-center justify-between gap-3 rounded-2xl border border-luxury-border bg-luxury-surface px-4 py-3 text-sm font-medium text-luxury-text hover:bg-luxury-surface2"><span>{brand.name}</span><ArrowUpRight size={16} className="shrink-0 text-luxury-muted rtl:-scale-x-100" /></Link>)}</div>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-luxury-text px-5 py-5 text-luxury-canvas sm:px-6"><div className="flex items-start gap-3"><Sparkles size={20} className="mt-0.5 shrink-0" /><div><h2 className="text-base font-medium">{c("Not sure where to start?", "لا تعرف من أين تبدأ؟")}</h2><p className="mt-1 text-sm opacity-75">{c("Find a fragrance that feels like you.", "اعثر على عطر يناسبك.")}</p></div></div><Link href="/discover/ai" className="inline-flex min-h-11 items-center gap-3 rounded-xl border border-current/30 px-4 text-sm font-medium">{c("Find your scent", "اعثر على عطرك")}<ArrowRight size={16} className="rtl:rotate-180" /></Link></div>
      {initialPopular.length > 0 && <div><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold text-luxury-text">{c("Worth discovering", "عطور تستحق الاكتشاف")}</h2><Link href="/shop" className="min-h-10 text-sm leading-10 text-luxury-muted">{c("Shop all", "تسوق الكل")}</Link></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{initialPopular.map(renderCard)}</div></div>}
    </div> : <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-luxury-border pb-4">
        <p role="status" aria-live="polite" className="text-sm text-luxury-muted">{loading ? c("Finding your fragrances…", "نبحث عن عطرك…") : cleanQuery.length < 2 ? c("Type at least 2 characters", "اكتب حرفين على الأقل") : error ? c("Search unavailable", "البحث غير متاح") : `${filtered.length} ${c(filtered.length === 1 ? "result" : "results", "نتيجة")} ${c("for", "لـ")} “${cleanQuery}”`}</p>
        {cleanQuery.length >= 2 && <div className="flex items-center gap-2"><button onClick={() => setFilterOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-luxury-borderBold px-3 text-sm text-luxury-text"><SlidersHorizontal size={16} />{c("Filters", "الفلاتر")}{activeFilters > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-luxury-text text-xs text-luxury-canvas">{activeFilters}</span>}</button><label className="sr-only" htmlFor="search-sort">{c("Sort results", "ترتيب النتائج")}</label><select id="search-sort" value={sort} onChange={(event) => setSort(event.target.value)} className="min-h-11 max-w-44 rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 text-sm text-luxury-text">{SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{c(option.labelEn, option.labelAr)}</option>)}</select></div>}
      </div>
      {activeFilters > 0 && <div className="mb-4 flex flex-wrap gap-2">{family && <button onClick={() => setFamily("")} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-luxury-surface2 px-3 text-sm">{initialFamilies.find((item) => item.slug === family)?.[isAr ? "nameAr" : "nameEn"] || family}<X size={14} /></button>}<button onClick={clearFilters} className="min-h-10 text-sm text-luxury-muted underline underline-offset-4">{c("Clear filters", "مسح الفلاتر")}</button></div>}
      {loading ? <ProductGridSkeleton count={6} /> : error ? <div role="alert" className="rounded-2xl bg-luxury-surface2 px-5 py-12 text-center"><h2 className="text-lg font-medium">{c("We couldn’t load your results", "تعذّر تحميل النتائج")}</h2><p className="mt-2 text-sm text-luxury-muted">{c("Please try again in a moment.", "يرجى المحاولة مرة أخرى بعد قليل.")}</p><button onClick={() => setRetry((value) => value + 1)} className="mt-5 min-h-11 rounded-xl bg-luxury-text px-5 text-sm text-luxury-canvas">{c("Try again", "حاول مجدداً")}</button></div> : cleanQuery.length >= 2 && filtered.length === 0 ? <div className="rounded-2xl border border-luxury-border p-6 py-12 text-center"><Search size={28} className="mx-auto mb-4 text-luxury-muted" /><h2 className="text-xl font-medium">{c("Let’s try something else", "لنجرّب شيئاً آخر")}</h2><p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-luxury-muted">{c("Check the spelling, try a brand or note, or remove a filter.", "تحقق من الإملاء أو جرّب علامة أو نوتة أو أزل أحد الفلاتر.")}</p><div className="mt-5 flex flex-wrap justify-center gap-2">{DISCOVERY_NOTES.slice(0, 4).map((note) => <button key={note.en} onClick={() => applySearchTerm(c(note.en, note.ar))} className="min-h-11 rounded-full border border-luxury-borderBold px-4 text-sm">{c(note.en, note.ar)}</button>)}</div>{activeFilters > 0 && <button onClick={clearFilters} className="mt-5 min-h-11 text-sm underline underline-offset-4">{c("Clear filters", "مسح الفلاتر")}</button>}</div> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{filtered.map(renderCard)}</div>}
    </div>}
    {!loading && !error && cleanQuery.length >= 2 && results.length >= SEARCH_RESULT_LIMIT && (
      <Link
        prefetch={false}
        href={`/shop?${new URLSearchParams({
          search: cleanQuery, family, brandType: brandType || "", availability, minPrice, maxPrice,
          sort: sort === "price-low" ? "price-asc" : sort === "price-high" ? "price-desc" : sort,
        })}`}
        className="editorial-button-secondary mx-auto mt-6 flex min-h-11 w-fit items-center px-4"
      >
        {c("Search the full catalog", "ابحث في جميع العطور")}
      </Link>
    )}

    <CatalogFilterBottomSheet showOnDesktop open={filterOpen} onClose={() => setFilterOpen(false)} locale={locale} activeCount={activeFilters} resultCount={filtered.length}
      sort={sort} onSortChange={setSort} sortOptions={SORT_OPTIONS} availability={availability} onAvailabilityChange={setAvailability}
      inStockCount={results.filter((item) => item.inStock !== false).length} outOfStockCount={results.filter((item) => item.inStock === false).length}
      minPrice={minPrice} maxPrice={maxPrice} onMinPriceChange={setMinPrice} onMaxPriceChange={setMaxPrice} highestPrice={Math.max(0, ...results.map((item) => item.price))}
      brandType={brandType} onBrandTypeChange={setBrandType} families={initialFamilies} selectedFamily={family} onFamilyChange={setFamily} onClearAll={clearFilters} />
  </section>;
}
