import React, { useState } from "react";
import { X, Loader2, Monitor, Smartphone, Eye, EyeOff, ArrowUpRight, Sparkles, Link2 } from "lucide-react";
import { resolveBannerButtonPlacement, type BannerContentLayout } from "@muschio/types";
import { MediaUploadField } from "./MediaUploadField";

export type BannerSlotType = "HERO_SLIDER" | "CAMPAIGN_MID" | "PROMO_STRIP" | "ANNOUNCEMENT_BAR";

export interface BannerFormState extends BannerContentLayout {
  slot: BannerSlotType;
  eyebrowEn: string;
  eyebrowAr: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  ctaTextEn: string;
  ctaTextAr: string;
  ctaUrl: string;
  secondaryCtaTextEn: string;
  secondaryCtaTextAr: string;
  secondaryCtaUrl: string;
  imageUrl: string;
  mobileImageUrl: string;
  overlayLabelEn: string;
  overlayLabelAr: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
  mobileImagePosition: "TOP" | "BOTTOM";
  desktopImagePosition: "LEFT" | "RIGHT";
  showOnMobile: boolean;
  showOnDesktop: boolean;
}

const fieldClass = "min-h-10 w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white";

const buttonEditors = [
  {
    title: "Primary button", placement: "primaryButtonPlacement", style: "primaryButtonStyle", url: "ctaUrl",
    en: "ctaTextEn", ar: "ctaTextAr", urlPlaceholder: "/shop",
    enPlaceholder: "Explore Now", arPlaceholder: "استكشف الآن",
  },
  {
    title: "Secondary button", placement: "secondaryButtonPlacement", style: "secondaryButtonStyle", url: "secondaryCtaUrl",
    en: "secondaryCtaTextEn", ar: "secondaryCtaTextAr", urlPlaceholder: "/discover/ai",
    enPlaceholder: "Learn More", arPlaceholder: "اعرف المزيد",
  },
] as const;

const SIZE_PREVIEW_MAP: Record<NonNullable<BannerContentLayout["bannerSize"]>, { desktop: string; mobile: string }> = {
  COMPACT: { desktop: "min-h-[180px]", mobile: "min-h-[160px]" },
  MEDIUM: { desktop: "min-h-[250px]", mobile: "min-h-[220px]" },
  LARGE: { desktop: "min-h-[340px]", mobile: "min-h-[290px]" },
  FULL: { desktop: "min-h-[430px]", mobile: "min-h-[380px]" },
};

const DESKTOP_ASPECT_MAP: Record<NonNullable<BannerContentLayout["desktopAspect"]>, string> = {
  AUTO: "",
  CINEMATIC_21_9: "aspect-[21/9]",
  WIDE_16_9: "aspect-video",
  EDITORIAL_16_10: "aspect-[16/10]",
  LANDSCAPE_4_3: "aspect-[4/3]",
};

const MOBILE_ASPECT_MAP: Record<NonNullable<BannerContentLayout["mobileAspect"]>, string> = {
  AUTO: "",
  WIDE_16_9: "aspect-video",
  LANDSCAPE_4_3: "aspect-[4/3]",
  SQUARE_1_1: "aspect-square",
  PORTRAIT_4_5: "aspect-[4/5]",
  STORY_9_16: "aspect-[9/16]",
};

const RADIUS_PREVIEW_MAP: Record<NonNullable<BannerContentLayout["borderRadius"]>, string> = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-lg",
  LG: "rounded-2xl",
  XL: "rounded-3xl",
};

const PADDING_PREVIEW_MAP: Record<NonNullable<BannerContentLayout["bannerPadding"]>, string> = {
  NONE: "p-3",
  COMPACT: "p-4",
  BALANCED: "p-5 sm:p-6",
  SPACIOUS: "p-6 sm:p-8",
};

const HEADLINE_PREVIEW_MAP: Record<NonNullable<BannerContentLayout["headlineSize"]>, { desktop: string; mobile: string }> = {
  SM: { desktop: "text-xl xl:text-2xl", mobile: "text-lg" },
  MD: { desktop: "text-2xl xl:text-3xl", mobile: "text-xl" },
  LG: { desktop: "text-3xl xl:text-4xl", mobile: "text-2xl" },
  XL: { desktop: "text-4xl xl:text-5xl", mobile: "text-3xl" },
};

const SURFACE_PREVIEW_MAP: Record<NonNullable<BannerContentLayout["surfaceTone"]>, string> = {
  DEFAULT: "bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white",
  TRANSPARENT: "bg-transparent text-neutral-900 dark:text-white",
  MUTED: "bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white",
  DARK: "bg-neutral-950 text-white",
  LIGHT: "bg-white text-neutral-950",
};

