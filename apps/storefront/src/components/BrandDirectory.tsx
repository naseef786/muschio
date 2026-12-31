"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { ArrowRight, Search } from "lucide-react";
import { BrandDirectoryConfig } from "@muschio/types";
import { Link } from "../navigation";
import { useStorefrontDesign } from "../context/storefront-design-context";
import { customerCopy } from "../lib/customer-copy";
import { needsUnoptimizedImage } from "../lib/image-source";
import { resolveBrandLogo } from "../lib/brand-logos";
import { getBrandStory } from "../lib/brand-stories";
import {
  brandConcentrations, matchBrandDirectory, normalizeBrandSearch,
  scentStyleLabel, summarizeBrandStyles, type BrandDirectoryProduct,
} from "../lib/brand-directory-filters";

export interface DirectoryBrandItem {
  id?: string;
  name: string;
  slug: string;
  type?: string | null;
  countryOfOrigin?: string | null;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  logoUrl?: string | null;
  heroImageUrl?: string | null;
  products: BrandDirectoryProduct[];
}

function BrandDirectoryCard({
  brand,
  matches,
  filtered,
  config,
  locale,
}: {
  brand: DirectoryBrandItem;
  matches: BrandDirectoryProduct[];
  filtered: boolean;
  config: BrandDirectoryConfig;
  locale: "en" | "ar";
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const [logoFailed, setLogoFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const logo = resolveBrandLogo(brand.slug, logoFailed ? null : brand.logoUrl);
  const [bundledLogoFailed, setBundledLogoFailed] = useState(false);

  const hasValidLogo =
    (config.displayMode === "logo_and_name" ||
      config.displayMode === "logo_only" ||
      config.showLogo) &&
    Boolean(logo) && !bundledLogoFailed;

  const hasValidImage =
    (config.displayMode === "image_and_name" ||
      config.displayMode === "image_only" ||
      config.showImage) &&
    typeof brand.heroImageUrl === "string" &&
    Boolean(brand.heroImageUrl.trim()) &&
    !imageFailed;

  const isMediaOnly =
    (config.displayMode === "logo_only" && hasValidLogo) ||
    (config.displayMode === "image_only" && hasValidImage);

  const showName = !isMediaOnly;

  const logoSlotClass =
    config.logoSize === "sm"
      ? "h-6 w-16"
      : config.logoSize === "lg"
        ? "h-10 w-28"
        : "h-8 w-20";

  const imageRatioClass =
    config.imageRatio === "1/1"
      ? "aspect-square"
      : config.imageRatio === "4/3"
        ? "aspect-[4/3]"
        : "aspect-video";

  const alignClass = config.nameAlignment === "center" ? "text-center items-center" : "text-start items-start";

  const paddingClass =
    config.itemSpacing === "spacious"
      ? "px-5 py-4"
      : config.itemSpacing === "balanced"
        ? "px-4 py-3"
        : config.layout === "list"
          ? "py-2.5 px-3"
          : "px-3.5 py-3";

  const borderClass = config.cardBorders
    ? "border border-luxury-border bg-luxury-surface hover:border-luxury-borderBold rounded-sm"
    : "border-b border-luxury-border/70 hover:bg-luxury-surface2/60";

  const story = getBrandStory(brand.slug);
  const descriptionText = (isAr ? brand.descriptionAr : brand.descriptionEn) || story?.[locale] ||
    (isAr ? brand.descriptionEn : brand.descriptionAr);
  const country = brand.countryOfOrigin || story?.country[locale];
  const styles = summarizeBrandStyles(matches).slice(0, 3);
  const examples = matches.slice(0, 2).map((product) => isAr ? product.nameAr || product.nameEn : product.nameEn);
  const count = new Intl.NumberFormat(locale).format(matches.length);
  const list = new Intl.ListFormat(locale, { style: "short", type: "conjunction" });
  const fragranceCount = matches.length === 0
    ? c("No fragrances listed", "لا توجد عطور مدرجة")
    : filtered
    ? c(`${count} matching ${matches.length === 1 ? "fragrance" : "fragrances"}`, `${count} من العطور المطابقة`)
    : c(`${count} ${matches.length === 1 ? "fragrance" : "fragrances"}`, `${count} من العطور`);

  return (
    <Link
      href={`/brands/${brand.slug}`}
      prefetch={false}
      aria-label={c(`Explore ${brand.name}`, `استكشف ${brand.name}`)}
      className={`brand-directory-card group flex min-h-14 flex-col justify-center gap-2 w-full min-w-0 ${paddingClass} ${borderClass} ${alignClass}`}
    >
      {hasValidImage && (
        <div className={`relative w-full ${imageRatioClass} bg-luxury-surface2 overflow-hidden rounded-sm mb-1`}>
          <Image
            src={brand.heroImageUrl!.trim()}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            unoptimized={needsUnoptimizedImage(brand.heroImageUrl!.trim())}
            onError={() => setImageFailed(true)}
            className="object-cover object-center motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
          />
        </div>
      )}

      <div className={`flex items-center justify-between gap-3 w-full ${config.nameAlignment === "center" ? "flex-col" : ""}`}>
        <div className={`flex flex-1 items-center gap-3 min-w-0 ${config.nameAlignment === "center" ? "justify-center flex-col w-full" : ""}`}>
          {hasValidLogo && logo && (
            <span className={`flex shrink-0 items-center ${logoSlotClass} ${showName && config.nameAlignment !== "center" ? "max-w-[38%]" : "max-w-full justify-center"}`}>
              <Image
                key={logo}
                src={logo}
                alt=""
                width={160}
                height={64}
                sizes="160px"
                unoptimized={needsUnoptimizedImage(logo)}
                onError={() => logoFailed || !brand.logoUrl ? setBundledLogoFailed(true) : setLogoFailed(true)}
                className="brand-directory-logo max-h-full w-auto object-contain"
              />
            </span>
          )}
          {showName && (
              <span className="min-w-0 text-sm sm:text-[15px] font-medium text-luxury-text group-hover:text-accent group-focus-visible:text-accent transition-colors leading-snug break-words">
              {brand.name}
            </span>
          )}
        </div>

        {config.nameAlignment !== "center" && (
          <ArrowRight
            size={14}
            aria-hidden="true"
            className="brand-directory-arrow shrink-0 text-luxury-muted rtl:-scale-x-100"
          />
        )}
      </div>

      <div className="w-full space-y-1 text-sm leading-snug text-luxury-muted">
        <p className="font-medium text-luxury-text">
          {fragranceCount}{config.showCountry && country ? <span className="font-normal text-luxury-muted"> · {country}</span> : null}
        </p>
        {styles.length > 0 && <p>{list.format(styles.map((style) => scentStyleLabel(style, locale)))}</p>}
        {examples.length > 0 && <p className="line-clamp-2">{list.format(examples)}</p>}
      </div>

      {(config.showClassification || (config.showDescriptions && descriptionText)) && (
        <div className="space-y-1 w-full">
          {config.showClassification && brand.type && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-luxury-muted uppercase tracking-wider">
              <span>{brand.type}</span>
            </div>
          )}
          {config.showDescriptions && descriptionText && (
            <p className="text-xs text-luxury-muted line-clamp-2 leading-relaxed">{descriptionText}</p>
          )}
        </div>
      )}
    </Link>
  );
}

const GRID_MOBILE_CLASSES: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
};
const GRID_TABLET_CLASSES: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-4",
};
const GRID_DESKTOP_CLASSES: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

