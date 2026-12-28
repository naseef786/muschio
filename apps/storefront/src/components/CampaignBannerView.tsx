"use client";

import React from "react";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import { resolveBannerButtonPlacement, type BannerContentLayout } from "@muschio/types";
import { Link } from "../navigation";
import { customerCopy } from "../lib/customer-copy";

export interface CampaignBannerData extends Partial<BannerContentLayout> {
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

const OPTIMIZED_IMAGE_HOSTS = new Set([
  "images.unsplash.com",
  "media.muschio.luxury",
  "res.cloudinary.com",
]);

function isExternalUnconfiguredImage(src: string): boolean {
  if (!src || src.startsWith("/")) return false;
  try {
    const parsed = new URL(src);
    return !OPTIMIZED_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return true;
  }
}

const RADIUS_CLASSES: Record<NonNullable<BannerContentLayout["borderRadius"]>, string> = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-lg",
  LG: "rounded-2xl",
  XL: "rounded-3xl",
};

const BUTTON_RADIUS_CLASSES: Record<NonNullable<BannerContentLayout["borderRadius"]>, string> = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-md",
  LG: "rounded-lg",
  XL: "rounded-xl",
};

function isExternalUrl(url: string): boolean {
  return /^(https?:)?\/\//i.test(url.trim());
}

const SURFACE_CLASSES: Record<NonNullable<BannerContentLayout["surfaceTone"]>, string> = {
  DEFAULT: "bg-luxury-surface text-luxury-text",
  TRANSPARENT: "bg-transparent text-luxury-text",
  MUTED: "bg-luxury-surface2 text-luxury-text",
  DARK: "bg-[#0D0F0D] text-white",
  LIGHT: "bg-white text-[#0A0A0A]",
};

const PADDING_CLASSES: Record<NonNullable<BannerContentLayout["bannerPadding"]>, string> = {
  NONE: "p-4 sm:p-5",
  COMPACT: "p-5 sm:p-8 lg:p-10",
  BALANCED: "p-6 sm:p-10 lg:p-16",
  SPACIOUS: "p-8 sm:p-14 lg:p-20",
};

const HEADLINE_CLASSES: Record<NonNullable<BannerContentLayout["headlineSize"]>, string> = {
  SM: "text-xl sm:text-2xl lg:text-3xl",
  MD: "text-2xl sm:text-3xl lg:text-4xl",
  LG: "text-3xl sm:text-5xl lg:text-6xl",
  XL: "text-3xl sm:text-6xl lg:text-7xl",
};

const SIZE_CLASSES: Record<NonNullable<BannerContentLayout["bannerSize"]>, { stacked: string; standard: string }> = {
  COMPACT: {
    stacked: "min-h-[220px] sm:min-h-[300px] lg:min-h-[340px]",
    standard: "min-h-[200px] sm:min-h-[260px] lg:min-h-[320px]",
  },
  MEDIUM: {
    stacked: "min-h-[280px] sm:min-h-[380px] lg:min-h-[440px]",
    standard: "min-h-[240px] sm:min-h-[320px] lg:min-h-[420px]",
  },
  LARGE: {
    stacked: "min-h-[340px] sm:min-h-[480px] lg:min-h-[540px]",
    standard: "min-h-[280px] sm:min-h-[380px] lg:min-h-[520px]",
  },
  FULL: {
    stacked: "min-h-[440px] sm:min-h-[580px] lg:min-h-[660px]",
    standard: "min-h-[340px] sm:min-h-[480px] lg:min-h-[620px]",
  },
};

const DESKTOP_ASPECT_CLASSES: Record<NonNullable<BannerContentLayout["desktopAspect"]>, string> = {
  AUTO: "",
  CINEMATIC_21_9: "aspect-[21/9] min-h-0",
  WIDE_16_9: "aspect-video min-h-0",
  EDITORIAL_16_10: "aspect-[16/10] min-h-0",
  LANDSCAPE_4_3: "aspect-[4/3] min-h-0",
};

const MOBILE_ASPECT_CLASSES: Record<NonNullable<BannerContentLayout["mobileAspect"]>, string> = {
  AUTO: "",
  WIDE_16_9: "aspect-video min-h-0",
  LANDSCAPE_4_3: "aspect-[4/3] min-h-0",
  SQUARE_1_1: "aspect-square min-h-0",
  PORTRAIT_4_5: "aspect-[4/5] min-h-0",
  STORY_9_16: "aspect-[9/16] min-h-0",
};