function toDateTimeLocalInput(val?: string | null): string {
  if (!val) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface BannerModalProps {
  isGlobalDesign?: boolean;
  heroDesign?: Partial<BannerFormState>;
  isOpen: boolean;
  isEditing: boolean;
  isSaving: boolean;
  saveError?: string | null;
  bannerForm: BannerFormState;
  setBannerForm: React.Dispatch<React.SetStateAction<BannerFormState>>;
  onClose: () => void;
  onSave: () => void;
}

export function BannerModal({
  isGlobalDesign = false,
  heroDesign,
  isOpen,
  isEditing,
  isSaving,
  saveError,
  bannerForm,
  setBannerForm,
  onClose,
  onSave,
}: BannerModalProps) {
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewLocale, setPreviewLocale] = useState<"en" | "ar">("en");

  if (!isOpen) return null;

  const isAr = previewLocale === "ar";
  const rawTitle = isAr
    ? bannerForm.titleAr || bannerForm.titleEn || "فن | الحضور المهيب"
    : bannerForm.titleEn || "The Art of | Noble Sillage";
  const titleParts = rawTitle.split("|").map((s) => s.trim());
  const titleMain = titleParts[0] || "";
  const titleEm = titleParts[1] || "";

  const showEyebrow = bannerForm.showEyebrow !== false;
  const showHeadline = bannerForm.showHeadline !== false;
  const showSubtitle = bannerForm.showSubtitle !== false;
  const showOverlayBadge = bannerForm.showOverlayBadge !== false;

  const eyebrow = showEyebrow ? (isAr ? bannerForm.eyebrowAr || bannerForm.eyebrowEn : bannerForm.eyebrowEn) : "";
  const subtitle = showSubtitle ? (isAr ? bannerForm.subtitleAr || bannerForm.subtitleEn : bannerForm.subtitleEn) : "";
  const overlayLabel = showOverlayBadge ? (isAr ? bannerForm.overlayLabelAr || bannerForm.overlayLabelEn : bannerForm.overlayLabelEn) : "";

  const hasBannerButtons = bannerForm.slot === "HERO_SLIDER" || bannerForm.slot === "CAMPAIGN_MID";
  const isPromoStrip = bannerForm.slot === "PROMO_STRIP";
  const canEditDesign = isGlobalDesign || bannerForm.slot !== "HERO_SLIDER";
  const showDesignControls = canEditDesign && (hasBannerButtons || isPromoStrip);
  const ctaText = isAr ? bannerForm.ctaTextAr.trim() || "استكشف الآن" : bannerForm.ctaTextEn.trim() || "Explore Now";
  const secCtaText = (isAr ? bannerForm.secondaryCtaTextAr : bannerForm.secondaryCtaTextEn).trim();

  const layoutMode = bannerForm.contentLayout ?? "SPLIT";
  const stacked = hasBannerButtons && layoutMode === "STACKED";
  const textAbove = hasBannerButtons && layoutMode === "TEXT_ABOVE";
  const textBelow = hasBannerButtons && layoutMode === "TEXT_BELOW";
  const isSplit = hasBannerButtons && layoutMode === "SPLIT";

  const bannerSize = bannerForm.bannerSize ?? (bannerForm.slot === "CAMPAIGN_MID" ? "MEDIUM" : "LARGE");
  const desktopAspect = bannerForm.desktopAspect ?? "AUTO";
  const mobileAspect = bannerForm.mobileAspect ?? "AUTO";
  const desktopHeightPx = bannerForm.desktopHeightPx ?? null;
  const mobileHeightPx = bannerForm.mobileHeightPx ?? null;
  const borderRadius = bannerForm.borderRadius ?? "NONE";
  const bannerPadding = bannerForm.bannerPadding ?? "BALANCED";
  const surfaceTone = bannerForm.surfaceTone ?? "DEFAULT";
  const headlineSize = bannerForm.headlineSize ?? "LG";
  const contentAlignment = bannerForm.contentAlignment ?? "START";
  const splitRatio = bannerForm.splitRatio ?? "40_60";
  const imageFit = bannerForm.imageFit ?? "COVER";
  const overlayBackdrop = Boolean(bannerForm.overlayBackdrop);
  const overlayGradient = bannerForm.overlayGradient !== false;
  const overlayTone = bannerForm.overlayTone ?? "LIGHT";
  const showBorder = Boolean(bannerForm.showBorder);
  const primaryButtonStyle = bannerForm.primaryButtonStyle ?? "SOLID";
  const secondaryButtonStyle = bannerForm.secondaryButtonStyle ?? "OUTLINE";

  const primaryPlacement = resolveBannerButtonPlacement(bannerForm, "primary");
  const secondaryPlacement = resolveBannerButtonPlacement(bannerForm, "secondary");
  const buttonsMode: "NONE" | "ONE" | "TWO" =
    primaryPlacement === "HIDDEN" && secondaryPlacement === "HIDDEN"
      ? "NONE"
      : secondaryPlacement === "HIDDEN"
        ? "ONE"
        : "TWO";

  const applyButtonsMode = (mode: "NONE" | "ONE" | "TWO") => {
    if (mode === "NONE") {
      setBannerForm((prev) => ({
        ...prev,
        buttonPlacement: "HIDDEN",
        primaryButtonPlacement: "HIDDEN",
        secondaryButtonPlacement: "HIDDEN",
      }));
    } else if (mode === "ONE") {
      setBannerForm((prev) => ({
        ...prev,
        buttonPlacement: prev.primaryButtonPlacement === "HIDDEN" || !prev.primaryButtonPlacement ? "COPY" : prev.primaryButtonPlacement,
        primaryButtonPlacement: prev.primaryButtonPlacement === "HIDDEN" || !prev.primaryButtonPlacement ? "COPY" : prev.primaryButtonPlacement,
        secondaryButtonPlacement: "HIDDEN",
      }));
    } else {
      setBannerForm((prev) => ({
        ...prev,
        primaryButtonPlacement: prev.primaryButtonPlacement === "HIDDEN" || !prev.primaryButtonPlacement ? "COPY" : prev.primaryButtonPlacement,
        secondaryButtonPlacement: prev.secondaryButtonPlacement === "HIDDEN" || !prev.secondaryButtonPlacement ? "COPY" : prev.secondaryButtonPlacement,
      }));
    }
  };

  const applyPreset = (
    preset: "TALABAT_CARD" | "PURE_IMAGE" | "MODERN_OVERLAY" | "CLEAN_CTA_ONLY" | "EDITORIAL_SPLIT" | "TEXT_ABOVE",
  ) => {
    setBannerForm((prev) => {
      const base = {
        ...prev,
        showBorder: false,
        borderRadius: "NONE" as const,
      };
      switch (preset) {
        case "TALABAT_CARD":
          return {
            ...base,
            contentLayout: "STACKED",
            surfaceTone: "TRANSPARENT",
            borderRadius: "LG",
            bannerSize: "COMPACT",
            desktopAspect: "WIDE_16_9",
            mobileAspect: "WIDE_16_9",
            desktopHeightPx: null,
            mobileHeightPx: null,
            headlineSize: "SM",
            showEyebrow: true,
            showHeadline: true,
            showSubtitle: true,
            showOverlayBadge: false,
            overlayBackdrop: false,
            overlayGradient: true,
            overlayTone: "LIGHT",
            overlayHorizontal: "START",
            overlayVertical: "BOTTOM",
            buttonPlacement: "COPY",
            primaryButtonPlacement: "COPY",
            secondaryButtonPlacement: "HIDDEN",
            primaryButtonStyle: "SOLID",
            bannerLinkUrl: prev.bannerLinkUrl || prev.ctaUrl || "/shop",
          };
        case "PURE_IMAGE":
          return {
            ...base,
            contentLayout: "STACKED",
            surfaceTone: "TRANSPARENT",
            showEyebrow: false,
            showHeadline: false,
            showSubtitle: false,
            showOverlayBadge: false,
            overlayBackdrop: false,
            overlayGradient: false,
            buttonPlacement: "HIDDEN",
            primaryButtonPlacement: "HIDDEN",
            secondaryButtonPlacement: "HIDDEN",
            bannerLinkUrl: prev.bannerLinkUrl || prev.ctaUrl || "/shop",
          };
        case "MODERN_OVERLAY":
          return {
            ...base,
            contentLayout: "STACKED",
            surfaceTone: "TRANSPARENT",
            showEyebrow: true,
            showHeadline: true,
            showSubtitle: true,
            showOverlayBadge: false,
            overlayBackdrop: false,
            overlayGradient: true,
            overlayTone: "LIGHT",
            overlayHorizontal: "START",
            overlayVertical: "BOTTOM",
            buttonPlacement: "COPY",
            primaryButtonPlacement: "COPY",
            secondaryButtonPlacement: "HIDDEN",
            primaryButtonStyle: "SOLID",
          };
        case "CLEAN_CTA_ONLY":
          return {
            ...base,
            contentLayout: "STACKED",
            surfaceTone: "TRANSPARENT",
            showEyebrow: false,
            showHeadline: false,
            showSubtitle: false,
            showOverlayBadge: false,
            overlayBackdrop: false,
            overlayGradient: false,
            overlayHorizontal: "CENTER",
            overlayVertical: "BOTTOM",
            buttonPlacement: "COPY",
            primaryButtonPlacement: "COPY",
            secondaryButtonPlacement: "HIDDEN",
            primaryButtonStyle: "SOLID",
          };
        case "EDITORIAL_SPLIT":
          return {
            ...base,
            contentLayout: "SPLIT",
            surfaceTone: "DEFAULT",
            showEyebrow: true,
            showHeadline: true,
            showSubtitle: true,
            showOverlayBadge: true,
            buttonPlacement: "COPY",
            primaryButtonPlacement: "COPY",
            secondaryButtonPlacement: "HIDDEN",
          };
        case "TEXT_ABOVE":
          return {
            ...base,
            contentLayout: "TEXT_ABOVE",
            surfaceTone: "DEFAULT",
            contentAlignment: "CENTER",
            showEyebrow: true,
            showHeadline: true,
            showSubtitle: true,
            showOverlayBadge: false,
            buttonPlacement: "COPY",
            primaryButtonPlacement: "COPY",
            secondaryButtonPlacement: "HIDDEN",
          };
      }
    });
  };

  const applyStripPreset = (
    preset: "MUTED_STRIP" | "DARK_STRIP" | "PILL_CARD" | "MINIMAL_LINK",
  ) => {
    setBannerForm((prev) => {
      const base = {
        ...prev,
        showHeadline: true,
        showSubtitle: false,
      };
      switch (preset) {
        case "MUTED_STRIP":
          return {
            ...base,
            bannerWidth: "FULL_WIDTH",
            surfaceTone: "MUTED",
            borderRadius: "NONE",
            bannerPadding: "COMPACT",
            headlineSize: "MD",
            contentAlignment: "CENTER",
            showBorder: false,
            showEyebrow: true,
            primaryButtonPlacement: "HIDDEN",
            buttonPlacement: "HIDDEN",
          };
        case "DARK_STRIP":
          return {
            ...base,
            bannerWidth: "FULL_WIDTH",
            surfaceTone: "DARK",
            borderRadius: "NONE",
            bannerPadding: "COMPACT",
            headlineSize: "MD",
            contentAlignment: "CENTER",
            showBorder: false,
            showEyebrow: true,
            primaryButtonPlacement: "COPY",
            buttonPlacement: "COPY",
            primaryButtonStyle: "SOLID",
          };
        case "PILL_CARD":
          return {
            ...base,
            bannerWidth: "CONTAINED",
            surfaceTone: "MUTED",
            borderRadius: "LG",
            bannerPadding: "COMPACT",
            headlineSize: "MD",
            contentAlignment: "START",
            showBorder: true,
            showEyebrow: true,
            primaryButtonPlacement: "COPY",
            buttonPlacement: "COPY",
            primaryButtonStyle: "OUTLINE",
          };
        case "MINIMAL_LINK":
          return {
            ...base,
            bannerWidth: "FULL_WIDTH",
            surfaceTone: "DEFAULT",
            borderRadius: "NONE",
            bannerPadding: "NONE",
            headlineSize: "SM",
            contentAlignment: "CENTER",
            showBorder: true,
            showEyebrow: false,
            primaryButtonPlacement: "HIDDEN",
            buttonPlacement: "HIDDEN",
          };
      }
    });
  };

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

  const alignItemsClass =
    contentAlignment === "CENTER"
      ? "items-center text-center"
      : contentAlignment === "END"
        ? "items-end text-end"
        : "items-start text-start";

  const buttonJustifyClass =
    contentAlignment === "CENTER"
      ? "justify-center"
      : contentAlignment === "END"
        ? "justify-end"
        : "justify-start";

  const getButtonClass = (style: "SOLID" | "OUTLINE" | "GLASS", darkSurface: boolean) => {
    if (style === "OUTLINE") {
      return darkSurface
        ? "border border-white/60 bg-transparent text-white"
        : "border border-neutral-900/40 bg-transparent text-neutral-900 dark:border-neutral-600 dark:text-neutral-100";
    }
    if (style === "GLASS") {
      return darkSurface
        ? "border border-white/35 bg-white/15 backdrop-blur-md text-white"
        : "border border-black/15 bg-black/5 backdrop-blur-md text-neutral-900 dark:border-white/20 dark:bg-white/10 dark:text-white";
    }
    return darkSurface
      ? "bg-white text-neutral-950"
      : "bg-black text-white dark:bg-white dark:text-black";
  };

  const previewButtons = (position: Exclude<BannerContentLayout["buttonPlacement"], "HIDDEN">) => {
    const showPrimary = primaryPlacement === position;
    const showSecondary = secondaryPlacement === position && Boolean(secCtaText);
    if (!showPrimary && !showSecondary) return null;

    const inCopy = position === "COPY";
    const darkSurface = inCopy ? isDarkCopyContext : surfaceTone === "DARK";

    return (
      <div className={`flex flex-wrap items-center gap-2 ${inCopy ? `pt-1 ${buttonJustifyClass}` : "px-4 py-2.5"}`}>
        {showPrimary && (
          <span
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.14em] ${getButtonClass(primaryButtonStyle, darkSurface)}`}
          >
            <span>{ctaText}</span>
            <ArrowUpRight size={12} />
          </span>
        )}
        {showSecondary && (
          <span
            className={`inline-flex items-center gap-1 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.14em] ${getButtonClass(secondaryButtonStyle, darkSurface)}`}
          >
            <Sparkles size={11} className={darkSurface ? "text-[#C5A880]" : "text-[#46513B] dark:text-[#9CAF88]"} />
            <span>{secCtaText}</span>
          </span>
        )}
      </div>
    );
  };

  const desktopImg = bannerForm.imageUrl || "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1200&q=80";
  const mobileImg = bannerForm.mobileImageUrl || desktopImg;
  const isHiddenForPreview =
    (previewDevice === "mobile" && !bannerForm.showOnMobile) ||
    (previewDevice === "desktop" && !bannerForm.showOnDesktop);

  const splitCols =
    splitRatio === "50_50"
      ? { copy: "col-span-6", media: "col-span-6" }
      : splitRatio === "33_67"
        ? { copy: "col-span-4", media: "col-span-8" }
        : { copy: "col-span-5", media: "col-span-7" };

  const overlaySurfaceClass =
    overlayTone === "DARK"
      ? overlayBackdrop
        ? "bg-white/88 text-neutral-950 backdrop-blur-md shadow-lg rounded-xl p-4"
        : "text-neutral-950"
      : overlayTone === "TRANSPARENT"
        ? overlayBackdrop
          ? "bg-black/35 text-white backdrop-blur-sm rounded-xl p-4"
          : "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
        : overlayBackdrop
          ? "bg-black/60 text-white backdrop-blur-md shadow-lg rounded-xl p-4"
          : "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]";

  const gradientScrimClass =
    stacked && !overlayBackdrop && overlayGradient && hasCopy
      ? overlayTone === "DARK"
        ? bannerForm.overlayVertical === "TOP"
          ? "bg-gradient-to-b from-white/80 via-white/30 to-transparent"
          : "bg-gradient-to-t from-white/80 via-white/30 to-transparent"
        : bannerForm.overlayVertical === "TOP"
          ? "bg-gradient-to-b from-black/70 via-black/25 to-transparent"
          : "bg-gradient-to-t from-black/70 via-black/25 to-transparent"
      : "";

  const mobileFrameClass = mobileHeightPx
    ? "w-full"
    : mobileAspect !== "AUTO"
      ? `${MOBILE_ASPECT_MAP[mobileAspect]} w-full`
      : `${SIZE_PREVIEW_MAP[bannerSize].mobile} w-full`;

  const desktopFrameClass = desktopHeightPx
    ? "w-full flex-1"
    : desktopAspect !== "AUTO"
      ? `${DESKTOP_ASPECT_MAP[desktopAspect]} w-full`
      : `${SIZE_PREVIEW_MAP[bannerSize].desktop} flex-1`;

  const previewFrameStyle: React.CSSProperties | undefined =
    previewDevice === "mobile"
      ? mobileHeightPx
        ? { height: `${Math.min(540, Math.max(120, Math.round(mobileHeightPx * 0.72)))}px` }
        : undefined
      : desktopHeightPx
        ? { height: `${Math.min(540, Math.max(120, Math.round(desktopHeightPx * 0.65)))}px` }
        : undefined;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 z-50 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 w-full max-w-6xl rounded-xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60">
          <div>
            <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-medium">
              {isGlobalDesign ? "Global Hero Design" : isEditing ? "Edit Campaign Banner" : "Create Campaign Banner"}
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isGlobalDesign ? "Save one design for all existing and future hero slides. Preview content is for illustration only." : "Edit artwork, text, links and schedule. Hero slides use Global Hero Design."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close banner editor"
            className="text-neutral-500 hover:text-black dark:hover:text-white p-1.5 rounded-md hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Form Controls (6 cols) */}
          <div className="lg:col-span-6 space-y-4 text-xs">
            {/* Quick Presets */}
            {!canEditDesign && <p className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">This slide uses Global Hero Design. Edit the shared design from the Banners page.</p>}
            {hasBannerButtons && canEditDesign && (
              <div className="space-y-1.5 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3 dark:border-neutral-800 dark:bg-neutral-900/50">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                  Quick Modern Templates
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "TALABAT_CARD", label: "Talabat App Card" },
                    { id: "MODERN_OVERLAY", label: "Overlay (No Box)" },
                    { id: "PURE_IMAGE", label: "Image Only (Clickable)" },
                    { id: "CLEAN_CTA_ONLY", label: "Image + 1 Button" },
                    { id: "EDITORIAL_SPLIT", label: "Side-by-Side Split" },
                    { id: "TEXT_ABOVE", label: "Text Above Image" },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id as any)}
                      className="rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 transition-colors hover:border-black hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:border-white dark:hover:bg-neutral-800"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isPromoStrip && (
              <div className="space-y-1.5 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3 dark:border-neutral-800 dark:bg-neutral-900/50">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                  Promo Strip Presets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "MUTED_STRIP", label: "Clean Muted Strip" },
                    { id: "DARK_STRIP", label: "Dark Luxury Strip" },
                    { id: "PILL_CARD", label: "Contained Card + Button" },
                    { id: "MINIMAL_LINK", label: "Minimal Thin Bar" },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyStripPreset(preset.id as any)}
                      className="rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 transition-colors hover:border-black hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:border-white dark:hover:bg-neutral-800"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Slot, Status, Sort Order */}
            {!isGlobalDesign && <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Banner Placement Slot</label>
                <select
                  value={bannerForm.slot}
                  onChange={(e) => setBannerForm({ ...bannerForm, ...(e.target.value === "HERO_SLIDER" ? heroDesign : {}), slot: e.target.value as BannerSlotType })}
                  className={fieldClass}
                >
                  <option value="HERO_SLIDER">Hero Slider (Top Masthead)</option>
                  <option value="CAMPAIGN_MID">Campaign Mid-Page (Offer Banner)</option>
                  <option value="PROMO_STRIP">Promo Strip (Top Strip)</option>
                  <option value="ANNOUNCEMENT_BAR">Announcement Bar (Site Header)</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Slide Order</label>
                <input
                  type="number"
                  value={bannerForm.sortOrder}
                  onChange={(e) => setBannerForm({ ...bannerForm, sortOrder: Number(e.target.value || 0) })}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 dark:border-neutral-800">
                <span className="font-medium text-neutral-800 dark:text-neutral-200">Active</span>
                <input
                  type="checkbox"
                  checked={bannerForm.isActive}
                  onChange={(e) => setBannerForm({ ...bannerForm, isActive: e.target.checked })}
                />
              </label>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Start Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={toDateTimeLocalInput(bannerForm.startsAt)}
                  onChange={(e) => setBannerForm({ ...bannerForm, startsAt: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">End Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={toDateTimeLocalInput(bannerForm.endsAt)}
                  onChange={(e) => setBannerForm({ ...bannerForm, endsAt: e.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>

            {/* Artwork (Web & Mobile) + Whole Banner Clickable Link */}
            <fieldset className="space-y-3 rounded-xl border border-neutral-300 p-3.5 dark:border-neutral-700">
              <legend className="px-1 text-sm font-semibold">
                {isPromoStrip ? "Destination URL & Optional Artwork" : "Web & Mobile Artwork + Click URL"}
              </legend>
              {hasBannerButtons && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <MediaUploadField
                    label="Web / Desktop Image"
                    value={bannerForm.imageUrl}
                    onChange={(url) => setBannerForm({ ...bannerForm, imageUrl: url })}
                    folder="muschio/banners/desktop"
                    hint="Recommended wide artwork (e.g. 1920x800)"
                  />
                  <MediaUploadField
                    label="Mobile Image (Separate crop)"
                    value={bannerForm.mobileImageUrl}
                    onChange={(url) => setBannerForm({ ...bannerForm, mobileImageUrl: url })}
                    folder="muschio/banners/mobile"
                    hint="Optional phone artwork (falls back to Web image)"
                  />
                </div>
              )}
              {(hasBannerButtons || isPromoStrip) ? (
                <label className="flex flex-col gap-1 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Link2 size={13} /> {isPromoStrip ? "Strip Click URL" : "Whole-Banner Click URL (makes entire image/banner clickable)"}
                  </span>
                  <input
                    value={bannerForm.bannerLinkUrl || bannerForm.ctaUrl || ""}
                    placeholder="/shop or /brands/amouage"
                    onChange={(event) =>
                      setBannerForm({
                        ...bannerForm,
                        bannerLinkUrl: event.target.value,
                        ...(isPromoStrip ? { ctaUrl: event.target.value } : {}),
                      })
                    }
                    className={fieldClass}
                  />
                </label>
              ) : (
                <label className="flex flex-col gap-1 font-medium">
                  Target URL
                  <input
                    value={bannerForm.ctaUrl}
                    placeholder="/shop"
                    onChange={(event) => setBannerForm({ ...bannerForm, ctaUrl: event.target.value })}
                    className={fieldClass}
                  />
                </label>
              )}
            </fieldset>
            </>}

            {/* Template, Size, Border & Surface Controls */}
            {showDesignControls && (
              <fieldset className="space-y-3 rounded-xl border border-neutral-300 p-3.5 dark:border-neutral-700">
                <legend className="px-1 text-sm font-semibold">
                  {isPromoStrip ? "Strip Design, Surface, Spacing & Border" : "Layout, Size, Card & Border"}
                </legend>

                <div className="grid gap-3 sm:grid-cols-2">
                  {hasBannerButtons && (
                    <>
                      <label className="flex flex-col gap-1 font-medium">
                        Content layout template
                        <select
                          value={layoutMode}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              contentLayout: event.target.value as BannerContentLayout["contentLayout"],
                            })
                          }
                        >
                          <option value="SPLIT">Separate image &amp; text (side-by-side)</option>
                          <option value="TEXT_ABOVE">Texts &amp; buttons above image</option>
                          <option value="TEXT_BELOW">Texts &amp; buttons below image</option>
                          <option value="STACKED">Float content over image</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 font-medium">
                        Banner size preset (height)
                        <select
                          value={bannerSize}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              bannerSize: event.target.value as BannerContentLayout["bannerSize"],
                            })
                          }
                        >
                          <option value="COMPACT">Compact</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="LARGE">Large</option>
                          <option value="FULL">Full showcase</option>
                        </select>
                      </label>
                    </>
                  )}

                  <label className="flex flex-col gap-1 font-medium">
                    Banner width
                    <select
                      value={bannerForm.bannerWidth ?? (isPromoStrip ? "FULL_WIDTH" : "CONTAINED")}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          bannerWidth: event.target.value as BannerContentLayout["bannerWidth"],
                        })
                      }
                    >
                      <option value="CONTAINED">Contained (1440px)</option>
                      <option value="STANDARD_1200">Standard (1200px)</option>
                      <option value="NARROW_960">Compact (960px)</option>
                      <option value="FULL_WIDTH">Full viewport width</option>
                    </select>
                  </label>

                  {hasBannerButtons && (
                    <>
                      <label className="flex flex-col gap-1 font-medium">
                        Web / Desktop aspect ratio
                        <select
                          value={desktopAspect}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              desktopAspect: event.target.value as BannerContentLayout["desktopAspect"],
                            })
                          }
                        >
                          <option value="AUTO">Auto (follows size / px height)</option>
                          <option value="CINEMATIC_21_9">Cinematic 21:9 (Slim wide)</option>
                          <option value="WIDE_16_9">Wide 16:9</option>
                          <option value="EDITORIAL_16_10">Editorial 16:10</option>
                          <option value="LANDSCAPE_4_3">Landscape 4:3</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 font-medium">
                        Mobile framing / aspect ratio
                        <select
                          value={mobileAspect}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              mobileAspect: event.target.value as BannerContentLayout["mobileAspect"],
                            })
                          }
                        >
                          <option value="AUTO">Auto (follows size / px height)</option>
                          <option value="WIDE_16_9">Wide 16:9</option>
                          <option value="LANDSCAPE_4_3">Landscape 4:3</option>
                          <option value="SQUARE_1_1">Square 1:1</option>
                          <option value="PORTRAIT_4_5">Portrait 4:5 (Mobile editorial)</option>
                          <option value="STORY_9_16">Tall Story 9:16</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 font-medium">
                        Exact Web height (px, optional)
                        <input
                          type="number"
                          min={120}
                          max={1000}
                          step={10}
                          placeholder="Auto (e.g. 420)"
                          value={desktopHeightPx ?? ""}
                          onChange={(event) => {
                            const raw = event.target.value;
                            setBannerForm({
                              ...bannerForm,
                              desktopHeightPx: raw === "" ? null : Number(raw),
                            });
                          }}
                          className={fieldClass}
                        />
                      </label>

                      <label className="flex flex-col gap-1 font-medium">
                        Exact Mobile height (px, optional)
                        <input
                          type="number"
                          min={120}
                          max={900}
                          step={10}
                          placeholder="Auto (e.g. 260)"
                          value={mobileHeightPx ?? ""}
                          onChange={(event) => {
                            const raw = event.target.value;
                            setBannerForm({
                              ...bannerForm,
                              mobileHeightPx: raw === "" ? null : Number(raw),
                            });
                          }}
                          className={fieldClass}
                        />
                      </label>

                      <label className="flex flex-col gap-1 font-medium">
                        Image fit
                        <select
                          value={imageFit}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              imageFit: event.target.value as BannerContentLayout["imageFit"],
                            })
                          }
                        >
                          <option value="COVER">Cover (fill frame)</option>
                          <option value="CONTAIN">Contain (full artwork, no crop)</option>
                        </select>
                      </label>
                    </>
                  )}

                  <label className="flex flex-col gap-1 font-medium">
                    Background surface
                    <select
                      value={surfaceTone}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          surfaceTone: event.target.value as BannerContentLayout["surfaceTone"],
                        })
                      }
                    >
                      <option value="TRANSPARENT">Transparent (no background)</option>
                      <option value="DEFAULT">Theme default</option>
                      <option value="MUTED">Soft muted</option>
                      <option value="LIGHT">Pure white</option>
                      <option value="DARK">Deep dark</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 font-medium">
                    Corner radius
                    <select
                      value={borderRadius}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          borderRadius: event.target.value as BannerContentLayout["borderRadius"],
                        })
                      }
                    >
                      <option value="NONE">Sharp (no radius)</option>
                      <option value="SM">Subtle (2px)</option>
                      <option value="MD">Medium (8px)</option>
                      <option value="LG">Large (16px)</option>
                      <option value="XL">Extra large (24px)</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 font-medium">
                    Content padding
                    <select
                      value={bannerPadding}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          bannerPadding: event.target.value as BannerContentLayout["bannerPadding"],
                        })
                      }
                    >
                      <option value="NONE">Tight / Minimal</option>
                      <option value="COMPACT">Compact</option>
                      <option value="BALANCED">Balanced</option>
                      <option value="SPACIOUS">Spacious</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 font-medium">
                    Headline size
                    <select
                      value={headlineSize}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          headlineSize: event.target.value as BannerContentLayout["headlineSize"],
                        })
                      }
                    >
                      <option value="SM">Small</option>
                      <option value="MD">Medium</option>
                      <option value="LG">Large</option>
                      <option value="XL">Editorial XL</option>
                    </select>
                  </label>

                  {!stacked && (
                    <label className="flex flex-col gap-1 font-medium">
                      Text alignment
                      <select
                        value={contentAlignment}
                        className={fieldClass}
                        onChange={(event) =>
                          setBannerForm({
                            ...bannerForm,
                            contentAlignment: event.target.value as BannerContentLayout["contentAlignment"],
                          })
                        }
                      >
                        <option value="START">Start (Left / Right RTL)</option>
                        <option value="CENTER">Center</option>
                        <option value="END">End</option>
                      </select>
                    </label>
                  )}

                  {isSplit && (
                    <label className="flex flex-col gap-1 font-medium">
                      Split column ratio
                      <select
                        value={splitRatio}
                        className={fieldClass}
                        onChange={(event) =>
                          setBannerForm({
                            ...bannerForm,
                            splitRatio: event.target.value as BannerContentLayout["splitRatio"],
                          })
                        }
                      >
                        <option value="40_60">40% Text / 60% Image</option>
                        <option value="50_50">50% Text / 50% Image</option>
                        <option value="33_67">33% Text / 67% Image</option>
                      </select>
                    </label>
                  )}
                </div>

                {stacked && (
                  <div className="grid gap-3 sm:grid-cols-3 pt-1">
                    <label className="flex flex-col gap-1 font-medium">
                      Horizontal position
                      <select
                        className={fieldClass}
                        value={bannerForm.overlayHorizontal ?? "START"}
                        onChange={(e) =>
                          setBannerForm({
                            ...bannerForm,
                            overlayHorizontal: e.target.value as BannerContentLayout["overlayHorizontal"],
                          })
                        }
                      >
                        <option value="START">Start</option>
                        <option value="CENTER">Center</option>
                        <option value="END">End</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 font-medium">
                      Vertical position
                      <select
                        className={fieldClass}
                        value={bannerForm.overlayVertical ?? "BOTTOM"}
                        onChange={(e) =>
                          setBannerForm({
                            ...bannerForm,
                            overlayVertical: e.target.value as BannerContentLayout["overlayVertical"],
                          })
                        }
                      >
                        <option value="TOP">Top</option>
                        <option value="CENTER">Center</option>
                        <option value="BOTTOM">Bottom</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 font-medium">
                      Overlay text tone
                      <select
                        className={fieldClass}
                        value={overlayTone}
                        onChange={(e) =>
                          setBannerForm({
                            ...bannerForm,
                            overlayTone: e.target.value as BannerContentLayout["overlayTone"],
                          })
                        }
                      >
                        <option value="LIGHT">Light text (for dark photos)</option>
                        <option value="DARK">Dark text (for bright photos)</option>
                        <option value="TRANSPARENT">Light text + shadow</option>
                      </select>
                    </label>
                  </div>
                )}

                {/* Visibility & Card/Border Toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={showBorder}
                      onChange={(event) => setBannerForm({ ...bannerForm, showBorder: event.target.checked })}
                    />
                    Show border
                  </label>
                  {stacked && (
                    <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                      <input
                        type="checkbox"
                        checked={overlayBackdrop}
                        onChange={(event) => setBannerForm({ ...bannerForm, overlayBackdrop: event.target.checked })}
                      />
                      Overlay card box
                    </label>
                  )}
                  {stacked && !overlayBackdrop && (
                    <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                      <input
                        type="checkbox"
                        checked={overlayGradient}
                        onChange={(event) => setBannerForm({ ...bannerForm, overlayGradient: event.target.checked })}
                      />
                      Edge gradient fade
                    </label>
                  )}
                  <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={showEyebrow}
                      onChange={(event) => setBannerForm({ ...bannerForm, showEyebrow: event.target.checked })}
                    />
                    Show eyebrow
                  </label>
                  <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={showHeadline}
                      onChange={(event) => setBannerForm({ ...bannerForm, showHeadline: event.target.checked })}
                    />
                    Show headline
                  </label>
                  <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={showSubtitle}
                      onChange={(event) => setBannerForm({ ...bannerForm, showSubtitle: event.target.checked })}
                    />
                    Show subtitle
                  </label>
                  <label className="flex min-h-9 items-center gap-2 rounded-lg border border-neutral-200 px-2.5 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={showOverlayBadge}
                      onChange={(event) => setBannerForm({ ...bannerForm, showOverlayBadge: event.target.checked })}
                    />
                    Show badge
                  </label>
                </div>
              </fieldset>
            )}

            {/* Promo Strip Optional CTA Button Controls */}
            {isPromoStrip && (
              <fieldset className="space-y-3 rounded-xl border border-neutral-300 p-3 dark:border-neutral-700">
                <legend className="px-1 text-sm font-semibold">Strip Action Button</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 font-medium">
                    Action display
                    <select
                      value={primaryPlacement === "HIDDEN" ? "HIDDEN" : "COPY"}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          buttonPlacement: event.target.value as BannerContentLayout["buttonPlacement"],
                          primaryButtonPlacement: event.target.value as BannerContentLayout["buttonPlacement"],
                        })
                      }
                    >
                      <option value="HIDDEN">Text + inline arrow only (compact)</option>
                      <option value="COPY">Show CTA button pill (e.g. Claim Offer)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 font-medium">
                    Pill style
                    <select
                      value={primaryButtonStyle}
                      className={fieldClass}
                      onChange={(event) =>
                        setBannerForm({
                          ...bannerForm,
                          primaryButtonStyle: event.target.value as "SOLID" | "OUTLINE" | "GLASS",
                        })
                      }
                    >
                      <option value="OUTLINE">Clean outline</option>
                      <option value="SOLID">Solid high-contrast</option>
                      <option value="GLASS">Translucent glass</option>
                    </select>
                  </label>
                  <label className="flex min-w-0 flex-col gap-1 font-medium">
                    Button label (EN)
                    <input
                      value={bannerForm.ctaTextEn}
                      placeholder="Claim Offer"
                      onChange={(event) => setBannerForm({ ...bannerForm, ctaTextEn: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1 font-medium">
                    Button label (AR)
                    <input
                      dir="rtl"
                      value={bannerForm.ctaTextAr}
                      placeholder="استفد من العرض"
                      onChange={(event) => setBannerForm({ ...bannerForm, ctaTextAr: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                </div>
              </fieldset>
            )}

            {/* Banner Buttons with explicit 0 / 1 / 2 mode */}
            {hasBannerButtons && (
              <fieldset className="space-y-3 rounded-xl border border-neutral-300 p-3 dark:border-neutral-700">
                <legend className="px-1 text-sm font-semibold">Banner buttons</legend>

                {canEditDesign && <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "NONE", label: "No buttons (banner click only)" },
                    { id: "ONE", label: "One button" },
                    { id: "TWO", label: "Two buttons" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyButtonsMode(opt.id as "NONE" | "ONE" | "TWO")}
                      className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                        buttonsMode === opt.id
                          ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                          : "border-neutral-300 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>}

                {buttonEditors.map((editor, idx) => {
                  if (buttonsMode === "NONE") return null;
                  if (idx === 1 && buttonsMode === "ONE") return null;
                  const placement = bannerForm[editor.placement] ?? bannerForm.buttonPlacement;
                  const buttonStyle = (bannerForm[editor.style] ?? (idx === 0 ? "SOLID" : "OUTLINE")) as "SOLID" | "OUTLINE" | "GLASS";
                  return (
                    <fieldset key={editor.placement} className="grid gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800 sm:grid-cols-2">
                      <legend className="px-1 font-semibold">{editor.title}</legend>
                      {canEditDesign && <><label className="flex flex-col gap-1 font-medium">
                        {stacked ? "Visibility" : "Position"}
                        <select
                          value={stacked && placement !== "HIDDEN" ? "COPY" : placement}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              [editor.placement]: event.target.value as BannerContentLayout["buttonPlacement"],
                            })
                          }
                        >
                          <option value="COPY">
                            {stacked ? "Show over image" : textAbove ? "With text (above image)" : textBelow ? "With text (below image)" : "Below banner text"}
                          </option>
                          {!stacked && <option value="ABOVE_IMAGE">Above image</option>}
                          {!stacked && <option value="BELOW_IMAGE">Below image</option>}
                          <option value="HIDDEN">Hide this button</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-medium">
                        Button style
                        <select
                          value={buttonStyle}
                          className={fieldClass}
                          onChange={(event) =>
                            setBannerForm({
                              ...bannerForm,
                              [editor.style]: event.target.value as "SOLID" | "OUTLINE" | "GLASS",
                            })
                          }
                        >
                          <option value="SOLID">Solid high-contrast</option>
                          <option value="OUTLINE">Clean outline</option>
                          <option value="GLASS">Translucent glass</option>
                        </select>
                      </label>
                      </>}
                      {!isGlobalDesign && placement !== "HIDDEN" && (
                        <>
                          <label className="flex min-w-0 flex-col gap-1 font-medium sm:col-span-2">
                            Destination URL
                            <input
                              value={bannerForm[editor.url]}
                              placeholder={editor.urlPlaceholder}
                              onChange={(event) => setBannerForm({ ...bannerForm, [editor.url]: event.target.value })}
                              className={fieldClass}
                            />
                          </label>
                          <label className="flex min-w-0 flex-col gap-1 font-medium">
                            Button label (EN)
                            <input
                              value={bannerForm[editor.en]}
                              placeholder={editor.enPlaceholder}
                              onChange={(event) => setBannerForm({ ...bannerForm, [editor.en]: event.target.value })}
                              className={fieldClass}
                            />
                          </label>
                          <label className="flex min-w-0 flex-col gap-1 font-medium">
                            Button label (AR)
                            <input
                              dir="rtl"
                              value={bannerForm[editor.ar]}
                              placeholder={editor.arPlaceholder}
                              onChange={(event) => setBannerForm({ ...bannerForm, [editor.ar]: event.target.value })}
                              className={fieldClass}
                            />
                          </label>
                        </>
                      )}
                    </fieldset>
                  );
                })}
              </fieldset>
            )}

            {/* Device & Layout Controls */}
            {isGlobalDesign && <div className="grid grid-cols-2 gap-3">
              <label>Desktop image position<select className={fieldClass} value={bannerForm.desktopImagePosition} onChange={(e) => setBannerForm({ ...bannerForm, desktopImagePosition: e.target.value as "LEFT" | "RIGHT" })}><option value="LEFT">Left</option><option value="RIGHT">Right</option></select></label>
              <label>Mobile image position<select className={fieldClass} value={bannerForm.mobileImagePosition} onChange={(e) => setBannerForm({ ...bannerForm, mobileImagePosition: e.target.value as "TOP" | "BOTTOM" })}><option value="TOP">Top</option><option value="BOTTOM">Bottom</option></select></label>
            </div>}
            {!isGlobalDesign && <>
            <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 block">
                Mobile &amp; Web View Visibility
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Web Controls */}
                <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                      <Monitor size={13} /> Web View
                    </span>
                    <button
                      type="button"
                      onClick={() => setBannerForm({ ...bannerForm, showOnDesktop: !bannerForm.showOnDesktop })}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                        bannerForm.showOnDesktop
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-neutral-200 dark:bg-neutral-800 text-neutral-500"
                      }`}
                    >
                      {bannerForm.showOnDesktop ? <Eye size={11} /> : <EyeOff size={11} />}
                      {bannerForm.showOnDesktop ? "Visible" : "Hidden"}
                    </button>
                  </div>
                  {isSplit && canEditDesign && (
                    <div className="flex gap-1.5">
                      {(["LEFT", "RIGHT"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, desktopImagePosition: pos })}
                          className={`flex-1 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                            bannerForm.desktopImagePosition === pos
                              ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                              : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                          }`}
                        >
                          Image {pos === "LEFT" ? "Left" : "Right"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mobile Controls */}
                <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                      <Smartphone size={13} /> Mobile View
                    </span>
                    <button
                      type="button"
                      onClick={() => setBannerForm({ ...bannerForm, showOnMobile: !bannerForm.showOnMobile })}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                        bannerForm.showOnMobile
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-neutral-200 dark:bg-neutral-800 text-neutral-500"
                      }`}
                    >
                      {bannerForm.showOnMobile ? <Eye size={11} /> : <EyeOff size={11} />}
                      {bannerForm.showOnMobile ? "Visible" : "Hidden"}
                    </button>
                  </div>
                  {isSplit && canEditDesign && (
                    <div className="flex gap-1.5">
                      {(["TOP", "BOTTOM"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, mobileImagePosition: pos })}
                          className={`flex-1 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                            bannerForm.mobileImagePosition === pos
                              ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                              : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                          }`}
                        >
                          Image {pos === "TOP" ? "Top" : "Bottom"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Bilingual Copy Fields */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Eyebrow Tag (EN)</label>
                <input
                  type="text"
                  placeholder="HAUTE PARFUMERIE · UAE"
                  value={bannerForm.eyebrowEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, eyebrowEn: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Eyebrow Tag (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="دار العطور الراقية · الإمارات"
                  value={bannerForm.eyebrowAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, eyebrowAr: e.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">
                  {showHeadline ? "Headline (EN · use | for italic)" : "Banner name (EN · hidden headline)"}
                </label>
                <input
                  type="text"
                  placeholder="The Art of | Noble Sillage"
                  value={bannerForm.titleEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, titleEn: e.target.value })}
                  className={`${fieldClass} font-medium`}
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Headline (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="فن | الحضور المهيب"
                  value={bannerForm.titleAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, titleAr: e.target.value })}
                  className={`${fieldClass} font-medium`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Subtitle (EN)</label>
                <textarea
                  rows={2}
                  value={bannerForm.subtitleEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, subtitleEn: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Subtitle (AR)</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={bannerForm.subtitleAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, subtitleAr: e.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Overlay Badge (EN)</label>
                <input
                  type="text"
                  placeholder="MUSCHIO SELECTION / 2026"
                  value={bannerForm.overlayLabelEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, overlayLabelEn: e.target.value })}
                  className={`${fieldClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Overlay Badge (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="مختارات موسكيو / ٢٠٢٦"
                  value={bannerForm.overlayLabelAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, overlayLabelAr: e.target.value })}
                  className={`${fieldClass} font-mono`}
                />
              </div>
            </div>
            </>}
          </div>

          {/* Right: Live Storefront Preview (6 cols) */}
          <div className="lg:col-span-6 flex flex-col space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                Live Storefront Preview
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("desktop")}
                    className={`px-2.5 py-1 inline-flex items-center gap-1 ${
                      previewDevice === "desktop"
                        ? "bg-black text-white dark:bg-white dark:text-black font-medium"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    <Monitor size={12} /> Web
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("mobile")}
                    className={`px-2.5 py-1 inline-flex items-center gap-1 ${
                      previewDevice === "mobile"
                        ? "bg-black text-white dark:bg-white dark:text-black font-medium"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    <Smartphone size={12} /> Mobile
                  </button>
                </div>

                <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPreviewLocale("en")}
                    className={`px-2 py-1 ${
                      previewLocale === "en"
                        ? "bg-black text-white dark:bg-white dark:text-black font-medium"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLocale("ar")}
                    className={`px-2 py-1 ${
                      previewLocale === "ar"
                        ? "bg-black text-white dark:bg-white dark:text-black font-medium"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    AR
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 p-4 flex items-center justify-center min-h-[380px]">
              {isHiddenForPreview ? (
                <div className="text-center space-y-2 text-neutral-500 dark:text-neutral-400 p-6">
                  <EyeOff size={28} className="mx-auto opacity-60" />
                  <p className="text-xs font-medium">
                    Hidden on {previewDevice === "mobile" ? "Mobile View" : "Web View"}
                  </p>
                  <p className="text-[11px] opacity-80">
                    Toggle visibility on the left to display this banner on {previewDevice}.
                  </p>
                </div>
              ) : isPromoStrip ? (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  className={previewDevice === "mobile" ? "w-[320px]" : "w-full"}
                >
                  <div
                    className={`${SURFACE_PREVIEW_MAP[surfaceTone]} ${
                      bannerForm.bannerWidth === "FULL_WIDTH"
                        ? "w-full rounded-none"
                        : bannerForm.bannerWidth === "NARROW_960"
                          ? `max-w-[74%] mx-auto ${RADIUS_PREVIEW_MAP[borderRadius]}`
                          : bannerForm.bannerWidth === "STANDARD_1200"
                            ? `max-w-[86%] mx-auto ${RADIUS_PREVIEW_MAP[borderRadius]}`
                            : `w-full ${RADIUS_PREVIEW_MAP[borderRadius]}`
                    } ${
                      bannerPadding === "NONE"
                        ? "py-2 px-3"
                        : bannerPadding === "SPACIOUS"
                          ? "py-4 px-5"
                          : bannerPadding === "BALANCED"
                            ? "py-3 px-4"
                            : "py-2.5 px-4"
                    } ${
                      showBorder
                        ? bannerForm.bannerWidth === "FULL_WIDTH"
                          ? "border-b border-neutral-300 dark:border-neutral-700"
                          : "border border-neutral-300 dark:border-neutral-700"
                        : ""
                    } shadow-sm`}
                  >
                    <div
                      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 ${
                        contentAlignment === "START"
                          ? "justify-between text-start"
                          : contentAlignment === "END"
                            ? "justify-end text-end"
                            : "justify-center text-center"
                      }`}
                    >
                      <div
                        className={`flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${
                          contentAlignment === "CENTER" ? "justify-center" : ""
                        }`}
                      >
                        {eyebrow && (
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${
                              surfaceTone === "DARK"
                                ? "bg-white/15 text-neutral-200"
                                : "bg-[#46513B]/15 text-[#46513B] dark:text-[#9CAF88]"
                            }`}
                          >
                            {eyebrow}
                          </span>
                        )}
                        {showHeadline && (
                          <span
                            className={`font-medium leading-snug ${
                              headlineSize === "SM"
                                ? "text-[11px]"
                                : headlineSize === "LG"
                                  ? "text-sm"
                                  : headlineSize === "XL"
                                    ? "text-[15px] font-semibold"
                                    : "text-xs"
                            }`}
                          >
                            {rawTitle.replaceAll("|", " ")}
                            {primaryPlacement === "HIDDEN" && (
                              <ArrowUpRight size={12} className="ms-1 inline-block align-[-1px] opacity-70 rtl:-scale-x-100" />
                            )}
                          </span>
                        )}
                        {subtitle && (
                          <span className="text-[11px] opacity-75">{subtitle}</span>
                        )}
                      </div>
                      {primaryPlacement !== "HIDDEN" && Boolean((isAr ? bannerForm.ctaTextAr : bannerForm.ctaTextEn).trim()) && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium ${getButtonClass(
                            primaryButtonStyle,
                            surfaceTone === "DARK",
                          )}`}
                        >
                          <span>{isAr ? bannerForm.ctaTextAr : bannerForm.ctaTextEn}</span>
                          <ArrowUpRight size={11} className="rtl:-scale-x-100" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  className={`overflow-hidden ${SURFACE_PREVIEW_MAP[surfaceTone]} ${RADIUS_PREVIEW_MAP[borderRadius]} ${
                    showBorder ? "border border-neutral-300 dark:border-neutral-700" : ""
                  } ${
                    previewDevice === "mobile"
                      ? "w-[320px] shadow-xl"
                      : bannerForm.bannerWidth === "FULL_WIDTH"
                        ? "w-full shadow-lg"
                        : bannerForm.bannerWidth === "NARROW_960"
                          ? "w-full max-w-[74%] mx-auto shadow-lg"
                          : bannerForm.bannerWidth === "STANDARD_1200"
                            ? "w-full max-w-[86%] mx-auto shadow-lg"
                            : "w-full max-w-[94%] mx-auto shadow-lg"
                  }`}
                >
                  <div
                    className={
                      stacked
                        ? "relative"
                        : textAbove || textBelow
                          ? "flex flex-col"
                          : previewDevice === "mobile"
                            ? "flex flex-col"
                            : "grid grid-cols-12"
                    }
                  >
                    {hasCopy && (
                      <div
                        className={
                          stacked
                            ? `absolute z-10 flex ${previewDevice === "mobile" ? "max-w-[90%]" : "max-w-[82%]"} flex-col gap-2 ${overlaySurfaceClass} ${
                                bannerForm.overlayHorizontal === "CENTER"
                                  ? "left-1/2 -translate-x-1/2 items-center text-center"
                                  : bannerForm.overlayHorizontal === "END"
                                    ? "end-4 items-end text-end"
                                    : "start-4 items-start text-start"
                              } ${
                                bannerForm.overlayVertical === "TOP"
                                  ? "top-4"
                                  : bannerForm.overlayVertical === "BOTTOM"
                                    ? "bottom-4"
                                    : "top-1/2 -translate-y-1/2"
                              }`
                            : textAbove
                              ? `order-1 flex flex-col justify-center space-y-2 ${PADDING_PREVIEW_MAP[bannerPadding]} ${alignItemsClass}`
                              : textBelow
                                ? `order-2 flex flex-col justify-center space-y-2 ${PADDING_PREVIEW_MAP[bannerPadding]} ${alignItemsClass}`
                                : previewDevice === "mobile"
                                  ? `${bannerForm.mobileImagePosition === "TOP" ? "order-2" : "order-1"} flex flex-col space-y-2 ${PADDING_PREVIEW_MAP[bannerPadding]} ${alignItemsClass}`
                                  : `${splitCols.copy} ${bannerForm.desktopImagePosition === "LEFT" ? "order-2" : "order-1"} flex flex-col justify-center space-y-2.5 ${PADDING_PREVIEW_MAP[bannerPadding]} ${alignItemsClass}`
                        }
                      >
                        {eyebrow && (
                          <span
                            className={`text-[9px] font-sans uppercase tracking-[0.18em] font-semibold ${
                              stacked || surfaceTone === "DARK"
                                ? "text-inherit opacity-90"
                                : "text-[#46513B] dark:text-[#9CAF88]"
                            }`}
                          >
                            {eyebrow}
                          </span>
                        )}
                        {showHeadline && (
                          <h4
                            className={`font-serif font-normal leading-[1.08] text-inherit ${
                              previewDevice === "mobile"
                                ? HEADLINE_PREVIEW_MAP[headlineSize].mobile
                                : HEADLINE_PREVIEW_MAP[headlineSize].desktop
                            }`}
                          >
                            {titleMain}
                            {titleEm ? " " : ""}
                            {titleEm && <em className="italic font-serif">{titleEm}</em>}
                          </h4>
                        )}
                        {subtitle && (
                          <p
                            className={`text-[11px] leading-relaxed line-clamp-3 max-w-md ${
                              stacked || surfaceTone === "DARK"
                                ? "text-inherit opacity-90"
                                : "text-neutral-600 dark:text-neutral-400"
                            }`}
                          >
                            {subtitle}
                          </p>
                        )}
                        {stacked && overlayLabel && (
                          <span className="inline-block rounded px-2 py-0.5 text-[10px] uppercase tracking-wider bg-black/15 dark:bg-white/15">
                            {overlayLabel}
                          </span>
                        )}
                        {previewButtons("COPY")}
                      </div>
                    )}

                    <div
                      className={
                        stacked
                          ? "w-full"
                          : textAbove
                            ? "order-2 flex flex-col"
                            : textBelow
                              ? "order-1 flex flex-col"
                              : previewDevice === "mobile"
                                ? `${hasCopy && bannerForm.mobileImagePosition === "BOTTOM" ? "order-2" : "order-1"} flex flex-col`
                                : `${hasCopy ? splitCols.media : "col-span-12"} ${hasCopy && bannerForm.desktopImagePosition === "RIGHT" ? "order-2" : "order-1"} flex flex-col`
                      }
                    >
                      {previewButtons("ABOVE_IMAGE")}
                      <div
                        className={`relative bg-neutral-200/70 dark:bg-neutral-800/70 overflow-hidden ${
                          previewDevice === "mobile"
                            ? mobileFrameClass
                            : desktopFrameClass
                        }`}
                        style={previewFrameStyle}
                      >
                        <img
                          src={previewDevice === "mobile" ? mobileImg : desktopImg}
                          alt="Banner Preview"
                          className={`absolute inset-0 h-full w-full ${imageFit === "CONTAIN" ? "object-contain p-2" : "object-cover"}`}
                        />
                        {gradientScrimClass && <div className={`pointer-events-none absolute inset-0 ${gradientScrimClass}`} />}
                        {!stacked && overlayLabel && (
                          <div className="absolute bottom-3 start-3 bg-white/90 dark:bg-black/85 px-2.5 py-1 text-[9px] font-mono uppercase tracking-[0.15em] text-neutral-900 dark:text-white">
                            {overlayLabel}
                          </div>
                        )}
                      </div>
                      {previewButtons("BELOW_IMAGE")}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60">
          <div className="min-w-0 flex-1">
            {saveError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {saveError}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded text-xs transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="px-5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded transition-colors flex items-center gap-1.5 disabled:opacity-50 shadow-md shadow-black/10"
            >
              {isSaving ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{isEditing ? "Updating Banner..." : "Saving Banner..."}</span>
                </>
              ) : (
                <span>{isGlobalDesign ? "Save for All Hero Slides" : isEditing ? "Update Banner" : "Save Banner"}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
