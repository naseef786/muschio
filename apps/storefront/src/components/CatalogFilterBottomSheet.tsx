"use client";

import React, { useEffect, useMemo, useState, useRef } from "react";
import Image from "next/image";
import { Check, ChevronDown, RotateCcw, Search, X } from "lucide-react";
import { customerCopy } from "../lib/customer-copy";
import { needsUnoptimizedImage } from "../lib/image-source";

export type CatalogAvailabilityFilter = "all" | "in_stock" | "out_of_stock";

export interface CatalogFilterOption {
  slug: string;
  nameEn: string;
  nameAr?: string;
  colorHex?: string | null;
  imageUrl?: string | null;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  productCount?: number;
}

export interface CatalogSortOption {
  value: string;
  labelEn: string;
  labelAr: string;
}

export interface CatalogBrandTypeOption {
  type: "NICHE" | "DESIGNER";
  brandCount?: number;
  productCount?: number;
}

interface CatalogFilterBottomSheetProps {
  showOnDesktop?: boolean;
  open: boolean;
  onClose: () => void;
  locale: "en" | "ar";
  activeCount: number;
  resultCount: number;
  // Sort
  sort: string;
  onSortChange: (value: string) => void;
  sortOptions: CatalogSortOption[];
  // Availability
  availability: CatalogAvailabilityFilter;
  onAvailabilityChange: (value: CatalogAvailabilityFilter) => void;
  inStockCount?: number;
  outOfStockCount?: number;
  // Price range
  minPrice: string;
  maxPrice: string;
  onMinPriceChange: (value: string) => void;
  onMaxPriceChange: (value: string) => void;
  highestPrice: number;
  // House Type
  brandType?: string | null;
  onBrandTypeChange?: (value: string | null) => void;
  brandTypeOptions?: CatalogBrandTypeOption[];
  // Family
  families: CatalogFilterOption[];
  selectedFamily: string;
  onFamilyChange: (slug: string) => void;
  // Optional Profile & Tags (used on /shop)
  profiles?: CatalogFilterOption[];
  selectedProfile?: string;
  onProfileChange?: (slug: string) => void;
  tags?: CatalogFilterOption[];
  selectedTag?: string | null;
  onTagChange?: (slug: string | null) => void;
  // Reset
  onClearAll: () => void;
}

