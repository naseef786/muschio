"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { BrandDirectoryConfig } from "@muschio/types";
import { Link } from "../navigation";
import { useStorefrontDesign } from "../context/storefront-design-context";
import { customerCopy } from "../lib/customer-copy";
import { isValidBrandLogoUrl } from "./BrandLogoOrName";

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
  productCount?: number;
}

function BrandDirectoryCard({
  brand,
  config,
  locale,
}: {
  brand: DirectoryBrandItem;
  config: BrandDirectoryConfig;
  locale: "en" | "ar";
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const [logoFailed, setLogoFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const hasValidLogo =
    (config.displayMode === "logo_and_name" ||
      config.displayMode === "logo_only" ||
      config.showLogo) &&
    isValidBrandLogoUrl(brand.logoUrl) &&
    !logoFailed;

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

  const logoHeightClass =
    config.logoSize === "sm"
      ? "max-h-6 max-w-[104px]"
      : config.logoSize === "lg"
        ? "max-h-10 max-w-[156px]"
        : "max-h-8 max-w-[128px]";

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

  const descriptionText = isAr ? brand.descriptionAr || brand.descriptionEn : brand.descriptionEn || brand.descriptionAr;

  return (
    <Link
      href={`/brands/${brand.slug}`}
      aria-label={c(`Explore ${brand.name}`, `استكشف ${brand.name}`)}
      className={`group flex flex-col justify-between gap-2 w-full min-w-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${paddingClass} ${borderClass} ${alignClass}`}
    >
      {hasValidImage && (
        <div className={`relative w-full ${imageRatioClass} bg-luxury-surface2 overflow-hidden rounded-sm mb-1`}>
          <img
            src={brand.heroImageUrl!.trim()}
            alt={brand.name}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      )}

      <div className={`flex items-center justify-between gap-3 w-full ${config.nameAlignment === "center" ? "flex-col" : ""}`}>
        <div className={`flex items-center gap-3 min-w-0 ${config.nameAlignment === "center" ? "justify-center flex-col" : ""}`}>
          {hasValidLogo && (
            <img
              src={brand.logoUrl!.trim()}
              alt={brand.name}
              loading="lazy"
              onError={() => setLogoFailed(true)}
              className={`${logoHeightClass} w-auto object-contain shrink-0`}
            />
          )}
          {showName && (
            <span className="text-sm sm:text-[15px] font-medium text-luxury-text group-hover:text-accent transition-colors truncate">
              {brand.name}
            </span>
          )}
        </div>

        {config.nameAlignment !== "center" && (
          <ArrowRight
            size={14}
            aria-hidden="true"
            className="shrink-0 text-luxury-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-luxury-text rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
          />
        )}
      </div>

      {(config.showCountry || config.showClassification || (config.showDescriptions && descriptionText)) && (
        <div className="space-y-1 w-full">
          {(config.showCountry || config.showClassification) && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-luxury-muted uppercase tracking-wider">
              {config.showClassification && brand.type && <span>{brand.type}</span>}
              {config.showCountry && brand.countryOfOrigin && (
                <span>{brand.countryOfOrigin.split(",")[0]?.trim()}</span>
              )}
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

  const alphabet = useMemo(() => {
    const letters = new Set<string>();
    brands.forEach((b) => {
      const first = b.name.trim().charAt(0).toUpperCase();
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
    return sortedBrands.filter((brand) => {
      const firstLetter = brand.name.trim().charAt(0).toUpperCase();
      if (config.showAlphabetFilter && selectedLetter !== "ALL" && firstLetter !== selectedLetter) {
        return false;
      }
      if (config.showSearch && search.trim()) {
        const q = search.trim().toLowerCase();
        if (!brand.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [sortedBrands, selectedLetter, search, config.showAlphabetFilter, config.showSearch]);

  const grouped = useMemo(() => {
    const map = new Map<string, DirectoryBrandItem[]>();
    filtered.forEach((brand) => {
      const key = brand.name.trim().charAt(0).toUpperCase() || "#";
      const list = map.get(key) || [];
      list.push(brand);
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
            {headingText || c("Explore the Houses", "استكشف دور العطور")}
          </h1>
          {descriptionText && (
            <p className="text-xs sm:text-sm text-luxury-muted max-w-2xl pt-1">{descriptionText}</p>
          )}
        </div>
        {config.showBrandCount && (
          <div className="text-xs text-luxury-muted shrink-0" data-testid="brand-directory-count">
            <span className="font-medium text-luxury-text">{filtered.length}</span>{" "}
            {c("Brands", "علامة تجارية")}
          </div>
        )}
      </div>

      {/* Search & A-Z Filter Toolbar */}
      {(config.showAlphabetFilter || config.showSearch) && (
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 pb-3 border-b border-luxury-border">
          {config.showAlphabetFilter && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full md:w-auto pb-1 md:pb-0">
              {alphabet.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setSelectedLetter(letter)}
                  className={`min-w-[30px] h-8 px-2 text-xs font-sans transition-colors rounded-sm ${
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

          {config.showSearch && (
            <div className="relative w-full md:w-64 ms-auto">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={c("Search brands", "البحث في العلامات التجارية")}
                placeholder={c("Search brands…", "ابحث عن علامة…")}
                className="w-full h-9 ps-8 pe-3 text-xs bg-luxury-surface border border-luxury-border text-luxury-text focus:outline-none focus:border-luxury-borderBold rounded-sm"
              />
              <Search size={14} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-luxury-muted" />
            </div>
          )}
        </div>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center text-xs text-luxury-muted border border-luxury-border bg-luxury-surface rounded-sm">
          {c("No brands found matching your search.", "لم يتم العثور على علامات تجارية مطابقة للبحث.")}
        </div>
      ) : config.groupAlphabetically ? (
        <div className="space-y-7">
          {grouped.map(([letter, groupBrands]) => (
            <section key={letter} aria-label={letter} className="space-y-2.5">
              <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-luxury-muted pb-1 border-b border-luxury-border/70">
                {letter}
              </h2>
              <ul className={gridClass}>
                {groupBrands.map((brand) => (
                  <li key={brand.slug} className="min-w-0">
                    <BrandDirectoryCard brand={brand} config={config} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul aria-label={c("Brands directory", "دليل العلامات التجارية")} className={gridClass}>
          {filtered.map((brand) => (
            <li key={brand.slug} className="min-w-0">
              <BrandDirectoryCard brand={brand} config={config} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
