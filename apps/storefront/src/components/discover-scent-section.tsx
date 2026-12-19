"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { Link } from "../navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DEFAULT_SCENT_PROFILES } from "@muschio/types";
import { customerCopy } from "../lib/customer-copy";

export interface DiscoverScentSectionProps {
  locale: "en" | "ar";
  profiles?: any[];
  eyebrowEn?: string;
  eyebrowAr?: string;
  titleEn?: string;
  titleAr?: string;
  subtitleEn?: string;
  subtitleAr?: string;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=400&q=80";

export function DiscoverScentSection({
  locale,
  profiles,
  titleEn = "Discover Your Scent",
  titleAr = "اكتشف عالمك العطري",
}: DiscoverScentSectionProps) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const sliderRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [initialScrollLeft, setInitialScrollLeft] = useState(0);
  const [hasMoved, setHasMoved] = useState(false);

  // Merge live admin-managed profiles with defaults, filter hidden, and sort by admin display order
  const displayProfiles = React.useMemo(() => {
    let merged: any[];

    if (profiles && profiles.length > 0) {
      const liveMap = new Map<string, any>();
      profiles.forEach((p) => liveMap.set(p.slug, p));

      merged = DEFAULT_SCENT_PROFILES.map((def, idx) => {
        const live = liveMap.get(def.slug);
        return {
          ...def,
          ...(live || {}),
          sortOrder: live?.sortOrder ?? def.sortOrder ?? idx,
          isFeatured: live?.isFeatured !== undefined ? Boolean(live.isFeatured) : true,
          _fallbackIndex: idx,
        };
      });

      profiles.forEach((p, idx) => {
        if (!DEFAULT_SCENT_PROFILES.some((d) => d.slug === p.slug)) {
          merged.push({
            ...p,
            sortOrder: p.sortOrder ?? DEFAULT_SCENT_PROFILES.length + idx,
            isFeatured: p.isFeatured !== undefined ? Boolean(p.isFeatured) : true,
            _fallbackIndex: DEFAULT_SCENT_PROFILES.length + idx,
          });
        }
      });
    } else {
      merged = DEFAULT_SCENT_PROFILES.map((def, idx) => ({
        ...def,
        sortOrder: def.sortOrder ?? idx,
        isFeatured: true,
        _fallbackIndex: idx,
      }));
    }

    return merged
      .filter((profile) => profile.isFeatured !== false)
      .sort((a, b) => {
        const orderDiff = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
        if (orderDiff !== 0) return orderDiff;
        return (a._fallbackIndex ?? 0) - (b._fallbackIndex ?? 0);
      });
  }, [profiles]);

  const updateScrollState = useCallback(() => {
    const el = sliderRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;
    if (maxScroll <= 4) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }
    const currentScroll = Math.abs(scrollLeft);
    setCanScrollPrev(currentScroll > 6);
    setCanScrollNext(currentScroll < maxScroll - 6);
  }, []);

  useEffect(() => {
    const el = sliderRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, displayProfiles.length]);

  const scroll = (direction: "prev" | "next") => {
    const el = sliderRef.current;
    if (!el) return;
    const scrollAmount = Math.max(220, Math.floor(el.clientWidth * 0.65));
    const multiplier = direction === "next" ? 1 : -1;
    const rtlMultiplier = isAr ? -1 : 1;
    el.scrollBy({ left: scrollAmount * multiplier * rtlMultiplier, behavior: "smooth" });
  };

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

  if (displayProfiles.length === 0) {
    return null;
  }

  return (
    <section
      id="discover-scent"
      aria-label={c(titleEn, titleAr)}
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
        <h2 className="font-serif text-lg sm:text-2xl font-medium text-luxury-text tracking-tight leading-snug">
          {c(titleEn, titleAr)}
        </h2>

        {(canScrollPrev || canScrollNext) && (
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scroll("prev")}
              disabled={!canScrollPrev}
              aria-label={c("Previous scent families", "العائلات العطرية السابقة")}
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
              aria-label={c("Next scent families", "العائلات العطرية التالية")}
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

      {/* Single-Row Circular Image Track */}
      <div
        ref={sliderRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className={`flex items-start gap-4 sm:gap-5 lg:gap-6 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory py-1.5 -mx-1 px-1 ${
          isMouseDown ? "cursor-grabbing select-none" : "cursor-grab"
        }`}
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {displayProfiles.map((profile) => {
          const name = isAr ? profile.nameAr || profile.nameEn : profile.nameEn;

          return (
            <Link
              key={profile.slug}
              href={`/scent-profile/${profile.slug}`}
              onClick={(e) => {
                if (hasMoved) {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              draggable={false}
              className="group flex flex-col items-center shrink-0 snap-start w-[80px] sm:w-[96px] md:w-[104px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-luxury-canvas rounded-xl"
            >
              <div className="relative w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] md:w-[96px] md:h-[96px] rounded-full overflow-hidden bg-luxury-surface2 ring-1 ring-luxury-border/80 group-hover:ring-accent/70 group-hover:ring-2 shadow-sm transition-all duration-300">
                <Image
                  src={profile.imageUrl || FALLBACK_IMAGE}
                  alt={name}
                  fill
                  sizes="(max-width: 640px) 72px, (max-width: 768px) 88px, 96px"
                  className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                  draggable={false}
                />
              </div>

              <span className="mt-2.5 w-full text-center text-[11px] sm:text-xs font-medium text-luxury-text group-hover:text-accent transition-colors leading-tight line-clamp-2">
                {name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
