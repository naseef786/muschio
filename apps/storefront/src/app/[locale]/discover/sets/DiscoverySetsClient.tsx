"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Button, PriceDisplay } from "@muschio/ui";
import {
  Check,
  Gift,
  CheckCircle2,
  ShoppingBag,
  Sparkles,
  X,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Link } from "../../../../navigation";
import { useCart } from "../../../../context/cart-context";
import { muschioApi } from "../../../../lib/api";
import { customerCopy } from "../../../../lib/customer-copy";

export interface SampleItem {
  id: string;
  nameEn: string;
  nameAr: string;
  brand: string;
  concentration: string;
  image: string;
  notes: string[];
}

export interface DiscoveryOffer {
  available: boolean;
  requiredCount: number;
  product: {
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    descriptionEn: string;
    descriptionAr: string;
    brandName: string;
    images: string[];
  } | null;
  variant: {
    id: string;
    sku: string;
    price: number;
    compareAtPrice: number | null;
    currency: "AED";
    stock: number;
  } | null;
  voucher: {
    active: boolean;
    value: number;
    currency: "AED";
    descriptionEn: string | null;
    descriptionAr: string | null;
  } | null;
  sampleCount: number;
}

export default function DiscoverySetsClient({ locale, initialOffer, initialSamples }: {
  locale: "en" | "ar";
  initialOffer: DiscoveryOffer | null;
  initialSamples: SampleItem[];
}) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [offer, setOffer] = useState<DiscoveryOffer | null>(initialOffer);
  const [samples, setSamples] = useState<SampleItem[]>(initialSamples);
  const [loading, setLoading] = useState(initialOffer === null);
  const [loadError, setLoadError] = useState(false);
  const [selectedSamples, setSelectedSamples] = useState<string[]>([]);
  const [addedToCart, setAddedToCart] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { addItem, setCartDrawerOpen } = useCart();

  useEffect(() => {
    let active = true;
    Promise.all([
      muschioApi.getDiscoverySetOffer(),
      muschioApi.getDiscoverySamples(),
    ])
      .then(([offerData, sampleData]) => {
        if (!active) return;
        if (!offerData) {
          setLoadError(true);
          setLoading(false);
          return;
        }
        setOffer(offerData);
        if (Array.isArray(sampleData)) {
          const mapped: SampleItem[] = sampleData.map((v: any) => {
            const prod = v.product;
            const noteNames: string[] = Array.isArray(prod?.notes)
              ? prod.notes.map((pn: any) => (isAr ? pn.note.nameAr : pn.note.nameEn))
              : [];
            return {
              id: v.id,
              nameEn: prod.nameEn,
              nameAr: prod.nameAr,
              brand: prod.brand?.name || "",
              concentration: String(prod.concentration || "").replaceAll("_", " "),
              image: prod.images?.[0] || "/product-placeholder.svg",
              notes: noteNames.slice(0, 3),
            };
          });
          setSamples(mapped);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAr]);

  const requiredCount = offer?.requiredCount || 5;
  const isAvailable = Boolean(
    offer?.available && offer.product && offer.variant && samples.length >= requiredCount,
  );
  const isComplete = selectedSamples.length === requiredCount;
  const remainingCount = Math.max(0, requiredCount - selectedSamples.length);

  const toggleSample = (id: string) => {
    if (selectedSamples.includes(id)) {
      setSelectedSamples(selectedSamples.filter((s) => s !== id));
    } else if (selectedSamples.length < requiredCount) {
      setSelectedSamples([...selectedSamples, id]);
    }
  };

  const removeSlot = (id: string) => {
    setSelectedSamples(selectedSamples.filter((s) => s !== id));
  };

  const handleAddBox = async () => {
    if (!isAvailable || !isComplete || isAdding || !offer?.product || !offer.variant) return;
    setIsAdding(true);
    setActionError(null);

    const chosenSampleObjects = selectedSamples
      .map((id) => samples.find((s) => s.id === id))
      .filter(Boolean) as SampleItem[];

    const chosenNamesEn = chosenSampleObjects.map((s) => s.nameEn).join(", ");
    const chosenNamesAr = chosenSampleObjects.map((s) => s.nameAr).join("، ");

    try {
      await addItem({
        variantId: offer.variant.id,
        slug: offer.product.slug,
        title: isAr ? offer.product.nameAr : offer.product.nameEn,
        titleAr: offer.product.nameAr,
        brand: offer.product.brandName,
        price: offer.variant.price,
        compareAtPrice: offer.variant.compareAtPrice ?? undefined,
        quantity: 1,
        image:
          offer.product.images[0] ||
          chosenSampleObjects[0]?.image ||
          "/product-placeholder.svg",
        sizeLabel: isAr
          ? `${requiredCount} عينات: ${chosenNamesAr}`
          : `${requiredCount} Vials: ${chosenNamesEn}`,
      });

      setAddedToCart(true);
      setCartDrawerOpen(true);
      setTimeout(() => setAddedToCart(false), 3500);
    } catch (err: any) {
      setActionError(
        err?.message ||
          c("Unable to add the sample set right now.", "تعذر إضافة مجموعة العينات حالياً."),
      );
    } finally {
      setIsAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-24 flex flex-col items-center justify-center text-xs text-luxury-muted space-y-3">
        <h1 className="sr-only">{c("Discovery Sets", "مجموعات العينات")}</h1>
        <Loader2 size={24} className="animate-spin text-accent" />
        <span>{c("Loading available sample sets…", "جاري تحميل مجموعات العينات المتاحة…")}</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center space-y-4">
        <AlertCircle size={32} className="mx-auto text-luxury-muted" />
        <h1 className="font-serif text-3xl text-luxury-text font-normal">
          {c("Discovery Sets Unavailable", "مجموعات العينات غير متاحة حالياً")}
        </h1>
        <p className="text-sm text-luxury-muted max-w-md mx-auto">
          {c(
            "We could not load current discovery set availability right now. Please check back shortly.",
            "تعذر التحقق من توفر مجموعات العينات حالياً. يرجى المحاولة لاحقاً.",
          )}
        </p>
        <Link href="/shop" className="editorial-button inline-flex">
          <span>{c("Browse Fragrances", "تصفح العطور")}</span>
        </Link>
      </div>
    );
  }

  if (!isAvailable || !offer?.product || !offer.variant) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center space-y-4">
        <Gift size={32} className="mx-auto text-luxury-muted" />
        <h1 className="font-serif text-3xl text-luxury-text font-normal">
          {c("No Discovery Set Available", "لا توجد مجموعة عينات متاحة حالياً")}
        </h1>
        <p className="text-sm text-luxury-muted max-w-md mx-auto">
          {c(
            "There is currently no published discovery set or enough sample vials in stock.",
            "لا توجد حالياً مجموعة عينات منشورة أو مخزون كافٍ من العينات.",
          )}
        </p>
        <Link href="/shop" className="editorial-button inline-flex">
          <span>{c("Shop", "تسوق العطور")}</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-12 pb-32 sm:pb-16 space-y-8 sm:space-y-12">
      <div className="max-w-3xl space-y-3 pb-6 border-b border-luxury-border">
        <div className="inline-flex items-center gap-2 text-accent text-xs font-sans uppercase tracking-[0.2em] font-medium">
          <Gift size={14} />
          <span>{c("Discovery Set", "مجموعة العينات")}</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-5xl text-luxury-text font-normal leading-tight">
          {c(offer.product.nameEn, offer.product.nameAr)}
        </h1>
        {(offer.product.descriptionEn || offer.product.descriptionAr) && (
          <p className="text-xs sm:text-sm text-luxury-muted font-sans leading-relaxed">
            {c(offer.product.descriptionEn, offer.product.descriptionAr)}
          </p>
        )}
      </div>

      {/* Visual Slot Selection Tray */}
      <div className="border border-luxury-border bg-luxury-surface p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-serif text-lg sm:text-xl text-luxury-text font-normal">
              {c(
                `Your Box: ${selectedSamples.length} of ${requiredCount} Selected`,
                `صندوقك: ${selectedSamples.length} من ${requiredCount} محددة`,
              )}
            </span>
            {isComplete && (
              <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
            )}
          </div>
          <span className="text-xs text-luxury-muted font-sans">
            {isComplete
              ? c("Ready to add to bag", "جاهز للإضافة للحقيبة")
              : c(
                  `Please select ${remainingCount} more ${remainingCount === 1 ? "sample" : "samples"}`,
                  `يرجى اختيار ${remainingCount} عينات إضافية`,
                )}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-4">
          {Array.from({ length: requiredCount }).map((_, slotIdx) => {
            const sampleId = selectedSamples[slotIdx];
            const sample = sampleId ? samples.find((s) => s.id === sampleId) : null;

            return (
              <div
                key={slotIdx}
                className={`relative aspect-[3/4] p-2.5 flex flex-col justify-between border transition-all ${
                  sample
                    ? "border-luxury-borderBold bg-luxury-surface2 shadow-sm"
                    : "border-dashed border-luxury-border bg-luxury-canvas/50 text-luxury-muted"
                }`}
              >
                {sample ? (
                  <>
                    <button
                      type="button"
                      onClick={() => removeSlot(sample.id)}
                      className="absolute top-1.5 end-1.5 z-10 w-6 h-6 bg-luxury-surface/90 border border-luxury-border flex items-center justify-center text-luxury-muted hover:text-luxury-text transition-colors rounded-full"
                      aria-label={c("Remove sample", "إزالة العينة")}
                    >
                      <X size={12} />
                    </button>
                    <div className="relative flex-1 w-full my-1">
                      <Image
                        src={sample.image}
                        alt={c(sample.nameEn, sample.nameAr)}
                        fill
                        sizes="(max-width: 640px) 120px, 160px"
                        className="object-contain object-center p-1"
                      />
                    </div>
                    <div className="text-center pt-1 border-t border-luxury-border/60">
                      <span className="text-[10px] uppercase tracking-wider text-luxury-muted block truncate font-sans">
                        {sample.brand}
                      </span>
                      <span className="text-[11px] font-serif text-luxury-text line-clamp-1 leading-tight">
                        {c(sample.nameEn, sample.nameAr)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-2">
                    <span className="w-8 h-8 rounded-full border border-dashed border-luxury-border flex items-center justify-center text-xs font-serif text-luxury-muted mb-2">
                      {slotIdx + 1}
                    </span>
                    <span className="text-[11px] font-sans text-luxury-muted">
                      {c("Empty Slot", "خانة فارغة")}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing Summary — strictly from backend offer */}
      <div className="border border-luxury-border bg-luxury-surface p-4 sm:p-8 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">
              <PriceDisplay price={offer.variant.price} locale={locale} />
            </span>
            {offer.variant.compareAtPrice !== null &&
              offer.variant.compareAtPrice > offer.variant.price && (
                <span className="text-sm text-luxury-muted line-through">
                  <PriceDisplay price={offer.variant.compareAtPrice} locale={locale} />
                </span>
              )}
          </div>

          {offer.voucher?.active && (
            <p className="text-xs text-luxury-muted font-sans flex items-center gap-2">
              <Sparkles size={13} className="text-accent flex-shrink-0" />
              <span>
                {c(
                  offer.voucher.descriptionEn ||
                    `Includes a ${offer.voucher.value} ${offer.voucher.currency} voucher under active promotion terms.`,
                  offer.voucher.descriptionAr ||
                    `تشمل قسيمة بقيمة ${offer.voucher.value} ${offer.voucher.currency} وفق شروط العرض الفعّال.`,
                )}
              </span>
            </p>
          )}

          {actionError && (
            <p className="text-xs text-red-600" role="alert">{actionError}</p>
          )}
        </div>

        <Button
          variant="primary"
          size="lg"
          disabled={!isComplete || isAdding}
          onClick={handleAddBox}
          className="w-full sm:w-auto min-w-[240px] h-12 text-xs uppercase tracking-widest font-sans"
        >
          {addedToCart ? (
            <span className="flex items-center gap-2 text-emerald-400">
              <Check size={16} />
              <span>{c("Added to Bag", "تمت الإضافة للحقيبة")}</span>
            </span>
          ) : isAdding ? (
            <span className="flex items-center gap-2">
              <Loader2 size={16} className="animate-spin" />
              <span>{c("Adding to Bag…", "جاري الإضافة…")}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <ShoppingBag size={16} />
              <span>
                {isComplete
                  ? c("Add Discovery Box to Bag", "أضف الصندوق للحقيبة")
                  : c(`Select ${remainingCount} More`, `اختر ${remainingCount} عينات`)}
              </span>
            </span>
          )}
        </Button>
      </div>

      {/* Available Samples Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="eyebrow">{c("AVAILABLE SAMPLES", "العينات المتاحة")}</span>
          <span className="text-xs text-luxury-muted">
            {samples.length} {c("Available", "متوفر")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
          {samples.map((sample) => {
            const isSelected = selectedSamples.includes(sample.id);
            const canSelect = isSelected || selectedSamples.length < requiredCount;

            return (
              <div
                key={sample.id}
                onClick={() => toggleSample(sample.id)}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleSample(sample.id);
                  }
                }}
                className={`group cursor-pointer border p-3.5 sm:p-5 transition-all duration-200 flex flex-row items-center gap-3.5 sm:gap-4 relative select-none ${
                  isSelected
                    ? "border-accent bg-accent/5 dark:bg-accent/10 shadow-sm"
                    : canSelect
                      ? "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold"
                      : "border-luxury-border/60 bg-luxury-canvas opacity-60 cursor-not-allowed"
                }`}
              >
                <div className="relative h-20 w-16 sm:h-24 sm:w-20 bg-luxury-surface2 border border-luxury-border overflow-hidden flex-shrink-0">
                  <Image
                    src={sample.image}
                    alt={c(sample.nameEn, sample.nameAr)}
                    fill
                    sizes="(max-width: 640px) 70px, 90px"
                    className="object-cover object-center group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-sans uppercase tracking-[0.12em] text-luxury-muted block truncate">
                      {sample.brand}
                    </span>
                    {isSelected ? (
                      <span className="w-5 h-5 rounded-full bg-accent text-luxury-canvas flex items-center justify-center flex-shrink-0">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full border border-luxury-border flex-shrink-0 group-hover:border-luxury-text transition-colors" />
                    )}
                  </div>
                  <h3 className="font-serif text-sm sm:text-base text-luxury-text font-normal truncate mt-0.5">
                    {c(sample.nameEn, sample.nameAr)}
                  </h3>
                  {sample.concentration && (
                    <span className="text-[10px] text-accent font-medium block mt-0.5 truncate font-sans">
                      {sample.concentration}
                    </span>
                  )}
                  {sample.notes.length > 0 && (
                    <div className="flex items-center gap-1 mt-2 overflow-hidden">
                      {sample.notes.slice(0, 2).map((note, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-sans px-1.5 py-0.5 bg-luxury-surface2 border border-luxury-border text-luxury-muted truncate max-w-[85px]"
                        >
                          {note}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Fixed Summary Bar */}
      <div className="fixed bottom-0 inset-x-0 sm:hidden z-40 bg-luxury-surface/95 backdrop-blur-md border-t border-luxury-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shadow-2xl">
        <div className="flex flex-col">
          <span className="font-serif text-lg font-medium text-luxury-text">
            <PriceDisplay price={offer.variant.price} locale={locale} />
          </span>
          <span className="text-[11px] text-luxury-muted font-sans">
            {isComplete
              ? c(`${requiredCount} of ${requiredCount} Selected`, `${requiredCount} من ${requiredCount} محددة`)
              : c(`${remainingCount} more needed`, `متبقي ${remainingCount} عينات`)}
          </span>
        </div>
        <Button
          variant="primary"
          size="sm"
          disabled={!isComplete || isAdding}
          onClick={handleAddBox}
          className="h-10 px-4 text-xs font-sans uppercase tracking-wider flex-shrink-0 min-w-[140px]"
        >
          {addedToCart ? (
            <span className="flex items-center gap-1.5 text-emerald-400">
              <Check size={14} />
              <span>{c("Added", "تمت الإضافة")}</span>
            </span>
          ) : isAdding ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <span className="flex items-center gap-1.5">
              <ShoppingBag size={14} />
              <span>{c("Add to Bag", "أضف للحقيبة")}</span>
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
