"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { Link } from "../navigation";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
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
  ctaTextEn?: string;
  ctaTextAr?: string;
  ctaUrl?: string;
  showProfileHints?: boolean;
}

export function DiscoverScentSection({
  locale,
  profiles,
  eyebrowEn,
  eyebrowAr,
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  ctaTextEn,
  ctaTextAr,
  ctaUrl,
  showProfileHints = true,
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

  // Render strictly admin-published profiles from the backend; never merge static defaults
  const displayProfiles = React.useMemo(() => {
    if (!Array.isArray(profiles) || profiles.length === 0) return [];
    return [...profiles]
      .filter((profile) => profile && profile.slug && profile.isFeatured === true)
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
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

  const resolvedEyebrow = eyebrowEn || eyebrowAr ? c(eyebrowEn || "", eyebrowAr || "") : "";
  const resolvedTitle = titleEn || titleAr ? c(titleEn || "", titleAr || "") : "";
  const resolvedSubtitle = subtitleEn || subtitleAr ? c(subtitleEn || "", subtitleAr || "") : "";
  const resolvedCtaText = ctaTextEn || ctaTextAr ? c(ctaTextEn || "", ctaTextAr || "") : "";

  return (
    <section
      id="discover-scent"
      aria-label={resolvedTitle || c("Discover Your Scent", "اكتشف عالمك العطري")}
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10"
    >
      {/* Compact Header */}
      <div className="flex items-end justify-between gap-3 mb-4 sm:mb-5">
        <div className="min-w-0">
          {resolvedEyebrow && (
            <span className="eyebrow text-accent mb-1">{resolvedEyebrow}</span>
          )}
          {resolvedTitle && (
            <h2 className="font-serif text-lg sm:text-2xl font-medium text-luxury-text tracking-tight leading-snug">
              {resolvedTitle}
            </h2>
          )}
          {resolvedSubtitle && (
            <p className="mt-1 text-xs sm:text-sm text-luxury-muted max-w-2xl leading-relaxed">
              {resolvedSubtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {resolvedCtaText && ctaUrl && (
            <Link
              href={ctaUrl}
              className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-medium text-luxury-text hover:text-accent transition-colors whitespace-nowrap py-1"
            >
              <span>{resolvedCtaText}</span>
              <ArrowRight size={13} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
            </Link>
          )}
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
          const rawHint = isAr
            ? String(profile.descriptionAr || "").trim()
            : String(profile.descriptionEn || "").trim();
          const shortHint = rawHint ? rawHint.split(/[.؛;]/)[0]?.trim() || rawHint : "";

          return (
            <Link
              key={profile.slug}
              href={`/scent-profile/${profile.slug}`}
              title={rawHint || undefined}
              onClick={(e) => {
                if (hasMoved) {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              draggable={false}
              className="group flex flex-col items-center shrink-0 min-w-0 overflow-hidden snap-start w-[104px] sm:w-[116px] md:w-[124px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-luxury-canvas rounded-xl"
            >
              <div className="relative w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] md:w-[96px] md:h-[96px] rounded-full overflow-hidden bg-luxury-surface2 ring-1 ring-luxury-border/80 group-hover:ring-accent/70 group-hover:ring-2 shadow-sm transition-all duration-300 flex items-center justify-center">
                {profile.imageUrl ? (
                  <Image
                    src={profile.imageUrl}
                    alt={name}
                    fill
                    sizes="(max-width: 640px) 72px, (max-width: 768px) 88px, 96px"
                    className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                    draggable={false}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full opacity-70"
                    style={{ backgroundColor: profile.colorHex || "#737373" }}
                  />
                )}
              </div>

              <span className="mt-2.5 w-full text-center text-[11px] sm:text-xs font-medium text-luxury-text group-hover:text-accent transition-colors leading-tight line-clamp-2">
                {name}
              </span>
              {showProfileHints && shortHint && (
                <span className="mt-1 w-full text-center text-[11px] text-luxury-muted leading-snug line-clamp-2 break-words">
                  {shortHint}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
