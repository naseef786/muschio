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
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [stepPx, setStepPx] = useState(0);
  const [maxOffsetPx, setMaxOffsetPx] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRowRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    axis: "pending" | "x" | "y";
    didDrag: boolean;
  } | null>(null);
  const suppressClickUntil = useRef(0);

  const total = slides.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;
  const isFullWidthBanner = slides.some((b) => b.bannerWidth === "FULL_WIDTH");
  const usePeekCards = total > 1 && carouselMode === "PEEK_CARDS" && !isFullWidthBanner;

  useEffect(() => {
    const pref = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(pref.matches);
    sync();
    pref.addEventListener("change", sync);
    return () => pref.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!usePeekCards) return;
    const viewport = viewportRef.current;
    const row = trackRowRef.current;
    if (!viewport || !row) return;

    const measure = () => {
      const first = row.children.item(0) as HTMLElement | null;
      const second = row.children.item(1) as HTMLElement | null;
      if (first && second) {
        const delta = Math.abs(second.getBoundingClientRect().left - first.getBoundingClientRect().left);
        setStepPx(delta);
      } else if (first) {
        setStepPx(first.getBoundingClientRect().width);
      }
      setMaxOffsetPx(Math.max(0, row.scrollWidth - viewport.clientWidth));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(row);
    measure();
    return () => observer.disconnect();
  }, [usePeekCards, total, variant]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (!autoplay || total <= 1 || isDragging || reduceMotion) return;
    const timer = setInterval(() => {
      if (document.hidden || viewportRef.current?.matches(":focus-within")) return;
      goNext();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [autoplay, intervalMs, total, isDragging, reduceMotion, goNext]);

  if (total === 0) return null;

  const activeSlide = slides[safeIndex]!;

  const finishGesture = (clientX?: number) => {
    const current = gesture.current;
    gesture.current = null;
    if (!current) return;

    if (current.axis === "x" && typeof clientX === "number") {
      const dx = clientX - current.startX;
      const elapsed = Math.max(1, Date.now() - current.startTime);
      const velocity = Math.abs(dx) / elapsed;
      const containerWidth = viewportRef.current?.clientWidth || 320;
      const threshold = Math.min(72, containerWidth * 0.16);

      if (Math.abs(dx) > threshold || (Math.abs(dx) > 22 && velocity > 0.3)) {
        if ((dx < 0) !== isAr) goNext();
        else goPrev();
      }
      if (current.didDrag) {
        suppressClickUntil.current = Date.now() + 250;
      }
    }

    setIsDragging(false);
    setDragOffset(0);
  };

  const dotsSlot = total > 1 ? (
    <div
      className={`mt-2.5 flex items-center justify-center gap-1.5 ${
        activeSlide.showBorder ? "pt-2 border-t border-luxury-border" : ""
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {slides.map((banner, index) => (
        <button
          key={banner.id || index}
          type="button"
          onClick={() => setActiveIndex(index)}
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
  ) : undefined;

  const directionSign = isAr ? 1 : -1;
  const clampedOffsetPx = usePeekCards
    ? Math.min(maxOffsetPx, safeIndex * stepPx)
    : 0;
  const trackTransform = usePeekCards
    ? `translate3d(${directionSign * clampedOffsetPx + dragOffset}px, 0, 0)`
    : `translate3d(calc(${directionSign * safeIndex * 100}% + ${dragOffset}px), 0, 0)`;

  const slideWidthClass = usePeekCards
    ? "w-[88%] sm:w-[70%] lg:w-[calc(50%-8px)] shrink-0"
    : "w-full shrink-0";

  return (
    <div
      ref={viewportRef}
      className={`${className} relative overflow-hidden touch-pan-y select-none ${
        total > 1 ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
      onPointerDown={(event) => {
        if (total <= 1 || event.button > 0) return;
        gesture.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startTime: Date.now(),
          axis: "pending",
          didDrag: false,
        };
      }}
      onPointerMove={(event) => {
        const current = gesture.current;
        if (!current || event.pointerId !== current.pointerId) return;
        const dx = event.clientX - current.startX;
        const dy = event.clientY - current.startY;

        if (current.axis === "pending") {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            current.axis = "y";
            gesture.current = null;
            return;
          }
          current.axis = "x";
          setIsDragging(true);
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch { }
        }

        if (current.axis === "x") {
          if (Math.abs(dx) > 6) current.didDrag = true;
          const atStartEdge = safeIndex === 0 && ((isAr && dx < 0) || (!isAr && dx > 0));
          const atEndEdge = safeIndex === total - 1 && ((isAr && dx > 0) || (!isAr && dx < 0));
          setDragOffset(atStartEdge || atEndEdge ? dx * 0.35 : dx);
        }
      }}
      onPointerUp={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          finishGesture(event.clientX);
        }
      }}
      onPointerCancel={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          finishGesture();
        }
      }}
      onClickCapture={(event) => {
        if (Date.now() < suppressClickUntil.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDragStart={(event) => {
        if (total > 1) event.preventDefault();
      }}
      aria-roledescription="carousel"
      aria-label={c("Featured Campaigns", "الحملات المميزة")}
    >
      <div
        ref={trackRowRef}
        className={`flex w-full items-stretch ${
          usePeekCards ? "gap-3 sm:gap-4 ps-4 sm:ps-6 lg:ps-10" : ""
        } ${
          isDragging || reduceMotion
            ? ""
            : "transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
        style={{ transform: trackTransform }}
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id || idx}
            className={slideWidthClass}
            aria-hidden={!usePeekCards && idx !== safeIndex}
          >
            <CampaignBannerView
              banner={slide}
              variant={variant}
              locale={locale}
              usePrimaryHeading={usePrimaryHeading && idx === 0}
              linkTabIndex={!usePeekCards && idx !== safeIndex ? -1 : undefined}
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
      {dotsSlot}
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
  const isPeekMulti = carouselMode === "PEEK_CARDS" && !isFullWidth && (mobileSlides.length > 1 || desktopSlides.length > 1);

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
