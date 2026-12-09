"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import type { BannerContentLayout } from "@muschio/types";
import { Link } from "../navigation";
import { customerCopy } from "../lib/customer-copy";
import type { CampaignBannerData } from "./CampaignBannerView";

const WIDTH_CLASSES: Record<NonNullable<BannerContentLayout["bannerWidth"]>, string> = {
  FULL_WIDTH: "w-full",
  CONTAINED: "max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2.5 sm:pt-3",
  STANDARD_1200: "max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 pt-2.5 sm:pt-3",
  NARROW_960: "max-w-[960px] mx-auto px-4 sm:px-6 lg:px-10 pt-2.5 sm:pt-3",
};

const SURFACE_CLASSES: Record<NonNullable<BannerContentLayout["surfaceTone"]>, string> = {
  DEFAULT: "bg-luxury-surface text-luxury-text",
  MUTED: "bg-luxury-surface2/80 text-luxury-text",
  TRANSPARENT: "bg-transparent text-luxury-text",
  LIGHT: "bg-white text-[#0A0A0A]",
  DARK: "bg-[#111411] text-white",
};

const RADIUS_CLASSES: Record<NonNullable<BannerContentLayout["borderRadius"]>, string> = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-xl",
  LG: "rounded-2xl",
  XL: "rounded-full",
};

const PADDING_CLASSES: Record<NonNullable<BannerContentLayout["bannerPadding"]>, string> = {
  NONE: "py-2 px-3 sm:px-4",
  COMPACT: "py-2.5 px-4 sm:px-5",
  BALANCED: "py-3 px-4 sm:py-3.5 sm:px-6",
  SPACIOUS: "py-4 px-5 sm:py-5 sm:px-8",
};

const TEXT_SIZE_CLASSES: Record<NonNullable<BannerContentLayout["headlineSize"]>, string> = {
  SM: "text-xs leading-snug",
  MD: "text-xs sm:text-sm leading-snug",
  LG: "text-sm sm:text-[15px] font-medium leading-snug",
  XL: "text-sm sm:text-base font-semibold leading-snug",
};

export function PromoStripBanner({
  banner,
  locale,
}: {
  banner?: CampaignBannerData | null;
  locale: "en" | "ar";
}) {
  if (!banner) return null;

  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const showDesktop = banner.showOnDesktop !== false;
  const showMobile = banner.showOnMobile !== false;
  if (!showDesktop && !showMobile) return null;

  const responsiveClass =
    showDesktop && showMobile
      ? ""
      : showDesktop
        ? "hidden lg:block"
        : "lg:hidden";

  const surfaceTone = banner.surfaceTone ?? "MUTED";
  const bannerWidth = banner.bannerWidth ?? "FULL_WIDTH";
  const borderRadius = banner.borderRadius ?? (bannerWidth === "FULL_WIDTH" ? "NONE" : "LG");
  const bannerPadding = banner.bannerPadding ?? "COMPACT";
  const headlineSize = banner.headlineSize ?? "MD";
  const contentAlignment = banner.contentAlignment ?? "CENTER";
  const showBorder = Boolean(banner.showBorder);
  const showEyebrow = banner.showEyebrow !== false;
  const showHeadline = banner.showHeadline !== false;
  const showSubtitle = banner.showSubtitle !== false;
  const isDark = surfaceTone === "DARK";

  const eyebrow = showEyebrow
    ? c(banner.eyebrowEn || "OFFER", banner.eyebrowAr || "عرض")
    : "";
  const title = showHeadline
    ? c(banner.titleEn || "", banner.titleAr || "").replaceAll("|", " ").trim()
    : "";
  const subtitle = showSubtitle
    ? c(banner.subtitleEn || "", banner.subtitleAr || "").trim()
    : "";

  const placement = banner.primaryButtonPlacement ?? banner.buttonPlacement ?? "COPY";
  const showActionPill =
    placement !== "HIDDEN" &&
    Boolean((isAr ? banner.ctaTextAr : banner.ctaTextEn)?.trim());
  const ctaLabel = c(banner.ctaTextEn || "Shop", banner.ctaTextAr || "تسوق");
  const primaryButtonStyle = banner.primaryButtonStyle ?? "OUTLINE";

  const hrefRaw = (banner.bannerLinkUrl || banner.ctaUrl || "/shop").trim();
  const href = hrefRaw.startsWith("/") || hrefRaw.startsWith("https://") || hrefRaw.startsWith("http://")
    ? hrefRaw
    : "/shop";

  const isFullWidth = bannerWidth === "FULL_WIDTH";
  const borderClass = showBorder
    ? isFullWidth
      ? "border-b border-luxury-border"
      : "border border-luxury-border"
    : "";

  const alignWrap =
    contentAlignment === "START"
      ? "justify-between text-start"
      : contentAlignment === "END"
        ? "justify-end text-end"
        : "justify-center text-center";

  const badgeClass = isDark
    ? "bg-white/15 text-[#D8E2CE]"
    : "bg-accent/15 text-accent";

  const pillClass =
    primaryButtonStyle === "SOLID"
      ? isDark
        ? "bg-white text-[#0A0A0A]"
        : "bg-luxury-text text-luxury-canvas"
      : primaryButtonStyle === "GLASS"
        ? isDark
          ? "border border-white/25 bg-white/10 text-white"
          : "border border-black/15 bg-black/5 text-luxury-text"
        : isDark
          ? "border border-white/35 text-white"
          : "border border-luxury-borderBold text-luxury-text";

  return (
    <div className={`${WIDTH_CLASSES[bannerWidth]} ${responsiveClass}`}>
      <div
        className={`${SURFACE_CLASSES[surfaceTone]} ${
          isFullWidth ? "rounded-none" : RADIUS_CLASSES[borderRadius]
        } ${PADDING_CLASSES[bannerPadding]} ${borderClass} transition-colors`}
      >
        <Link
          href={href}
          className={`mx-auto flex max-w-[1380px] flex-wrap items-center gap-x-2.5 gap-y-1.5 group ${alignWrap}`}
        >
          <div
            className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 ${
              contentAlignment === "CENTER" ? "justify-center" : ""
            }`}
          >
            {eyebrow && (
              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${badgeClass}`}
              >
                {eyebrow}
              </span>
            )}

            {title && (
              <span
                className={`${TEXT_SIZE_CLASSES[headlineSize]} ${
                  isDark ? "text-white" : "text-luxury-text group-hover:text-accent"
                } transition-colors`}
              >
                {title}
                {!showActionPill && (
                  <ArrowUpRight
                    size={13}
                    aria-hidden="true"
                    className={`ms-1 inline-block align-[-2px] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 ${
                      isDark ? "text-white/75" : "text-luxury-muted group-hover:text-accent"
                    }`}
                  />
                )}
              </span>
            )}

            {subtitle && (
              <span
                className={`text-xs ${
                  isDark ? "text-white/75" : "text-luxury-muted"
                }`}
              >
                {subtitle}
              </span>
            )}
          </div>

          {showActionPill && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium transition-opacity group-hover:opacity-90 ${pillClass}`}
            >
              <span>{ctaLabel}</span>
              <ArrowUpRight size={12} aria-hidden="true" className="rtl:-scale-x-100" />
            </span>
          )}
        </Link>
      </div>
    </div>
  );
}