function ScentProfileFilterSection({
  profiles,
  selectedProfile,
  onProfileChange,
  isAr,
  c,
}: {
  profiles: CatalogFilterOption[];
  selectedProfile: string;
  onProfileChange: (slug: string) => void;
  isAr: boolean;
  c: (en: string, ar: string) => string;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [showAll, setShowAll] = useState(false);

  const sortedProfiles = useMemo(() => {
    return [...profiles].sort((a, b) => {
      const aHasDesc = Boolean(a.descriptionEn?.trim() || a.descriptionAr?.trim());
      const bHasDesc = Boolean(b.descriptionEn?.trim() || b.descriptionAr?.trim());
      if (aHasDesc !== bHasDesc) return aHasDesc ? -1 : 1;
      const aCount = typeof a.productCount === "number" ? a.productCount : -1;
      const bCount = typeof b.productCount === "number" ? b.productCount : -1;
      if (aCount !== bCount) return bCount - aCount;
      return a.nameEn.localeCompare(b.nameEn);
    });
  }, [profiles]);

  const query = searchTerm.trim().toLowerCase();
  const filteredProfiles = useMemo(() => {
    if (!query) return sortedProfiles;
    return sortedProfiles.filter(
      (p) =>
        p.nameEn.toLowerCase().includes(query) ||
        (p.nameAr || "").toLowerCase().includes(query) ||
        p.slug.toLowerCase().includes(query),
    );
  }, [sortedProfiles, query]);

  const defaultLimit = 10;
  const selectedIndex = filteredProfiles.findIndex((p) => p.slug === selectedProfile);
  const effectiveExpanded = showAll || Boolean(query) || selectedIndex >= defaultLimit;
  const visibleProfiles = effectiveExpanded ? filteredProfiles : filteredProfiles.slice(0, defaultLimit);
  const hiddenCount = Math.max(0, filteredProfiles.length - visibleProfiles.length);

  return (
    <CollapsibleSection title={c("Scent Profile", "المجموعة العطرية")} defaultOpen={false}>
      <div className="space-y-3">
        {profiles.length > 8 && (
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-luxury-muted"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={c("Find a scent profile...", "ابحث عن مجموعة عطرية...")}
              aria-label={c("Find a scent profile", "ابحث عن مجموعة عطرية")}
              className="w-full min-h-9 rounded-full border border-luxury-borderBold bg-luxury-surface2/60 ps-8 pe-8 py-1.5 text-xs text-luxury-text placeholder:text-luxury-muted focus:border-luxury-text focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label={c("Clear search", "مسح البحث")}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-luxury-muted hover:text-luxury-text"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!query && (
            <button
              type="button"
              onClick={() => onProfileChange("")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selectedProfile === ""
                  ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                  : "border-luxury-borderBold bg-luxury-surface text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2"
              }`}
            >
              <span>{c("All", "الكل")}</span>
            </button>
          )}

          {visibleProfiles.map((prof) => {
            const active = selectedProfile === prof.slug;
            const label = isAr ? prof.nameAr || prof.nameEn : prof.nameEn;
            const count = typeof prof.productCount === "number" ? prof.productCount : null;
            return (
              <button
                key={prof.slug}
                type="button"
                onClick={() => onProfileChange(active ? "" : prof.slug)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full border py-1 ps-1.5 pe-3 text-xs font-medium transition-colors ${
                  active
                    ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                    : "border-luxury-borderBold bg-luxury-surface text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2"
                }`}
              >
                {prof.imageUrl ? (
                  <span
                    className={`relative size-6 shrink-0 overflow-hidden rounded-full border ${
                      active ? "border-white/25" : "border-luxury-border"
                    }`}
                  >
                    <Image
                      src={prof.imageUrl}
                      alt=""
                      fill
                      sizes="24px"
                      unoptimized={needsUnoptimizedImage(prof.imageUrl)}
                      className="object-cover"
                    />
                  </span>
                ) : (
                  <span
                    className="ms-1 size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: prof.colorHex || "#46513B" }}
                  />
                )}
                <span>{label}</span>
                {count !== null && (
                  <span
                    className={`text-[10px] tabular-nums ${
                      active ? "opacity-75" : "text-luxury-muted"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {filteredProfiles.length === 0 && (
          <p className="text-xs text-luxury-muted py-1">
            {c("No matching scent profiles.", "لا توجد مجموعات مطابقة.")}
          </p>
        )}

        {!query && filteredProfiles.length > defaultLimit && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-luxury-text transition-colors"
          >
            <span>
              {effectiveExpanded
                ? c("Show fewer", "عرض أقل")
                : c(`Show ${hiddenCount} more`, `عرض ${hiddenCount} أخرى`)}
            </span>
            <ChevronDown
              size={13}
              className={`transition-transform ${effectiveExpanded ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>
    </CollapsibleSection>
  );
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultOpen);
  return (
    <div className="border-b border-luxury-border/75 py-4 last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 py-0.5 text-start"
      >
        <span className="text-[15px] font-medium text-luxury-text">{title}</span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-luxury-muted transition-transform duration-200 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>
      {expanded && <div className="pt-3.5">{children}</div>}
    </div>
  );
}

export function CatalogFilterBottomSheet({
  showOnDesktop = false,
  open,
  onClose,
  locale,
  activeCount,
  resultCount,
  sort,
  onSortChange,
  sortOptions,
  availability,
  onAvailabilityChange,
  inStockCount,
  outOfStockCount,
  minPrice,
  maxPrice,
  onMinPriceChange,
  onMaxPriceChange,
  highestPrice,
  brandType,
  onBrandTypeChange,
  brandTypeOptions = [{ type: "NICHE" }, { type: "DESIGNER" }],
  families,
  selectedFamily,
  onFamilyChange,
  profiles,
  selectedProfile = "",
  onProfileChange,
  tags,
  selectedTag = null,
  onTagChange,
  onClearAll,
}: CatalogFilterBottomSheetProps) {
  const isAr = locale === "ar";
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab") {
        const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select, [tabindex='0']") || [])
          .filter((element) => element.getClientRects().length > 0);
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  const formattedHighest = Number.isFinite(highestPrice) && highestPrice > 0
    ? highestPrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "0.00";

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] ${showOnDesktop ? "md:items-center md:p-6" : "md:hidden"}`}
      onClick={onClose}
      dir={isAr ? "rtl" : "ltr"}
    >
      <div
        ref={dialogRef}
        style={showOnDesktop ? { maxWidth: 576 } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={c("Filter Fragrances", "تصفية العطور")}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-luxury-borderBold bg-luxury-canvas shadow-[0_-18px_48px_rgba(0,0,0,0.22)] animate-slide-up ${showOnDesktop ? "md:max-w-xl md:rounded-3xl md:border" : ""}`}
      >
        {/* Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <span aria-hidden="true" className="h-1 w-11 rounded-full bg-luxury-borderBold" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 border-b border-luxury-border px-5 pb-3.5 pt-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-luxury-text">
              {c("Filter", "تصفية")}
            </h2>
            <span className="inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-luxury-surface2 px-2 text-xs font-mono font-semibold text-luxury-text">
              {activeCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-medium text-accent hover:bg-accent/10 transition-colors"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>{c("Clear all", "مسح الكل")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={c("Close filters", "إغلاق الفلاتر")}
              className="flex size-9 items-center justify-center rounded-full border border-luxury-borderBold bg-luxury-surface text-luxury-text hover:bg-luxury-surface2 transition-colors"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Filter Sections */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-1">
          {/* Availability */}
          <CollapsibleSection title={c("Availability", "التوفر")} defaultOpen={true}>
            <div className="space-y-2.5">
              {([
                {
                  id: "in_stock" as const,
                  label: c("In stock", "متوفر"),
                  count: inStockCount,
                },
                {
                  id: "out_of_stock" as const,
                  label: c("Out of stock", "غير متوفر"),
                  count: outOfStockCount,
                },
              ]).map((item) => {
                const checked = availability === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => onAvailabilityChange(checked ? "all" : item.id)}
                    className="flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-1 py-1 text-start"
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          checked
                            ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                            : "border-luxury-borderBold bg-luxury-surface"
                        }`}
                      >
                        {checked && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
                      </span>
                      <span className={`text-sm ${checked ? "font-medium text-luxury-text" : "text-luxury-muted"}`}>
                        {item.label}
                      </span>
                    </span>
                    {typeof item.count === "number" && (
                      <span className="text-xs font-mono text-luxury-muted">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </CollapsibleSection>

          {/* Price */}
          <CollapsibleSection title={c("Price", "السعر")} defaultOpen={true}>
            <div className="space-y-3">
              {/* Quick Price Preset Pills */}
              <div className="flex flex-wrap gap-2">
                {[
                  { label: c("Under AED 350", "أقل من ٣٥٠ د.إ"), min: "", max: "350" },
                  { label: c("AED 350–700", "٣٥٠–٧٠٠ د.إ"), min: "350", max: "700" },
                  { label: c("AED 700+", "٧٠٠+ د.إ"), min: "700", max: "" },
                ].map((preset) => {
                  const active = minPrice === preset.min && maxPrice === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (active) {
                          onMinPriceChange("");
                          onMaxPriceChange("");
                        } else {
                          onMinPriceChange(preset.min);
                          onMaxPriceChange(preset.max);
                        }
                      }}
                      className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                          : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                <label className="relative flex min-h-11 items-center rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 focus-within:border-luxury-text">
                  <span className="text-xs font-medium text-luxury-muted shrink-0">
                    {c("AED", "د.إ")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="0"
                    aria-label={c("Minimum price", "أقل سعر")}
                    value={minPrice}
                    onChange={(e) => onMinPriceChange(e.target.value)}
                    className="w-full bg-transparent text-end text-sm font-medium text-luxury-text placeholder:text-luxury-muted focus:outline-none"
                  />
                </label>

                <span className="text-xs font-medium text-luxury-muted">
                  {c("to", "إلى")}
                </span>

                <label className="relative flex min-h-11 items-center rounded-xl border border-luxury-borderBold bg-luxury-surface px-3 focus-within:border-luxury-text">
                  <span className="text-xs font-medium text-luxury-muted shrink-0">
                    {c("AED", "د.إ")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder={highestPrice > 0 ? String(Math.ceil(highestPrice)) : "2000"}
                    aria-label={c("Maximum price", "أعلى سعر")}
                    value={maxPrice}
                    onChange={(e) => onMaxPriceChange(e.target.value)}
                    className="w-full bg-transparent text-end text-sm font-medium text-luxury-text placeholder:text-luxury-muted focus:outline-none"
                  />
                </label>
              </div>

              {highestPrice > 0 && (
                <p className="text-xs text-luxury-muted">
                  {c(
                    `The highest price is AED ${formattedHighest}`,
                    `أعلى سعر حالياً هو ${formattedHighest} د.إ`,
                  )}
                </p>
              )}
            </div>
          </CollapsibleSection>

          {/* Sort */}
          <CollapsibleSection title={c("Sort", "الترتيب")} defaultOpen={true}>
            <div className="grid grid-cols-2 gap-2">
              {sortOptions.map((opt) => {
                const active = sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSortChange(opt.value)}
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs font-medium transition-colors ${
                      active
                        ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                        : "border-luxury-borderBold bg-luxury-surface text-luxury-text hover:border-luxury-text/40"
                    }`}
                  >
                    <span className="line-clamp-1">{c(opt.labelEn, opt.labelAr)}</span>
                    {active && <Check size={13} className="shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </CollapsibleSection>

          {/* House Category */}
          {onBrandTypeChange && (
            <CollapsibleSection title={c("House Category", "تصنيف الدار")} defaultOpen={true}>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: c("All Brands", "كل الدور"), value: null },
                  ...brandTypeOptions.map((option) => ({
                    label: option.type === "NICHE" ? c("Niche Fragrances", "عطور نيش") : c("Designer Fragrances", "عطور ديزاينر"),
                    value: option.type,
                  })),
                ].map((opt) => {
                  const active = brandType === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onBrandTypeChange(opt.value)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                          : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
                      }`}
                    >
                      {active && <Check size={12} aria-hidden="true" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}

          {/* Scent Family */}
          {families.length > 0 && (
            <CollapsibleSection title={c("Fragrance Family", "العائلة العطرية")} defaultOpen={true}>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={selectedFamily === ""}
                  onClick={() => onFamilyChange("")}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                    selectedFamily === ""
                      ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                      : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
                  }`}
                >
                  <span>{c("All families", "كل العائلات")}</span>
                </button>
                {families.map((fam) => {
                  const active = selectedFamily === fam.slug;
                  return (
                    <button
                      key={fam.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onFamilyChange(active ? "" : fam.slug)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                          : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
                      }`}
                    >
                      {active && <Check size={12} aria-hidden="true" />}
                      <span>{isAr ? fam.nameAr || fam.nameEn : fam.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}

          {/* Scent Profiles (if provided) */}
          {profiles && profiles.length > 0 && onProfileChange && (
            <ScentProfileFilterSection
              profiles={profiles}
              selectedProfile={selectedProfile || ""}
              onProfileChange={onProfileChange}
              isAr={isAr}
              c={c}
            />
          )}

          {/* Tags (if provided) */}
          {tags && tags.length > 0 && onTagChange && (
            <CollapsibleSection title={c("Curations", "المختارات")} defaultOpen={false}>
              <div className="flex flex-wrap gap-2">
                {tags.map((tg) => {
                  const active = selectedTag === tg.slug;
                  return (
                    <button
                      key={tg.slug}
                      type="button"
                      onClick={() => onTagChange(active ? null : tg.slug)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "border-luxury-text bg-luxury-text text-luxury-canvas"
                          : "border-luxury-borderBold bg-luxury-surface text-luxury-text"
                      }`}
                    >
                      {tg.colorHex && (
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: tg.colorHex }}
                        />
                      )}
                      <span>{isAr ? tg.nameAr || tg.nameEn : tg.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        <div className="flex items-center gap-2.5 border-t border-luxury-border bg-luxury-canvas px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shrink-0">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="flex min-h-12 shrink-0 items-center justify-center rounded-full border border-luxury-borderBold bg-luxury-surface px-5 py-3 text-sm font-medium text-luxury-text transition-colors hover:bg-luxury-surface2"
            >
              {c("Reset", "إعادة")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-luxury-text px-6 py-3 text-sm font-semibold text-luxury-canvas shadow-md transition-opacity hover:opacity-90"
          >
            {c(
              `See ${resultCount} ${resultCount === 1 ? "item" : "items"}`,
              `عرض ${resultCount} منتج`,
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
