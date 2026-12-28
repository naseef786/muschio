"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { Heart } from "lucide-react";
import { CollectionTemplateConfig } from "@muschio/types";
import { formatCurrency } from "@muschio/ui";
import { Link } from "../navigation";
import { useWishlist } from "../context/wishlist-context";
import { useStorefrontDesign } from "../context/storefront-design-context";
import { productCardCopy } from "../lib/customer-copy";
import { safeImageSource, needsUnoptimizedImage } from "../lib/image-source";

export interface ProductCardVariant {
  id?: string;
  sku?: string;
  volume?: string | number;
  volumeMl?: number | null;
  sizeLabelEn?: string;
  sizeLabelAr?: string;
  basePrice?: number | null;
  regularPrice?: number;
  originalPrice?: number;
  price: number;
  compareAtPrice?: number | null;
  salePrice?: number | null;
  discountPrice?: number | null;
  stock?: number;
  stockQuantity?: number;
  availableQuantity?: number;
  warehouse?: string;
  isDefault?: boolean;
  isSampleVial?: boolean;
}

export interface ProductCardProps {
  slug: string;
  nameEn: string;
  nameAr?: string;
  brand: string;
  brandType?: string;
  concentration?: string;
  price?: number;
  compareAtPrice?: number | null;
  variants?: ProductCardVariant[];
  hasMultipleVariants?: boolean;
  image: string;
  secondaryImage?: string;
  images?: string[];
  prefetch?: boolean;
  badge?: string | null;
  tags?: Array<{
    id: string;
    nameEn: string;
    nameAr?: string;
    slug: string;
    colorHex?: string | null;
    isFeatured?: boolean;
  }>;
  locale?: "en" | "ar";
  aspectRatio?: "3/4" | "square" | "4/5" | "1/1";
  templateOverride?: CollectionTemplateConfig;
}

