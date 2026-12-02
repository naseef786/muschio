"use client";

import React, { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import { ArrowUpRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { Link } from "../navigation";
import { customerCopy } from "../lib/customer-copy";

export interface HeroSlideBanner {
  id?: string;
  eyebrowEn?: string | null;
  eyebrowAr?: string | null;
  titleEn: string;
  titleAr: string;
  subtitleEn?: string | null;
  subtitleAr?: string | null;
  ctaTextEn?: string | null;
  ctaTextAr?: string | null;
  ctaUrl?: string | null;
  secondaryCtaTextEn?: string | null;
  secondaryCtaTextAr?: string | null;
  secondaryCtaUrl?: string | null;
  imageUrl: string;
  mobileImageUrl?: string | null;
  overlayLabelEn?: string | null;
  overlayLabelAr?: string | null;
  mobileImagePosition?: "TOP" | "BOTTOM";
  desktopImagePosition?: "LEFT" | "RIGHT";
  showOnMobile?: boolean;
  showOnDesktop?: boolean;
}

function HeroCarouselTrack({
  slides,
  variant,
  locale,
  usePrimaryHeading,
  className,
}: {
  slides: HeroSlideBanner[];
  variant: "desktop" | "mobile";
  locale: "en" | "ar";
  usePrimaryHeading: boolean;
  className: string;
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const total = slides.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (total <= 1 || isPaused) return;
    const timer = setInterval(goNext, 6000);
    return () => clearInterval(timer);
  }, [total, isPaused, goNext]);

  if (total === 0) return null;

  const slide = slides[safeIndex]!;
  const rawTitle = isAr
    ? slide.titleAr || slide.titleEn
    : slide.titleEn || slide.titleAr;
  const titleParts = rawTitle.split("|").map((s) => s.trim());
  const titleMain = titleParts[0] || "";
  const titleEm = titleParts[1] || "";

  const eyebrow = c(slide.eyebrowEn || "", slide.eyebrowAr || "");
  const subtitle = c(slide.subtitleEn || "", slide.subtitleAr || "");
  const ctaText = c(slide.ctaTextEn || "", slide.ctaTextAr || "");
  const ctaUrl = slide.ctaUrl || "/shop";
  const secCtaText = c(slide.secondaryCtaTextEn || "", slide.secondaryCtaTextAr || "");
  const secCtaUrl = slide.secondaryCtaUrl || "/discover/ai";
  const overlayLabel = c(slide.overlayLabelEn || "", slide.overlayLabelAr || "");

  const mobileImgPos = slide.mobileImagePosition === "TOP" ? "TOP" : "BOTTOM";
  const desktopImgPos = slide.desktopImagePosition === "LEFT" ? "LEFT" : "RIGHT";
  const trackImage = variant === "mobile" ? slide.mobileImageUrl || slide.imageUrl : slide.imageUrl;
  const HeadingTag = usePrimaryHeading ? "h1" : "h2";

  return (
    <div
      className={className}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label={c("Featured Campaigns", "الحملات المميزة")}
    >
      <div className="relative border border-luxury-border bg-luxury-surface overflow-hidden group">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Copy */}
          <div
            className={`lg:col-span-5 p-8 sm:p-12 lg:p-16 flex flex-col justify-center items-start space-y-6 ${
              mobileImgPos === "TOP" ? "order-2" : "order-1"
            } ${desktopImgPos === "LEFT" ? "lg:order-2" : "lg:order-1"}`}
          >
            {eyebrow && <span className="eyebrow text-accent">{eyebrow}</span>}
            <HeadingTag className="font-serif text-4xl sm:text-5xl lg:text-6xl text-luxury-text font-normal leading-[1.05]">
              {titleMain}
              {titleEm ? " " : ""}
              {titleEm && <em className="italic font-serif">{titleEm}</em>}
            </HeadingTag>
            {subtitle && (
              <p className="text-xs sm:text-sm text-luxury-muted leading-relaxed max-w-md">
                {subtitle}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {ctaText && (
                <Link href={ctaUrl} className="editorial-button">
                  <span>{ctaText}</span>
                  <ArrowUpRight size={16} />
                </Link>
              )}
              {secCtaText && (
                <Link href={secCtaUrl} className="editorial-button-secondary">
                  <Sparkles size={14} className="text-accent" />
                  <span>{secCtaText}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Image */}
          <div
            className={`lg:col-span-7 relative min-h-[340px] sm:min-h-[380px] lg:min-h-[520px] bg-luxury-surface2 ${
              mobileImgPos === "TOP" ? "order-1" : "order-2"
            } ${desktopImgPos === "LEFT" ? "lg:order-1" : "lg:order-2"}`}
          >
            <Image
              src={trackImage}
              alt={rawTitle.replace("|", " ")}
              fill
              priority={variant === "desktop"}
              sizes={variant === "mobile" ? "100vw" : "60vw"}
              className="object-cover"
            />
            {overlayLabel && (
              <div className="absolute bottom-4 start-4 bg-luxury-surface/90 px-3 py-1.5 text-[10px] font-sans uppercase tracking-[0.16em] text-luxury-text border border-luxury-border">
                {overlayLabel}
              </div>
            )}
          </div>
        </div>

        {/* Multi-Slide Carousel Controls */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={c("Previous banner", "البانر السابق")}
              className="absolute top-1/2 -translate-y-1/2 start-3 z-20 w-9 h-9 rounded-full bg-luxury-surface/90 border border-luxury-border text-luxury-text flex items-center justify-center shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:border-luxury-text"
            >
              <ChevronLeft size={16} className="rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={c("Next banner", "البانر التالي")}
              className="absolute top-1/2 -translate-y-1/2 end-3 z-20 w-9 h-9 rounded-full bg-luxury-surface/90 border border-luxury-border text-luxury-text flex items-center justify-center shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:border-luxury-text"
            >
              <ChevronRight size={16} className="rtl:rotate-180" />
            </button>

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-luxury-surface/85 backdrop-blur-sm px-2.5 py-1.5 rounded-full border border-luxury-border">
              {slides.map((s, idx) => (
                <button
                  key={s.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`${c("Slide", "شريحة")} ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIndex
                      ? "w-6 bg-accent"
                      : "w-1.5 bg-luxury-muted/40 hover:bg-luxury-muted"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function HeroBannerCarousel({
  banners,
  locale,
}: {
  banners: HeroSlideBanner[];
  locale: "en" | "ar";
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const mobileSlides = banners.filter((b) => b.showOnMobile !== false);
  const desktopSlides = banners.filter((b) => b.showOnDesktop !== false);

  if (mobileSlides.length === 0 && desktopSlides.length === 0) return null;

  return (
    <section
      key="HERO_BANNER"
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 md:pt-8"
      style={{ marginTop: 0 }}
      aria-label={c("Featured Campaigns", "الحملات المميزة")}
    >
      <HeroCarouselTrack
        slides={desktopSlides}
        variant="desktop"
        locale={locale}
        usePrimaryHeading={desktopSlides.length > 0}
        className="hidden lg:block"
      />
      <HeroCarouselTrack
        slides={mobileSlides}
        variant="mobile"
        locale={locale}
        usePrimaryHeading={desktopSlides.length === 0}
        className="lg:hidden"
      />
    </section>
  );
}
