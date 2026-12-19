"use client";

import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { CollectionOverrideEntry } from "@muschio/types";
import { Link } from "../navigation";
import { ProductCard, ProductCardProps } from "./product-card";
import { customerCopy } from "../lib/customer-copy";
import { useCollectionTemplate } from "../context/storefront-design-context";

const DESKTOP_GRID_CLASSES: Record<number, string> = {
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

export interface CollectionSliderProps {
  collectionId?: string | null;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  viewAllHref?: string;
  viewAllText?: string;
  products: ProductCardProps[];
  collections?: Array<{
    id: string;
    nameEn: string;
    nameAr: string;
    slug?: string;
    descriptionEn?: string;
    descriptionAr?: string;
    products: ProductCardProps[];
  }>;
  locale: "en" | "ar";
  enableTabs?: boolean;
  showAllTab?: boolean;
  disableAutoTabs?: boolean;
  className?: string;
  overrideConfig?: Partial<CollectionOverrideEntry> | null;
}

export function CollectionSlider({
  collectionId,
  title,
  subtitle,
  eyebrow,
  viewAllHref = "/shop",
  viewAllText,
  products,
  collections,
  locale,
  enableTabs = true,
  showAllTab = true,
  disableAutoTabs = false,
  className = "",
  overrideConfig,
}: CollectionSliderProps) {
  const isAr = locale === "ar";
  const c = (en: string, arText: string) => customerCopy(en, arText, isAr);

  const contextTemplate = useCollectionTemplate(collectionId);
  const template = overrideConfig?.overrideEnabled
    ? { ...contextTemplate, ...overrideConfig }
    : contextTemplate;

  const sliderRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [activeDot, setActiveDot] = useState(0);

  const validCollections = useMemo(
    () => (collections || []).filter((col) => col.products && col.products.length > 0),
    [collections],
  );

  const tabs = useMemo(() => {
    const baseTabs = showAllTab
      ? [{ id: "all", labelEn: "All Fragrances", labelAr: "جميع العطور" }]
      : [];

    if (validCollections.length > 0) {
      return [
        ...baseTabs,
        ...validCollections.map((col) => ({
          id: col.id,
          labelEn: col.nameEn,
          labelAr: col.nameAr,
        })),
      ];
    }

    if (disableAutoTabs) {
      return baseTabs;
    }

    const availableTabs = [...baseTabs];

    const hasExtraits = products.some((p) => {
      const conc = (p.concentration || "").toLowerCase();
      const name = `${p.nameEn} ${p.nameAr || ""}`.toLowerCase();
      return conc.includes("extrait") || name.includes("extrait");
    });
    if (hasExtraits) {
      availableTabs.push({ id: "extraits", labelEn: "Extraits de Parfum", labelAr: "خلاصات العطور" });
    }

    const hasOuds = products.some((p) => {
      const conc = (p.concentration || "").toLowerCase();
      const name = `${p.nameEn} ${p.nameAr || ""}`.toLowerCase();
      return (
        conc.includes("attar") ||
        name.includes("oud") ||
        name.includes("attar") ||
        name.includes("عود") ||
        name.includes("دهن")
      );
    });
    if (hasOuds) {
      availableTabs.push({ id: "rare-attars", labelEn: "Aged Attars & Ouds", labelAr: "الأدهان والعود المعتق" });
    }

    const hasPrivate = products.some((p) => {
      const badge = (p.badge || "").toLowerCase();
      const conc = (p.concentration || "").toLowerCase();
      return badge.includes("private") || badge.includes("haute") || conc.includes("parfum") || conc.includes("pure");
    });
    if (hasPrivate) {
      availableTabs.push({ id: "private-blend", labelEn: "Private Blends", labelAr: "المجموعات الخاصة" });
    }

    return availableTabs;
  }, [validCollections, products, showAllTab, disableAutoTabs]);

  useEffect(() => {
    if (!enableTabs || tabs.length === 0) return;
    if (!tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(tabs[0]!.id);
    }
  }, [enableTabs, tabs, activeTab]);

  const displayProducts = useMemo(() => {
    let baseList = products;
    if (enableTabs && activeTab !== "all") {
      if (validCollections.length > 0) {
        const matchedCollection = validCollections.find((col) => col.id === activeTab);
        if (matchedCollection && matchedCollection.products?.length > 0) {
          baseList = matchedCollection.products;
        }
      } else {
        baseList = products.filter((p) => {
          const conc = (p.concentration || "").toLowerCase();
          const badge = (p.badge || "").toLowerCase();
          const name = `${p.nameEn} ${p.nameAr || ""}`.toLowerCase();
          if (activeTab === "extraits") return conc.includes("extrait") || name.includes("extrait");
          if (activeTab === "rare-attars") {
            return (
              conc.includes("attar") ||
              name.includes("oud") ||
              name.includes("attar") ||
              name.includes("عود") ||
              name.includes("دهن")
            );
          }
          if (activeTab === "private-blend") {
            return badge.includes("private") || badge.includes("haute") || conc.includes("parfum") || conc.includes("pure");
          }
          return true;
        });
      }
    }

    const sortMode = overrideConfig?.productSort;
    let arranged = [...baseList];
    if (sortMode === "price_asc") {
      arranged.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (sortMode === "price_desc") {
      arranged.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (sortMode === "title_az") {
      arranged.sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    }
    if (overrideConfig?.productLimit) {
      arranged = arranged.slice(0, overrideConfig.productLimit);
    }
    return arranged;
  }, [products, validCollections, activeTab, enableTabs, overrideConfig?.productSort, overrideConfig?.productLimit]);

  useEffect(() => {
    if (sliderRef.current) {
      sliderRef.current.scrollTo({ left: 0, behavior: "smooth" });
    }
  }, [activeTab]);

  const updateScrollState = useCallback(() => {
    const el = sliderRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;
    if (maxScroll <= 4) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      setActiveDot(0);
      return;
    }
    const currentScroll = Math.abs(scrollLeft);
    setCanScrollPrev(currentScroll > 8);
    setCanScrollNext(currentScroll < maxScroll - 8);
    const pct = Math.min(1, Math.max(0, currentScroll / maxScroll));
    setActiveDot(Math.round(pct * 2));
  }, []);

  useEffect(() => {
    const el = sliderRef.current;
    if (!el || template.layout !== "carousel") return;
    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, displayProducts.length, template.layout]);

  // Optional autoplay (disabled by default)
  useEffect(() => {
    if (!template.autoplay || template.layout !== "carousel") return;
    const el = sliderRef.current;
    if (!el) return;
    const id = window.setInterval(() => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      const maxScroll = scrollWidth - clientWidth;
      if (maxScroll <= 8) return;
      if (Math.abs(scrollLeft) >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        const delta = Math.max(220, Math.floor(clientWidth * 0.7)) * (isAr ? -1 : 1);
        el.scrollBy({ left: delta, behavior: "smooth" });
      }
    }, 5500);
    return () => window.clearInterval(id);
  }, [template.autoplay, template.layout, isAr]);

  const scroll = (direction: "prev" | "next") => {
    const el = sliderRef.current;
    if (!el) return;
    const scrollAmount = Math.max(220, Math.floor(el.clientWidth * 0.72));
    const multiplier = direction === "next" ? 1 : -1;
    const rtlMultiplier = isAr ? -1 : 1;
    el.scrollBy({ left: scrollAmount * multiplier * rtlMultiplier, behavior: "smooth" });
  };

  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [initialScrollLeft, setInitialScrollLeft] = useState(0);
  const [hasMoved, setHasMoved] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!sliderRef.current) return;
    setIsMouseDown(true);
    setStartX(e.pageX - sliderRef.current.offsetLeft);
    setInitialScrollLeft(sliderRef.current.scrollLeft);
    setHasMoved(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown || !sliderRef.current) return;
    const x = e.pageX - sliderRef.current.offsetLeft;
    const walk = (x - startX) * 1.4;
    if (Math.abs(walk) > 8) {
      setHasMoved(true);
      e.preventDefault();
      sliderRef.current.scrollLeft = initialScrollLeft - walk;
    }
  };

  const handleMouseUpOrLeave = () => {
    setIsMouseDown(false);
    setTimeout(() => setHasMoved(false), 120);
  };

  const titleSizeClass =
    template.titleSize === "lg"
      ? "text-2xl sm:text-3xl"
      : template.titleSize === "sm"
        ? "text-base sm:text-lg"
        : "text-lg sm:text-2xl";

  const titleWeightClass =
    template.titleWeight === "semibold"
      ? "font-semibold"
      : template.titleWeight === "medium"
        ? "font-medium"
        : "font-normal";

  const resolvedViewAllHref = overrideConfig?.viewAllHref || viewAllHref || "/shop";
  const resolvedViewAllLabel =
    viewAllText || c(template.viewAllLabelEn || "View All", template.viewAllLabelAr || "عرض الكل");

  const cardGapPx =
    template.cardSpacing === "spacious" ? 20 : template.cardSpacing === "balanced" ? 16 : 12;

  const spacingClass =
    template.sectionSpacing === "spacious"
      ? "space-y-6"
      : template.sectionSpacing === "balanced"
        ? "space-y-4"
        : "space-y-3";

  const gridColsMobile =
    template.mobileGridColumns === 1
      ? "grid-cols-1"
      : template.mobileGridColumns === 3
        ? "grid-cols-3"
        : "grid-cols-2";

  const arrowsVisibleClass =
    template.showMobileArrows && template.showDesktopArrows
      ? "flex"
      : template.showDesktopArrows
        ? "hidden md:flex"
        : template.showMobileArrows
          ? "flex md:hidden"
          : "hidden";

  return (
    <section
      data-testid="collection-section"
      data-layout={template.layout}
      className={`w-full ${spacingClass} ${className}`}
    >
      {/* Unified Compact Header */}
      <div
        className={`flex ${
          template.viewAllPosition === "below"
            ? "flex-col items-start gap-1.5"
            : "flex-row items-center justify-between gap-3"
        } ${template.headerStyle === "editorial" ? "pb-4 border-b border-luxury-border" : "pb-1"}`}
      >
        <div className="min-w-0 flex-1">
          {template.showEyebrow && eyebrow && (
            <span className="block text-[10px] uppercase tracking-[0.18em] text-luxury-muted mb-1 truncate">
              {eyebrow}
            </span>
          )}
          {title && (
            <h2
              data-testid="collection-section-title"
              className={`font-serif ${titleSizeClass} ${titleWeightClass} text-luxury-text tracking-tight leading-snug line-clamp-2`}
            >
              {title}
            </h2>
          )}
          {template.showDescription && subtitle && (
            <p className="text-xs text-luxury-muted mt-1 max-w-xl leading-relaxed font-sans">
              {subtitle}
            </p>
          )}
        </div>

        {(template.showViewAll || template.layout === "carousel") && (
          <div className="flex items-center gap-2.5 shrink-0">
            {template.showViewAll && resolvedViewAllHref && (
              <Link
                data-testid="collection-view-all"
                href={resolvedViewAllHref}
                className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-medium text-luxury-text hover:text-accent transition-colors whitespace-nowrap py-1"
              >
                <span>{resolvedViewAllLabel}</span>
                <ArrowRight size={13} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
              </Link>
            )}

            {template.layout === "carousel" && (
              <div className={`${arrowsVisibleClass} items-center gap-1.5 ps-2 border-s border-luxury-border`}>
                <button
                  type="button"
                  onClick={() => scroll("prev")}
                  disabled={!canScrollPrev}
                  aria-label={c("Previous products", "المنتجات السابقة")}
                  className={`w-8 h-8 rounded-full border border-luxury-border flex items-center justify-center transition-colors ${
                    canScrollPrev
                      ? "text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2 cursor-pointer"
                      : "text-luxury-muted/35 border-luxury-border/50 cursor-not-allowed"
                  }`}
                >
                  <ChevronLeft size={15} className="rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll("next")}
                  disabled={!canScrollNext}
                  aria-label={c("Next products", "المنتجات التالية")}
                  className={`w-8 h-8 rounded-full border border-luxury-border flex items-center justify-center transition-colors ${
                    canScrollNext
                      ? "text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2 cursor-pointer"
                      : "text-luxury-muted/35 border-luxury-border/50 cursor-not-allowed"
                  }`}
                >
                  <ChevronRight size={15} className="rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Optional Filter Pills */}
      {template.showFilters && enableTabs && (tabs.length > 1 || (disableAutoTabs && !showAllTab && tabs.length === 1)) && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "bg-luxury-text text-luxury-canvas font-medium"
                    : "bg-luxury-surface border border-luxury-border text-luxury-muted hover:text-luxury-text"
                }`}
              >
                {c(tab.labelEn, tab.labelAr)}
              </button>
            );
          })}
        </div>
      )}

      {/* Body: Empty, Carousel, or Grid */}
      {displayProducts.length === 0 ? (
        <div className="py-12 text-center border border-luxury-border bg-luxury-surface rounded-sm text-xs text-luxury-muted">
          {c("No fragrances are currently available in this collection.", "لا توجد عطور متوفرة حالياً في هذه المجموعة.")}
        </div>
      ) : template.layout === "grid" ? (
        <div className={`grid ${gridColsMobile} md:grid-cols-3 ${DESKTOP_GRID_CLASSES[Math.min(6, Math.max(3, template.desktopCards || 4))] || "lg:grid-cols-4"} gap-3 sm:gap-5`}>
          {displayProducts.map((product) => (
            <ProductCard
              key={product.slug}
              slug={product.slug}
              nameEn={product.nameEn}
              nameAr={product.nameAr}
              brand={product.brand}
              concentration={product.concentration}
              price={product.price}
              compareAtPrice={product.compareAtPrice}
              variants={product.variants}
              image={product.image}
              secondaryImage={product.secondaryImage}
              images={product.images}
              badge={product.badge}
              locale={locale}
              templateOverride={template}
            />
          ))}
        </div>
      ) : (
        <div>
          <div
            ref={sliderRef}
            data-testid="collection-carousel-track"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className={`flex overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory touch-auto py-1 ${
              isMouseDown ? "cursor-grabbing select-none" : "cursor-grab"
            }`}
            style={{
              gap: `${cardGapPx}px`,
              WebkitOverflowScrolling: "touch",
              ["--cards-sm" as any]: template.smallMobileCards,
              ["--cards-md" as any]: template.standardMobileCards,
              ["--cards-tb" as any]: template.tabletCards,
              ["--cards-dt" as any]: template.desktopCards,
              ["--card-gap" as any]: `${cardGapPx}px`,
            }}
          >
            {displayProducts.map((product) => (
              <div
                key={product.slug}
                className="muschio-carousel-card flex flex-col"
                onClickCapture={(e) => {
                  if (hasMoved) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
              >
                <ProductCard
                  slug={product.slug}
                  nameEn={product.nameEn}
                  nameAr={product.nameAr}
                  brand={product.brand}
                  concentration={product.concentration}
                  price={product.price}
                  compareAtPrice={product.compareAtPrice}
                  variants={product.variants}
                  image={product.image}
                  secondaryImage={product.secondaryImage}
                  images={product.images}
                  badge={product.badge}
                  locale={locale}
                  templateOverride={template}
                />
              </div>
            ))}
          </div>

          {template.showPagination && displayProducts.length > 2 && (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className={`h-1 rounded-full transition-all ${
                    activeDot === dot ? "w-4 bg-luxury-text" : "w-1.5 bg-luxury-borderBold"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