export function ProductCard({
  slug,
  nameEn,
  nameAr,
  brand,
  brandType,
  concentration,
  price,
  compareAtPrice,
  variants,
  image,
  images,
  prefetch,
  locale = "en",
  aspectRatio,
  templateOverride,
}: ProductCardProps) {
  const isAr = locale === "ar";
  const { isInWishlist, toggleWishlist } = useWishlist();
  const { collectionTemplate } = useStorefrontDesign();
  const template = templateOverride || collectionTemplate;
  const isWishlisted = isInWishlist(slug);

  const title = isAr && nameAr ? nameAr : nameEn;
  const copy = productCardCopy[locale];
  const primaryImage = safeImageSource(
    [...(images ?? []), image]
      .filter((src): src is string => typeof src === "string" && Boolean(src.trim()))
      .map((src) => src.trim()).find((src) => safeImageSource(src)),
  ) || "/product-placeholder.svg";

  const [imgFailed, setImgFailed] = useState(false);

  const activeVariants: ProductCardVariant[] = useMemo(() => {
    const rawList = variants && variants.length > 0 ? variants : [];
    const fullBottles = rawList.filter(
      (v: ProductCardVariant) => !v.isSampleVial && (v.volumeMl ? v.volumeMl > 5 : true),
    );
    const toSort = fullBottles.length > 0 ? fullBottles : rawList;
    return [...toSort].sort((a, b) => {
      const volA = a.volumeMl ?? (typeof a.volume === "number" ? a.volume : parseInt(String(a.volume || "").replace(/[^0-9]/g, "")) || 0);
      const volB = b.volumeMl ?? (typeof b.volume === "number" ? b.volume : parseInt(String(b.volume || "").replace(/[^0-9]/g, "")) || 0);
      return volA - volB;
    });
  }, [variants]);

  const isOutOfStock = useMemo(() => {
    if (activeVariants.length === 0) return false;
    return activeVariants.every((v) => {
      const stock = v.stock ?? v.stockQuantity ?? v.availableQuantity ?? 0;
      return stock <= 0;
    });
  }, [activeVariants]);

  const { displayPrice, displayCompareAtPrice, isDiscounted, discountPercent } = useMemo(() => {
    const pickPricing = (v: ProductCardVariant) => {
      const regular = Number(
        v.basePrice ??
          v.regularPrice ??
          v.originalPrice ??
          (v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : v.price),
      );
      const rawDisc =
        v.salePrice !== null && v.salePrice !== undefined
          ? Number(v.salePrice)
          : v.discountPrice !== null && v.discountPrice !== undefined
            ? Number(v.discountPrice)
            : v.compareAtPrice && v.compareAtPrice > v.price
              ? Number(v.price)
              : null;
      const hasDisc = rawDisc !== null && rawDisc > 0 && rawDisc < regular;
      const sellingPrice = hasDisc ? rawDisc! : v.price || regular;
      const comparePrice = hasDisc ? regular : null;
      return { sellingPrice, comparePrice, hasDisc };
    };

    if (activeVariants.length > 0) {
      const parsed = activeVariants.map(pickPricing).sort((a, b) => a.sellingPrice - b.sellingPrice);
      const lowest = parsed[0] || { sellingPrice: price || 0, comparePrice: null, hasDisc: false };
      const pct =
        lowest.hasDisc && lowest.comparePrice
          ? Math.round(((lowest.comparePrice - lowest.sellingPrice) / lowest.comparePrice) * 100)
          : 0;
      return {
        displayPrice: lowest.sellingPrice,
        displayCompareAtPrice: lowest.comparePrice,
        isDiscounted: lowest.hasDisc,
        discountPercent: pct,
      };
    }

    const basePrice = price || 0;
    const baseCompare = compareAtPrice || null;
    const hasDisc = Boolean(baseCompare && baseCompare > basePrice);
    const pct =
      hasDisc && baseCompare
        ? Math.round(((baseCompare - basePrice) / baseCompare) * 100)
        : 0;
    return {
      displayPrice: basePrice,
      displayCompareAtPrice: hasDisc ? baseCompare : null,
      isDiscounted: hasDisc,
      discountPercent: pct,
    };
  }, [activeVariants, price, compareAtPrice]);

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist({
      slug,
      nameEn,
      nameAr,
      brand,
      brandType: (brandType as "NICHE" | "DESIGNER") || "NICHE",
      concentration: concentration || "Extrait de Parfum",
      price: displayPrice,
      compareAtPrice: displayCompareAtPrice,
      image: primaryImage,
      variantId: activeVariants[0]?.id || "",
    });
  };

  const resolvedRatio = aspectRatio || template.imageRatio || "1/1";
  const aspectClass =
    resolvedRatio === "1/1" || resolvedRatio === "square"
      ? "aspect-square"
      : resolvedRatio === "3/4"
        ? "aspect-[3/4]"
        : "aspect-[4/5]";

  const fitClass =
    template.imageFit === "cover"
      ? "object-cover object-center transition-transform duration-500 ease-out group-hover/cover:scale-[1.03]"
      : "object-contain object-center p-2 sm:p-3 transition-transform duration-500 ease-out group-hover/cover:scale-[1.03]";

  const lineClampClass =
    template.nameMaxLines === 1
      ? "line-clamp-1"
      : template.nameMaxLines === 3
        ? "line-clamp-3"
        : "line-clamp-2";

  const surfaceClasses = [
    "group relative flex flex-col h-full select-none font-sans rounded-sm transition-colors",
    template.cardBorders ? "border border-luxury-border bg-luxury-surface" : "",
    template.cardShadows ? "shadow-xs hover:shadow-sm" : "",
    template.cardBorders
      ? template.cardSize === "spacious"
        ? "p-3"
        : template.cardSize === "standard"
          ? "p-2.5"
          : "p-2"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const bottleSizesText = useMemo(() => {
    if (!template.showBottleSize || activeVariants.length === 0) return "";
    const labels = activeVariants
      .map((v) => {
        const num =
          v.volumeMl ??
          (typeof v.volume === "number"
            ? v.volume
            : parseInt(String(v.volume || "").replace(/[^0-9]/g, "")) || "");
        return num ? `${num}ml` : "";
      })
      .filter(Boolean);
    return Array.from(new Set(labels)).slice(0, 3).join(" · ");
  }, [activeVariants, template.showBottleSize]);

  return (
    <article
      data-testid="product-card"
      data-card-size={template.cardSize}
      data-image-ratio={resolvedRatio}
      className={surfaceClasses}
    >
      <div
        className={`relative ${aspectClass} w-full bg-luxury-surface2 overflow-hidden rounded-sm select-none`}
      >
        {isOutOfStock && (
          <div className="absolute top-2 start-2 z-20 pointer-events-none">
            <span className="px-1.5 py-0.5 text-[10px] uppercase font-sans tracking-wider bg-white/95 dark:bg-black/90 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 rounded-sm">
              {isAr ? "نفذت الكمية" : "Out of Stock"}
            </span>
          </div>
        )}

        {!isOutOfStock && template.showDiscountBadge && isDiscounted && discountPercent > 0 && (
          <div className="absolute top-2 start-2 z-20 pointer-events-none">
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-sm">
              -{discountPercent}%
            </span>
          </div>
        )}

        {template.showWishlist && (
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={
              isWishlisted
                ? isAr
                  ? "إزالة من المفضلة"
                  : "Remove from Wishlist"
                : isAr
                  ? "إضافة إلى المفضلة"
                  : "Add to Wishlist"
            }
            aria-pressed={isWishlisted}
            className="absolute top-1.5 end-1.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/70 bg-white/80 text-neutral-900 backdrop-blur-xs transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-900 dark:border-white/15 dark:bg-neutral-950/75 dark:text-white dark:hover:bg-neutral-950 dark:focus-visible:ring-white"
          >
            <Heart
              size={14}
              strokeWidth={1.5}
              className={
                isWishlisted
                  ? "fill-black text-black dark:fill-white dark:text-white"
                  : "text-neutral-700 dark:text-neutral-300"
              }
            />
          </button>
        )}

        <Link
          href={`/product/${slug}`}
          prefetch={prefetch}
          aria-label={`${copy.viewProduct}: ${title}`}
          className="group/cover relative block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-900 dark:focus-visible:ring-white"
        >
          <Image
            src={imgFailed ? "/product-placeholder.svg" : primaryImage}
            unoptimized={!imgFailed && needsUnoptimizedImage(primaryImage)}
            alt={title}
            fill
            sizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 20vw"
            className={fitClass}
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        </Link>
      </div>

      <Link
        href={`/product/${slug}`}
        prefetch={prefetch}
        className={`${template.cardSize === "spacious" ? "pt-3" : "pt-2"} pb-0.5 flex flex-col flex-1 justify-between text-start font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-white`}
      >
        <div className="space-y-0.5">
          {template.showBrandName && (
            <p className="text-[11px] font-semibold tracking-wider uppercase text-luxury-text truncate">
              {brand}
            </p>
          )}

          <h3
            className={`text-xs sm:text-[13px] font-normal text-luxury-text leading-snug ${lineClampClass} group-hover:text-accent transition-colors`}
          >
            {title}
          </h3>

          {bottleSizesText && (
            <p className="text-[11px] text-luxury-muted truncate">{bottleSizesText}</p>
          )}
        </div>

        <div className="pt-1 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-xs sm:text-[13px] font-semibold text-luxury-text">
            {activeVariants.length > 1
              ? `${isAr ? "من " : "From "}${formatCurrency(displayPrice, "AED", locale)}`
              : formatCurrency(displayPrice, "AED", locale)}
          </span>

          {isDiscounted && displayCompareAtPrice && (
            <span className="text-[11px] text-luxury-muted line-through font-normal">
              {formatCurrency(displayCompareAtPrice, "AED", locale)}
            </span>
          )}
        </div>
      </Link>
    </article>
  );
}