export function BrandDirectory({
  brands,
  locale,
}: {
  brands: DirectoryBrandItem[];
  locale: "en" | "ar";
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const { brandDirectory: config } = useStorefrontDesign();

  const [selectedLetter, setSelectedLetter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [profile, setProfile] = useState("");
  const [concentration, setConcentration] = useState("");
  const productFiltersActive = Boolean((config.showSearch && search.trim()) || profile || concentration);
  const filtersActive = productFiltersActive || (config.showAlphabetFilter && selectedLetter !== "ALL");
  const clearFilters = () => {
    setSearch("");
    setSelectedLetter("ALL");
    setProfile("");
    setConcentration("");
  };

  const alphabet = useMemo(() => {
    const letters = new Set<string>();
    brands.forEach((b) => {
      const first = normalizeBrandSearch(b.name).charAt(0).toUpperCase();
      if (first >= "A" && first <= "Z") letters.add(first);
    });
    return ["ALL", ...Array.from(letters).sort()];
  }, [brands]);

  const sortedBrands = useMemo(() => {
    const list = [...brands];
    if (config.sortOrder === "az") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (config.sortOrder === "za") {
      list.sort((a, b) => b.name.localeCompare(a.name));
    }
    return list;
  }, [brands, config.sortOrder]);

  const filtered = useMemo(() => {
    return matchBrandDirectory(sortedBrands, {
      letter: config.showAlphabetFilter ? selectedLetter : "ALL",
      search: config.showSearch ? search : "",
      profile,
      concentration,
    });
  }, [sortedBrands, selectedLetter, search, profile, concentration, config.showAlphabetFilter, config.showSearch]);

  const filterOptions = useMemo(() => {
    const products = brands.flatMap((brand) => brand.products);
    const profiles = summarizeBrandStyles(products).sort((a, b) =>
      scentStyleLabel(a, locale).localeCompare(scentStyleLabel(b, locale), locale));
    const concentrations = [...new Set(products.map((product) => product.concentration))]
      .filter((key) => Object.hasOwn(brandConcentrations, key));
    return { profiles, concentrations };
  }, [brands, locale]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    filtered.forEach((entry) => {
      const key = normalizeBrandSearch(entry.brand.name).charAt(0).toUpperCase() || "#";
      const list = map.get(key) || [];
      list.push(entry);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const sectionGapClass =
    config.sectionSpacing === "spacious"
      ? "py-8 md:py-14 space-y-8"
      : config.sectionSpacing === "balanced"
        ? "py-6 md:py-10 space-y-6"
        : "py-5 md:py-8 space-y-5";

  const gapClass =
    config.itemSpacing === "spacious"
      ? "gap-4 sm:gap-5"
      : config.itemSpacing === "balanced"
        ? "gap-3 sm:gap-4"
        : "gap-2 sm:gap-3";

  const gridClass =
    config.layout === "list"
      ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-0.5"
      : `grid ${GRID_MOBILE_CLASSES[config.mobileColumns] || "grid-cols-2"} ${GRID_TABLET_CLASSES[config.tabletColumns] || "sm:grid-cols-3"} ${GRID_DESKTOP_CLASSES[config.desktopColumns] || "lg:grid-cols-5"} ${gapClass}`;

  const headingFontClass = config.headingTypography === "sans" ? "font-sans font-medium" : "font-serif font-normal";
  const headingText = isAr ? config.headingAr : config.headingEn;
  const subtitleText = isAr ? config.subtitleAr : config.subtitleEn;
  const descriptionText = isAr ? config.descriptionAr : config.descriptionEn;

  return (
    <div
      data-testid="brand-directory-root"
      data-layout={config.layout}
      data-display-mode={config.displayMode}
      className={`max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 ${sectionGapClass}`}
    >
      {/* Header */}
      <div className="pb-4 border-b border-luxury-border flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          {subtitleText && (
            <p className="text-[11px] uppercase tracking-[0.16em] text-luxury-muted">{subtitleText}</p>
          )}
          <h1 className={`${headingFontClass} text-2xl sm:text-3xl text-luxury-text`}>
            {headingText || c("Shop by Brand", "تسوق حسب العلامة التجارية")}
          </h1>
          {descriptionText && (
            <p className="text-xs sm:text-sm text-luxury-muted max-w-2xl pt-1">{descriptionText}</p>
          )}
        </div>
        {config.showBrandCount && (
          <div className="text-sm text-luxury-muted shrink-0" data-testid="brand-directory-count" role="status">
            <span className="font-medium text-luxury-text">{filtered.length}</span>{" "}
            {c(filtered.length === 1 ? "brand" : "brands", "علامة تجارية")}
          </div>
        )}
      </div>

      {/* Search & A-Z Filter Toolbar */}
      <section aria-label={c("Find a brand", "ابحث عن علامة تجارية")} className="space-y-3 border-b border-luxury-border pb-4">
        <div className="grid min-w-0 grid-cols-2 gap-2 md:flex md:flex-wrap md:items-end">
          {config.showSearch && (
            <label className="col-span-2 min-w-0 space-y-1 md:flex-1">
              <span className="text-sm font-medium">{c("Search", "بحث")}</span>
              <span className="relative block">
                <input
                  type="search"
                  maxLength={100}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label={c("Search brands or fragrances", "البحث بالعلامة التجارية أو العطر")}
                  placeholder={c("Brand or fragrance name", "اسم العلامة التجارية أو العطر")}
                  className="w-full h-11 ps-9 pe-3 text-base bg-luxury-surface border border-luxury-border text-luxury-text focus-visible:outline-2 focus-visible:outline-accent rounded-sm"
                />
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-luxury-muted" />
              </span>
            </label>
          )}
          {filterOptions.profiles.length > 0 && (
            <label className="min-w-0 space-y-1 md:w-44">
              <span className="text-sm font-medium">{c("Scent profile", "الطابع العطري")}</span>
              <select value={profile} onChange={(event) => setProfile(event.target.value)}
                className="block h-11 w-full rounded-sm border border-luxury-border bg-luxury-surface px-2 text-base focus-visible:outline-2 focus-visible:outline-accent">
                <option value="">{c("Any scent", "كل الروائح")}</option>
                {filterOptions.profiles.map((style) => <option key={style.slug} value={style.slug}>{scentStyleLabel(style, locale)}</option>)}
              </select>
            </label>
          )}
          {filterOptions.concentrations.length > 0 && (
            <label className="min-w-0 space-y-1 md:w-44">
              <span className="text-sm font-medium">{c("Concentration", "تركيز العطر")}</span>
              <select value={concentration} onChange={(event) => setConcentration(event.target.value)}
                className="block h-11 w-full rounded-sm border border-luxury-border bg-luxury-surface px-2 text-base focus-visible:outline-2 focus-visible:outline-accent">
                <option value="">{c("Any concentration", "كل التركيزات")}</option>
                {filterOptions.concentrations.map((key) => (
                  <option key={key} value={key}>{isAr ? brandConcentrations[key]?.nameAr : brandConcentrations[key]?.nameEn}</option>
                ))}
              </select>
            </label>
          )}
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="col-span-2 min-h-11 px-2 text-sm underline underline-offset-4">
              {c("Clear filters", "مسح الفلاتر")}
            </button>
          )}
        </div>
          {config.showAlphabetFilter && (
            <div role="group" aria-label={c("Filter by first letter", "تصفية حسب الحرف الأول")} className="flex min-w-0 items-center gap-1 overflow-x-auto w-full pb-1">
              {alphabet.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  aria-pressed={selectedLetter === letter}
                  onClick={() => setSelectedLetter(letter)}
                  className={`min-w-11 h-11 shrink-0 px-2 text-sm font-sans transition-colors rounded-sm ${
                    selectedLetter === letter
                      ? "bg-luxury-text text-luxury-canvas font-medium"
                      : "text-luxury-muted hover:text-luxury-text hover:bg-luxury-surface2"
                  }`}
                >
                  {letter === "ALL" ? c("All", "الكل") : letter}
                </button>
              ))}
            </div>
          )}
      </section>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center text-sm text-luxury-muted border border-luxury-border bg-luxury-surface rounded-sm">
          {c("No brands match. Try a different search or clear your filters.", "لا توجد علامات مطابقة. جرّب بحثاً آخر أو امسح الفلاتر.")}
        </div>
      ) : config.groupAlphabetically ? (
        <div className="space-y-7">
          {grouped.map(([letter, groupBrands]) => (
            <section key={letter} aria-label={letter} className="space-y-2.5">
              <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-luxury-muted pb-1 border-b border-luxury-border/70">
                {letter}
              </h2>
              <ul className={gridClass}>
                {groupBrands.map(({ brand, matches }) => (
                  <li key={brand.slug} className="min-w-0">
                    <BrandDirectoryCard brand={brand} matches={matches} filtered={productFiltersActive} config={config} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul aria-label={c("Brands directory", "دليل العلامات التجارية")} className={gridClass}>
          {filtered.map(({ brand, matches }) => (
            <li key={brand.slug} className="min-w-0">
              <BrandDirectoryCard brand={brand} matches={matches} filtered={productFiltersActive} config={config} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