export function CampaignBannerView({
  banner,
  variant,
  locale,
  usePrimaryHeading = false,
  fillSlide = false,
  defaultCtaEn = "Explore Now",
  defaultCtaAr = "استكشف الآن",
  defaultCtaUrl = "/shop",
  fallbackEyebrowEn = "",
  fallbackEyebrowAr = "",
  outerClassName = "",
  linkTabIndex,
  footerSlot,
}: {
  banner: CampaignBannerData;
  variant: "desktop" | "mobile";
  locale: "en" | "ar";
  usePrimaryHeading?: boolean;
  fillSlide?: boolean;
  defaultCtaEn?: string;
  defaultCtaAr?: string;
  defaultCtaUrl?: string;
  fallbackEyebrowEn?: string;
  fallbackEyebrowAr?: string;
  outerClassName?: string;
  linkTabIndex?: number;
  footerSlot?: React.ReactNode;
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const rawTitle = isAr
    ? banner.titleAr || banner.titleEn
    : banner.titleEn || banner.titleAr;
  const titleParts = rawTitle.split("|").map((s) => s.trim());
  const titleMain = titleParts[0] || "";
  const titleEm = titleParts[1] || "";

  const showEyebrow = banner.showEyebrow !== false;
  const showHeadline = banner.showHeadline !== false;
  const showSubtitle = banner.showSubtitle !== false;
  const showOverlayBadge = banner.showOverlayBadge !== false;

  const eyebrow = showEyebrow
    ? c(banner.eyebrowEn || fallbackEyebrowEn, banner.eyebrowAr || fallbackEyebrowAr)
    : "";
  const subtitle = showSubtitle
    ? c(banner.subtitleEn || "", banner.subtitleAr || "")
    : "";
  const overlayLabel = showOverlayBadge
    ? c(banner.overlayLabelEn || "", banner.overlayLabelAr || "")
    : "";

  const ctaText = c(banner.ctaTextEn || defaultCtaEn, banner.ctaTextAr || defaultCtaAr);
  const ctaUrl = banner.ctaUrl || defaultCtaUrl;
  const secCtaText = c(banner.secondaryCtaTextEn || "", banner.secondaryCtaTextAr || "");
  const secCtaUrl = banner.secondaryCtaUrl || "/discover/ai";
  const bannerLinkUrl = (banner.bannerLinkUrl || "").trim();

  const layoutMode = banner.contentLayout ?? "SPLIT";
  const stacked = layoutMode === "STACKED";
  const textAbove = layoutMode === "TEXT_ABOVE";
  const textBelow = layoutMode === "TEXT_BELOW";

  const mobileImgPos = banner.mobileImagePosition === "TOP" ? "TOP" : "BOTTOM";
  const desktopImgPos = banner.desktopImagePosition === "LEFT" ? "LEFT" : "RIGHT";
  const trackImage = variant === "mobile" ? banner.mobileImageUrl || banner.imageUrl : banner.imageUrl;
  const HeadingTag = usePrimaryHeading ? "h1" : "h2";

  const borderRadius = banner.borderRadius ?? "NONE";
  const surfaceTone = banner.surfaceTone ?? "DEFAULT";
  const bannerPadding = banner.bannerPadding ?? "BALANCED";
  const headlineSize = banner.headlineSize ?? "LG";
  const bannerSize = banner.bannerSize ?? "LARGE";
  const desktopAspect = banner.desktopAspect ?? "AUTO";
  const mobileAspect = banner.mobileAspect ?? "AUTO";
  const desktopHeightPx = typeof banner.desktopHeightPx === "number" ? banner.desktopHeightPx : null;
  const mobileHeightPx = typeof banner.mobileHeightPx === "number" ? banner.mobileHeightPx : null;
  const imageFit = banner.imageFit ?? "COVER";
  const contentAlignment = banner.contentAlignment ?? "START";
  const splitRatio = banner.splitRatio ?? "40_60";
  const overlayTone = banner.overlayTone ?? "LIGHT";
  const overlayBackdrop = Boolean(banner.overlayBackdrop);
  const overlayGradient = banner.overlayGradient !== false;
  const showBorder = Boolean(banner.showBorder);
  const primaryButtonStyle = banner.primaryButtonStyle ?? "SOLID";
  const secondaryButtonStyle = banner.secondaryButtonStyle ?? "OUTLINE";

  const primaryPlacement = resolveBannerButtonPlacement(banner, "primary");
  const secondaryPlacement = resolveBannerButtonPlacement(banner, "secondary");
  const hasVisiblePrimary = primaryPlacement !== "HIDDEN" && Boolean(ctaText);
  const hasVisibleSecondary = secondaryPlacement !== "HIDDEN" && Boolean(secCtaText);
  const hasAnyVisibleButton = hasVisiblePrimary || hasVisibleSecondary;

  const hasCopy = Boolean(
    eyebrow ||
    showHeadline ||
    subtitle ||
    (stacked && overlayLabel) ||
    primaryPlacement === "COPY" ||
    (secCtaText && secondaryPlacement === "COPY"),
  );

  const isDarkCopyContext = stacked
    ? overlayTone === "LIGHT" || (overlayTone === "TRANSPARENT" && surfaceTone === "DARK")
    : surfaceTone === "DARK";

  const alignClasses =
    contentAlignment === "CENTER"
      ? "items-center text-center"
      : contentAlignment === "END"
        ? "items-end text-end"
        : "items-start text-start";

  const buttonJustify =
    contentAlignment === "CENTER"
      ? "justify-center"
      : contentAlignment === "END"
        ? "justify-end"
        : "justify-start";

  const resolveButtonClass = (style: "SOLID" | "OUTLINE" | "GLASS", darkSurface: boolean) => {
    const compactBtn = bannerSize === "COMPACT" || mobileAspect === "WIDE_16_9";
    const btnRadius = BUTTON_RADIUS_CLASSES[borderRadius] || (compactBtn ? "rounded-lg" : "rounded-none");
    const base = compactBtn
      ? `inline-flex min-h-9 sm:min-h-10 items-center justify-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${btnRadius}`
      : `inline-flex min-h-10 sm:min-h-12 items-center justify-center gap-2.5 px-5 py-2.5 sm:px-7 sm:py-3 text-[11px] sm:text-xs font-medium uppercase tracking-[0.12em] transition-colors ${btnRadius}`;
    if (style === "OUTLINE") {
      return darkSurface
        ? `${base} border border-white/60 bg-transparent text-white hover:border-white hover:bg-white/15`
        : `${base} border border-luxury-text/35 bg-transparent text-luxury-text hover:border-luxury-text hover:bg-luxury-surface`;
    }
    if (style === "GLASS") {
      return darkSurface
        ? `${base} border border-white/35 bg-white/15 backdrop-blur-md text-white hover:bg-white/25`
        : `${base} border border-black/15 bg-black/5 backdrop-blur-md text-luxury-text hover:bg-black/10`;
    }
    return darkSurface
      ? `${base} border border-white bg-white text-[#0A0A0A] hover:bg-neutral-200`
      : `${base} border border-luxury-text bg-luxury-text text-luxury-canvas hover:border-accent hover:bg-accent hover:text-white`;
  };

  const renderButtons = (position: Exclude<BannerContentLayout["buttonPlacement"], "HIDDEN">) => {
    const showPrimary = primaryPlacement === position && Boolean(ctaText);
    const showSecondary = secondaryPlacement === position && Boolean(secCtaText);
    if (!showPrimary && !showSecondary) return null;

    const inCopy = position === "COPY";
    const darkSurface = inCopy ? isDarkCopyContext : surfaceTone === "DARK";
    const primaryExternal = isExternalUrl(ctaUrl);

    return (
      <div className={`relative z-20 flex flex-wrap items-center gap-2.5 sm:gap-3 ${inCopy ? `pt-1 sm:pt-2 ${buttonJustify}` : "px-4 py-3"}`}>
        {showPrimary && (
          <Link
            href={ctaUrl}
            tabIndex={linkTabIndex}
            className={resolveButtonClass(primaryButtonStyle, darkSurface)}
          >
            <span>{ctaText}</span>
            {primaryExternal ? (
              <ArrowUpRight size={15} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            ) : (
              <ArrowRight size={15} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            )}
          </Link>
        )}
        {showSecondary && (
          <Link
            href={secCtaUrl}
            tabIndex={linkTabIndex}
            className={resolveButtonClass(secondaryButtonStyle, darkSurface)}
          >
            <Sparkles size={14} className={darkSurface ? "text-[#C5A880]" : "text-accent"} />
            <span>{secCtaText}</span>
          </Link>
        )}
      </div>
    );
  };

  const splitCols =
    splitRatio === "50_50"
      ? { copy: "lg:col-span-6", media: "lg:col-span-6" }
      : splitRatio === "33_67"
        ? { copy: "lg:col-span-4", media: "lg:col-span-8" }
        : { copy: "lg:col-span-5", media: "lg:col-span-7" };

  const overlaySurfaceClass =
    overlayTone === "DARK"
      ? overlayBackdrop
        ? "bg-white/88 text-neutral-950 backdrop-blur-md rounded-2xl p-4 sm:p-7"
        : "text-neutral-950 p-4 sm:p-6 lg:p-8"
      : overlayTone === "TRANSPARENT"
        ? overlayBackdrop
          ? "bg-black/35 text-white backdrop-blur-sm rounded-2xl p-4 sm:p-7"
          : "text-white p-4 sm:p-6 lg:p-8 drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
        : overlayBackdrop
          ? "bg-black/60 text-white backdrop-blur-md rounded-2xl p-4 sm:p-7"
          : "text-white p-4 sm:p-6 lg:p-8 drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)]";

  const gradientScrimClass =
    stacked && !overlayBackdrop && overlayGradient && hasCopy
      ? overlayTone === "DARK"
        ? banner.overlayVertical === "TOP"
          ? "bg-gradient-to-b from-white/80 via-white/30 to-transparent"
          : "bg-gradient-to-t from-white/80 via-white/30 to-transparent"
        : banner.overlayVertical === "TOP"
          ? "bg-gradient-to-b from-black/70 via-black/25 to-transparent"
          : "bg-gradient-to-t from-black/70 via-black/25 to-transparent"
      : "";

  const copyColumnClass = stacked
    ? `absolute z-20 max-w-[92%] sm:max-w-[84%] gap-1.5 sm:gap-2.5 ${overlaySurfaceClass} ${
        banner.overlayHorizontal === "CENTER"
          ? "left-1/2 -translate-x-1/2 items-center text-center"
          : banner.overlayHorizontal === "END"
            ? "end-3 sm:end-5 items-end text-end"
            : "start-3 sm:start-5 items-start text-start"
      } ${
        banner.overlayVertical === "TOP"
          ? "top-3 sm:top-5"
          : banner.overlayVertical === "CENTER"
            ? "top-1/2 -translate-y-1/2"
            : "bottom-3 sm:bottom-5"
      }`
    : textAbove
      ? `order-1 space-y-3 sm:space-y-4 ${PADDING_CLASSES[bannerPadding]} ${alignClasses}`
      : textBelow
        ? `order-2 space-y-3 sm:space-y-4 ${PADDING_CLASSES[bannerPadding]} ${alignClasses}`
        : `${splitCols.copy} space-y-3 sm:space-y-5 ${PADDING_CLASSES[bannerPadding]} ${alignClasses} ${
            mobileImgPos === "TOP" ? "order-2" : "order-1"
          } ${desktopImgPos === "LEFT" ? "lg:order-2" : "lg:order-1"}`;

  const mediaColumnClass = stacked
    ? ""
    : textAbove
      ? "order-2"
      : textBelow
        ? "order-1"
        : `${hasCopy ? splitCols.media : "lg:col-span-12"} ${
            mobileImgPos === "TOP" ? "order-1" : "order-2"
          } ${desktopImgPos === "LEFT" ? "lg:order-1" : "lg:order-2"}`;

  const gridClass = stacked
    ? fillSlide ? "relative grid" : "relative"
    : textAbove || textBelow
      ? "flex flex-col"
      : "grid grid-cols-1 lg:grid-cols-12";

  const customHeightPx = variant === "mobile" ? mobileHeightPx : desktopHeightPx;
  const sizeClass = customHeightPx
    ? "min-h-0"
    : variant === "mobile" && mobileAspect !== "AUTO"
      ? MOBILE_ASPECT_CLASSES[mobileAspect]
      : variant === "desktop" && desktopAspect !== "AUTO"
        ? DESKTOP_ASPECT_CLASSES[desktopAspect]
        : stacked
          ? SIZE_CLASSES[bannerSize].stacked
          : SIZE_CLASSES[bannerSize].standard;
  const frameStyle: React.CSSProperties | undefined = customHeightPx
    ? { height: `${customHeightPx}px`, minHeight: `${customHeightPx}px` }
    : undefined;
  const unoptimized = isExternalUnconfiguredImage(trackImage);

  const innerContent = (
    <>
      {bannerLinkUrl && hasAnyVisibleButton && (
        <Link
          href={bannerLinkUrl}
          tabIndex={linkTabIndex}
          draggable={false}
          aria-label={rawTitle.replace("|", " ") || c("View campaign", "عرض الحملة")}
          className="absolute inset-0 z-10"
        />
      )}

      <div className={fillSlide ? `${gridClass} grow` : gridClass}>
        {!showHeadline && usePrimaryHeading && (
          <h1 className="sr-only">{rawTitle.replace("|", " ")}</h1>
        )}
        {hasCopy && (
          <div className={`flex flex-col justify-center ${stacked ? copyColumnClass : `relative z-20 ${copyColumnClass}`}`}>
            {eyebrow && (
              <span
                className={
                  stacked || surfaceTone === "DARK"
                    ? "eyebrow text-inherit opacity-90"
                    : "eyebrow text-accent"
                }
              >
                {eyebrow}
              </span>
            )}
            {showHeadline && (
              <HeadingTag
                className={`font-serif font-normal leading-[1.06] ${HEADLINE_CLASSES[headlineSize]} ${
                  stacked || surfaceTone === "DARK" ? "text-inherit" : "text-luxury-text"
                }`}
              >
                {titleMain}
                {titleEm ? " " : ""}
                {titleEm && <em className="italic font-serif">{titleEm}</em>}
              </HeadingTag>
            )}
            {subtitle && (
              <p
                className={`${
                  stacked && variant === "mobile" && (bannerSize === "COMPACT" || mobileAspect === "WIDE_16_9")
                    ? "hidden sm:block"
                    : "block"
                } text-xs sm:text-sm leading-relaxed max-w-md line-clamp-2 ${
                  stacked || surfaceTone === "DARK" ? "text-inherit opacity-90" : "text-luxury-muted"
                }`}
              >
                {subtitle}
              </p>
            )}
            {stacked && overlayLabel && (
              <span className="rounded px-2.5 py-1 text-[10px] uppercase tracking-wider bg-black/20 dark:bg-white/20">
                {overlayLabel}
              </span>
            )}
            {renderButtons("COPY")}
          </div>
        )}

        <div className={`flex flex-col ${fillSlide && (textAbove || textBelow) ? "grow" : ""} ${mediaColumnClass}`}>
          {renderButtons("ABOVE_IMAGE")}
          <div className={`relative flex-1 bg-luxury-surface2/30 ${sizeClass}`} style={frameStyle}>
            <Image
              src={trackImage}
              alt={rawTitle.replace("|", " ")}
              fill
              priority={variant === "desktop" && usePrimaryHeading}
              unoptimized={unoptimized}
              draggable={false}
              sizes={variant === "mobile" || stacked || textAbove || textBelow || !hasCopy ? "100vw" : "60vw"}
              className={imageFit === "CONTAIN" ? "object-contain p-3 sm:p-4" : "object-cover"}
            />
            {gradientScrimClass && <div className={`pointer-events-none absolute inset-0 ${gradientScrimClass}`} />}
            {!stacked && overlayLabel && (
              <div className="absolute bottom-4 start-4 bg-luxury-surface/90 px-3 py-1.5 text-[10px] font-sans uppercase tracking-[0.16em] text-luxury-text">
                {overlayLabel}
              </div>
            )}
          </div>
          {renderButtons("BELOW_IMAGE")}
        </div>
      </div>

      {footerSlot}
    </>
  );

  const containerClass = `relative ${fillSlide ? "flex flex-col" : "block"} overflow-hidden group ${SURFACE_CLASSES[surfaceTone]} ${RADIUS_CLASSES[borderRadius]} ${
    showBorder ? "border border-luxury-border" : ""
  } ${outerClassName}`;

  if (bannerLinkUrl && !hasAnyVisibleButton) {
    return (
      <Link
        href={bannerLinkUrl}
        tabIndex={linkTabIndex}
        draggable={false}
        aria-label={rawTitle.replace("|", " ") || c("View campaign", "عرض الحملة")}
        className={containerClass}
      >
        {innerContent}
      </Link>
    );
  }

  return <div className={containerClass}>{innerContent}</div>;
}
