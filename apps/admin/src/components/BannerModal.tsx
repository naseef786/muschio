import React, { useState } from "react";
import { X, Loader2, Monitor, Smartphone, Eye, EyeOff, ArrowUpRight, Sparkles } from "lucide-react";
import { MediaUploadField } from "./MediaUploadField";

export type BannerSlotType = "HERO_SLIDER" | "CAMPAIGN_MID" | "PROMO_STRIP" | "ANNOUNCEMENT_BAR";

export interface BannerFormState {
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
  startsAt: string;
  endsAt: string;
  mobileImagePosition: "TOP" | "BOTTOM";
  desktopImagePosition: "LEFT" | "RIGHT";
  showOnMobile: boolean;
  showOnDesktop: boolean;
}

interface BannerModalProps {
  isOpen: boolean;
  isEditing: boolean;
  isSaving: boolean;
  bannerForm: BannerFormState;
  setBannerForm: React.Dispatch<React.SetStateAction<BannerFormState>>;
  onClose: () => void;
  onSave: () => void;
}

export function BannerModal({
  isOpen,
  isEditing,
  isSaving,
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

  const eyebrow = isAr ? bannerForm.eyebrowAr || bannerForm.eyebrowEn : bannerForm.eyebrowEn;
  const subtitle = isAr ? bannerForm.subtitleAr || bannerForm.subtitleEn : bannerForm.subtitleEn;
  const ctaText = isAr ? bannerForm.ctaTextAr || bannerForm.ctaTextEn || "تسوق الآن" : bannerForm.ctaTextEn || "Shop the Collection";
  const secCtaText = isAr ? bannerForm.secondaryCtaTextAr || bannerForm.secondaryCtaTextEn : bannerForm.secondaryCtaTextEn;
  const overlayLabel = isAr ? bannerForm.overlayLabelAr || bannerForm.overlayLabelEn : bannerForm.overlayLabelEn;

  const desktopImg = bannerForm.imageUrl || "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1200&q=80";
  const mobileImg = bannerForm.mobileImageUrl || desktopImg;
  const isHiddenForPreview =
    (previewDevice === "mobile" && !bannerForm.showOnMobile) ||
    (previewDevice === "desktop" && !bannerForm.showOnDesktop);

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
              {isEditing ? "Edit Campaign Banner" : "Create Campaign Banner"}
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Configure Mobile & Web visibility, image placement, and preview live before publishing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-black dark:hover:text-white p-1.5 rounded-md hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Form Controls (6 cols) */}
          <div className="lg:col-span-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Banner Placement Slot</label>
                <select
                  value={bannerForm.slot}
                  onChange={(e) => setBannerForm({ ...bannerForm, slot: e.target.value as BannerSlotType })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded focus:outline-none focus:border-black dark:focus:border-white font-medium"
                >
                  <option value="HERO_SLIDER">Hero Slider (Top Masthead Campaign)</option>
                  <option value="CAMPAIGN_MID">Campaign Mid-Page (Offer Banner)</option>
                  <option value="PROMO_STRIP">Promo Strip (Promotional Strip)</option>
                  <option value="ANNOUNCEMENT_BAR">Announcement Bar (Top Site Header)</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Target URL</label>
                <input
                  type="text"
                  placeholder="/shop?deal=true"
                  value={bannerForm.ctaUrl}
                  onChange={(e) => setBannerForm({ ...bannerForm, ctaUrl: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
            </div>

            {/* Device & Layout Controls */}
            <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 block">
                Mobile & Web View Layout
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
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Eyebrow Tag (EN)</label>
                <input
                  type="text"
                  placeholder="HAUTE PARFUMERIE · UAE"
                  value={bannerForm.eyebrowEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, eyebrowEn: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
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
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Headline (EN · use | for italic)</label>
                <input
                  type="text"
                  placeholder="The Art of | Noble Sillage"
                  value={bannerForm.titleEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, titleEn: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded font-medium"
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
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded font-medium"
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
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Subtitle (AR)</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={bannerForm.subtitleAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, subtitleAr: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">CTA Button (EN)</label>
                <input
                  type="text"
                  placeholder="Shop the Collection"
                  value={bannerForm.ctaTextEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, ctaTextEn: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">CTA Button (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="تسوق المجموعة"
                  value={bannerForm.ctaTextAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, ctaTextAr: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">2nd CTA (EN)</label>
                <input
                  type="text"
                  placeholder="AI Sommelier"
                  value={bannerForm.secondaryCtaTextEn}
                  onChange={(e) => setBannerForm({ ...bannerForm, secondaryCtaTextEn: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">2nd CTA (AR)</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="مستشار العطور"
                  value={bannerForm.secondaryCtaTextAr}
                  onChange={(e) => setBannerForm({ ...bannerForm, secondaryCtaTextAr: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded"
                />
              </div>
              <div>
                <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">2nd URL</label>
                <input
                  type="text"
                  placeholder="/discover/ai"
                  value={bannerForm.secondaryCtaUrl}
                  onChange={(e) => setBannerForm({ ...bannerForm, secondaryCtaUrl: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded font-mono"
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
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded font-mono"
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
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded font-mono"
                />
              </div>
            </div>

            <MediaUploadField
              label="Desktop Artwork (1920x800)"
              value={bannerForm.imageUrl}
              onChange={(url) => setBannerForm({ ...bannerForm, imageUrl: url })}
              folder="muschio/banners/desktop"
              hint="Wide luxury campaign creative for web"
            />

            <MediaUploadField
              label="Mobile Artwork (Optional - 800x1000)"
              value={bannerForm.mobileImageUrl}
              onChange={(url) => setBannerForm({ ...bannerForm, mobileImageUrl: url })}
              folder="muschio/banners/mobile"
              hint="Optional mobile-specific crop (falls back to desktop image)"
            />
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
              ) : (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  className={
                    previewDevice === "mobile"
                      ? "w-[320px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 shadow-xl rounded-2xl overflow-hidden"
                      : "w-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg overflow-hidden"
                  }
                >
                  <div
                    className={
                      previewDevice === "mobile"
                        ? "flex flex-col"
                        : "grid grid-cols-12"
                    }
                  >
                    {/* Copy */}
                    <div
                      className={`${
                        previewDevice === "mobile"
                          ? `${bannerForm.mobileImagePosition === "TOP" ? "order-2" : "order-1"} p-5 space-y-3`
                          : `col-span-5 ${bannerForm.desktopImagePosition === "LEFT" ? "order-2" : "order-1"} p-6 flex flex-col justify-center space-y-3`
                      }`}
                    >
                      {eyebrow && (
                        <span className="text-[9px] font-sans uppercase tracking-[0.18em] text-[#46513B] dark:text-[#9CAF88] font-semibold">
                          {eyebrow}
                        </span>
                      )}
                      <h4
                        className={`font-serif font-normal text-neutral-900 dark:text-white leading-[1.08] ${
                          previewDevice === "mobile" ? "text-2xl" : "text-2xl xl:text-3xl"
                        }`}
                      >
                        {titleMain}
                        {titleEm ? " " : ""}
                        {titleEm && <em className="italic font-serif">{titleEm}</em>}
                      </h4>
                      {subtitle && (
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-3">
                          {subtitle}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-white dark:bg-white dark:text-black text-[10px] uppercase tracking-[0.14em] font-medium">
                          <span>{ctaText}</span>
                          <ArrowUpRight size={12} />
                        </span>
                        {secCtaText && (
                          <span className="inline-flex items-center gap-1 px-3 py-2 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-[10px] uppercase tracking-[0.14em] font-medium">
                            <Sparkles size={11} className="text-[#46513B]" />
                            <span>{secCtaText}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Image */}
                    <div
                      className={`relative bg-neutral-200 dark:bg-neutral-800 overflow-hidden ${
                        previewDevice === "mobile"
                          ? `${bannerForm.mobileImagePosition === "TOP" ? "order-1" : "order-2"} h-48 w-full`
                          : `col-span-7 ${bannerForm.desktopImagePosition === "LEFT" ? "order-1" : "order-2"} min-h-[260px]`
                      }`}
                    >
                      <img
                        src={previewDevice === "mobile" ? mobileImg : desktopImg}
                        alt="Banner Preview"
                        className="w-full h-full object-cover"
                      />
                      {overlayLabel && (
                        <div className="absolute bottom-3 start-3 bg-white/90 dark:bg-black/85 px-2.5 py-1 text-[9px] font-mono uppercase tracking-[0.15em] text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-700">
                          {overlayLabel}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex justify-end gap-2 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60">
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
              <span>{isEditing ? "Update Banner" : "Save Banner"}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
