"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { customerCopy } from "../lib/customer-copy";
import { CampaignBannerView, type CampaignBannerData } from "./CampaignBannerView";

export type HeroSlideBanner = CampaignBannerData;

function BannerSlideTrack({
  slides,
  variant,
  locale,
  usePrimaryHeading,
  matchSlideHeights,
  className,
  autoplay,
  intervalMs,
  carouselMode = "PEEK_CARDS",
  defaultCtaEn,
  defaultCtaAr,
  defaultCtaUrl,
  fallbackEyebrowEn,
  fallbackEyebrowAr,
}: {
  slides: HeroSlideBanner[];
  variant: "desktop" | "mobile";
  locale: "en" | "ar";
  usePrimaryHeading: boolean;
  matchSlideHeights: boolean;
  className: string;
  autoplay: boolean;
  intervalMs: number;
  carouselMode?: "PEEK_CARDS" | "FULL_SLIDE";
  defaultCtaEn: string;
  defaultCtaAr: string;
  defaultCtaUrl: string;
  fallbackEyebrowEn?: string;
  fallbackEyebrowAr?: string;
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isMouseDragging, setIsMouseDragging] = useState(false);
  const [isProgrammaticScroll, setIsProgrammaticScroll] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const activeIndexRef = useRef(0);
  const isTouchingRef = useRef(false);
  const isHoveredRef = useRef(false);
  const lastManualInteractionRef = useRef(0);
  const programmaticTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startScrollLeft: number;
    didDrag: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);

  const total = slides.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;
  activeIndexRef.current = safeIndex;

  const isFullWidthBanner = slides.some((b) => b.bannerWidth === "FULL_WIDTH");
  const usePeekCards = total > 1 && carouselMode === "PEEK_CARDS" && !isFullWidthBanner;

  useEffect(() => {
    const pref = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(pref.matches);
    sync();
    pref.addEventListener?.("change", sync);
    return () => pref.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  const getSlideMetrics = useCallback(() => {
    const rail = viewportRef.current;
    if (!rail || rail.clientWidth <= 0) {
      return { offsets: [] as number[], maxScroll: 0 };
    }

    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const children = Array.from(rail.children).slice(0, total) as HTMLElement[];
    if (children.length === 0) {
      return { offsets: [] as number[], maxScroll };
    }

    const railRect = rail.getBoundingClientRect();
    const currentAbs = Math.abs(rail.scrollLeft);
    const rawOffsets = children.map((el) => {
      const rect = el.getBoundingClientRect();
      return isAr
        ? railRect.right - rect.right + currentAbs
        : rect.left - railRect.left + currentAbs;
    });

    const leadingPadding = Math.max(0, rawOffsets[0] || 0);
    const offsets = rawOffsets.map((raw) =>
      Math.min(maxScroll, Math.max(0, Math.round(raw - leadingPadding))),
    );

    return { offsets, maxScroll };
  }, [isAr, total]);

  const scrollToSlide = useCallback(
    (index: number, instant = false) => {
      const rail = viewportRef.current;
      if (!rail || rail.clientWidth <= 0 || total <= 1) return;

      const targetIndex = ((index % total) + total) % total;
      const { offsets, maxScroll } = getSlideMetrics();
      if (offsets.length === 0 || maxScroll <= 0) return;

      const targetOffset =
        targetIndex === total - 1
          ? maxScroll
          : Math.min(maxScroll, offsets[targetIndex] ?? 0);

      activeIndexRef.current = targetIndex;
      setActiveIndex(targetIndex);

      if (!instant && !reduceMotion) {
        setIsProgrammaticScroll(true);
        if (programmaticTimerRef.current !== null) {
          window.clearTimeout(programmaticTimerRef.current);
        }
        programmaticTimerRef.current = window.setTimeout(() => {
          setIsProgrammaticScroll(false);
          programmaticTimerRef.current = null;
        }, 600);
      }

      rail.scrollTo({
        left: isAr ? -targetOffset : targetOffset,
        behavior: instant || reduceMotion ? "auto" : "smooth",
      });
    },
    [getSlideMetrics, isAr, reduceMotion, total],
  );

  const handleScroll = useCallback(() => {
    const rail = viewportRef.current;
    if (!rail || rail.clientWidth <= 0 || total <= 1 || isProgrammaticScroll) return;

    const { offsets, maxScroll } = getSlideMetrics();
    if (offsets.length === 0 || maxScroll <= 0) return;

    const currentAbs = Math.abs(rail.scrollLeft);
    let nearestIndex = 0;
    let smallestDist = Infinity;

    offsets.forEach((offset, idx) => {
      const dist = Math.abs(offset - currentAbs);
      if (dist < smallestDist) {
        smallestDist = dist;
        nearestIndex = idx;
      }
    });

    if (nearestIndex !== activeIndexRef.current) {
      activeIndexRef.current = nearestIndex;
      setActiveIndex(nearestIndex);
    }
  }, [getSlideMetrics, isProgrammaticScroll, total]);

  useEffect(() => {
    if (!autoplay || total <= 1 || reduceMotion) return;

    const safeInterval = Math.max(2500, intervalMs);
    const timer = window.setInterval(() => {
      const rail = viewportRef.current;
      if (!rail || rail.clientWidth <= 0) return;
      if (document.hidden || isTouchingRef.current || isMouseDragging || isHoveredRef.current) return;
      if (Date.now() - lastManualInteractionRef.current < safeInterval) return;

      const { offsets, maxScroll } = getSlideMetrics();
      if (maxScroll <= 4 || offsets.length <= 1) return;

      const currentAbs = Math.abs(rail.scrollLeft);
      let nextIndex = (activeIndexRef.current + 1) % total;
      const candidateOffset = offsets[nextIndex] ?? 0;

      // In multi-card desktop view, if the next clamped offset is already reached, wrap back smoothly to slide 0.
      if (nextIndex !== 0 && candidateOffset <= currentAbs + 8) {
        nextIndex = 0;
      }

      scrollToSlide(nextIndex);
    }, safeInterval);

    return () => window.clearInterval(timer);
  }, [autoplay, intervalMs, total, reduceMotion, isMouseDragging, getSlideMetrics, scrollToSlide]);

  if (total === 0) return null;

  const activeSlide = slides[safeIndex]!;
  const stretchSlides = matchSlideHeights && total > 1;

  const slideWidthClass = usePeekCards
    ? "w-[88%] sm:w-[70%] lg:w-[calc(50%-8px)] shrink-0 snap-start"
    : "w-full shrink-0 snap-start";

  return (
    <div
      className={className}
      onMouseEnter={() => {
        if (window.matchMedia?.("(hover: hover)")?.matches) {
          isHoveredRef.current = true;
        }
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
      aria-roledescription="carousel"
      aria-label={c("Featured Campaigns", "الحملات المميزة")}
    >
      <div
        ref={viewportRef}
        onScroll={handleScroll}
        onTouchStart={() => {
          isTouchingRef.current = true;
          isHoveredRef.current = false;
          setIsProgrammaticScroll(false);
          lastManualInteractionRef.current = Date.now();
        }}
        onTouchEnd={() => {
          isTouchingRef.current = false;
          lastManualInteractionRef.current = Date.now();
        }}
        onTouchCancel={() => {
          isTouchingRef.current = false;
        }}
        onMouseDown={(event) => {
          if (total <= 1 || event.button !== 0 || !viewportRef.current) return;
          setIsProgrammaticScroll(false);
          dragStateRef.current = {
            startX: event.pageX,
            startScrollLeft: viewportRef.current.scrollLeft,
            didDrag: false,
          };
          setIsMouseDragging(true);
        }}
        onMouseMove={(event) => {
          const drag = dragStateRef.current;
          const rail = viewportRef.current;
          if (!drag || !rail) return;
          const walk = event.pageX - drag.startX;
          if (Math.abs(walk) > 6) {
            drag.didDrag = true;
            event.preventDefault();
            rail.scrollLeft = drag.startScrollLeft - walk;
          }
        }}
        onMouseUp={() => {
          if (dragStateRef.current?.didDrag) {
            suppressClickUntilRef.current = Date.now() + 220;
            lastManualInteractionRef.current = Date.now();
          }
          dragStateRef.current = null;
          setIsMouseDragging(false);
        }}
        onMouseLeave={() => {
          dragStateRef.current = null;
          setIsMouseDragging(false);
        }}
        onClickCapture={(event) => {
          if (Date.now() < suppressClickUntilRef.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onDragStart={(event) => {
          if (total > 1) event.preventDefault();
        }}
        style={{ WebkitOverflowScrolling: "touch" }}
        className={`no-scrollbar flex w-full items-stretch overflow-x-auto ${
          isProgrammaticScroll ? "snap-none" : "snap-x snap-mandatory"
        } ${
          isMouseDragging ? "cursor-grabbing select-none" : total > 1 ? "cursor-grab" : ""
        } ${
          usePeekCards
            ? "gap-3 sm:gap-4 ps-4 sm:ps-6 lg:ps-10 scroll-ps-4 sm:scroll-ps-6 lg:scroll-ps-10"
            : ""
        }`}
      >
        {slides.map((slide, idx) => (
          <div key={slide.id || idx} className={`${slideWidthClass}${stretchSlides ? " grid" : ""}`}>
            <CampaignBannerView
              banner={slide}
              variant={variant}
              locale={locale}
              usePrimaryHeading={usePrimaryHeading && idx === 0}
              fillSlide={stretchSlides}
              defaultCtaEn={defaultCtaEn}
              defaultCtaAr={defaultCtaAr}
              defaultCtaUrl={defaultCtaUrl}
              fallbackEyebrowEn={fallbackEyebrowEn}
              fallbackEyebrowAr={fallbackEyebrowAr}
            />
          </div>
        ))}
        {usePeekCards && <div aria-hidden="true" className="w-1 sm:w-2 lg:w-6 shrink-0" />}
      </div>

      {total > 1 && (
        <div
          className={`mt-2.5 flex items-center justify-center gap-1.5 ${
            activeSlide.showBorder ? "pt-2 border-t border-luxury-border" : ""
          }`}
        >
          {slides.map((banner, index) => (
            <button
              key={banner.id || index}
              type="button"
              onClick={() => {
                lastManualInteractionRef.current = Date.now();
                scrollToSlide(index);
              }}
              aria-label={`${c("Slide", "شريحة")} ${index + 1}`}
              aria-current={index === safeIndex ? "true" : undefined}
              className="grid min-h-8 min-w-5 place-items-center px-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span
                aria-hidden="true"
                className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  index === safeIndex
                    ? "w-6 bg-luxury-text"
                    : "w-1.5 bg-luxury-muted/40 hover:bg-luxury-muted/70"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function HeroBannerCarousel({
  banners,
  locale,
  autoplay = true,
  intervalMs = 5000,
  carouselMode = "PEEK_CARDS",
  isPrimaryHero = true,
  defaultCtaEn = "Explore Now",
  defaultCtaAr = "استكشف الآن",
  defaultCtaUrl = "/shop",
  fallbackEyebrowEn = "",
  fallbackEyebrowAr = "",
  sectionClassName,
}: {
  banners: HeroSlideBanner[];
  locale: "en" | "ar";
  autoplay?: boolean;
  intervalMs?: number;
  carouselMode?: "PEEK_CARDS" | "FULL_SLIDE";
  isPrimaryHero?: boolean;
  defaultCtaEn?: string;
  defaultCtaAr?: string;
  defaultCtaUrl?: string;
  fallbackEyebrowEn?: string;
  fallbackEyebrowAr?: string;
  sectionClassName?: string;
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const mobileSlides = banners.filter((b) => b.showOnMobile !== false);
  const desktopSlides = banners.filter((b) => b.showOnDesktop !== false);

  if (mobileSlides.length === 0 && desktopSlides.length === 0) return null;

  const widthModes = [...desktopSlides, ...mobileSlides].map((b) => b.bannerWidth);
  const isFullWidth = widthModes.includes("FULL_WIDTH");
  const isStandard1200 = widthModes.includes("STANDARD_1200");
  const isNarrow960 = widthModes.includes("NARROW_960");
  const isPeekMulti =
    carouselMode === "PEEK_CARDS" &&
    !isFullWidth &&
    (mobileSlides.length > 1 || desktopSlides.length > 1);

  const wrapperClass =
    sectionClassName ??
    (isFullWidth
      ? "w-full"
      : isPeekMulti
        ? "max-w-[1440px] mx-auto pt-3 md:pt-5"
        : isNarrow960
          ? "max-w-[960px] mx-auto px-4 sm:px-6 lg:px-10 pt-3 md:pt-5"
          : isStandard1200
            ? "max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 pt-3 md:pt-5"
            : "max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-3 md:pt-5");

  return (
    <section
      className={wrapperClass}
      style={{ marginTop: 0 }}
      aria-label={c("Featured Campaigns", "الحملات المميزة")}
    >
      <BannerSlideTrack
        slides={desktopSlides}
        variant="desktop"
        locale={locale}
        usePrimaryHeading={isPrimaryHero && desktopSlides.length > 0}
        matchSlideHeights={isPrimaryHero}
        autoplay={autoplay}
        intervalMs={intervalMs}
        carouselMode={carouselMode}
        defaultCtaEn={defaultCtaEn}
        defaultCtaAr={defaultCtaAr}
        defaultCtaUrl={defaultCtaUrl}
        fallbackEyebrowEn={fallbackEyebrowEn}
        fallbackEyebrowAr={fallbackEyebrowAr}
        className="hidden lg:block"
      />
      <BannerSlideTrack
        slides={mobileSlides}
        variant="mobile"
        locale={locale}
        usePrimaryHeading={isPrimaryHero && desktopSlides.length === 0}
        matchSlideHeights={isPrimaryHero}
        autoplay={autoplay}
        intervalMs={intervalMs}
        carouselMode={carouselMode}
        defaultCtaEn={defaultCtaEn}
        defaultCtaAr={defaultCtaAr}
        defaultCtaUrl={defaultCtaUrl}
        fallbackEyebrowEn={fallbackEyebrowEn}
        fallbackEyebrowAr={fallbackEyebrowAr}
        className="lg:hidden"
      />
    </section>
  );
}
