"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import {
  DEFAULT_PRODUCT_GALLERY_CONFIG,
  ProductGalleryConfig,
} from "@muschio/types";

interface ProductImageGalleryProps {
  images: string[];
  alt: string;
  locale: "en" | "ar";
  config?: ProductGalleryConfig;
  overlayActions?: React.ReactNode;
}

export function ProductImageGallery({
  images: rawImages,
  alt,
  locale,
  config = DEFAULT_PRODUCT_GALLERY_CONFIG,
  overlayActions,
}: ProductImageGalleryProps) {
  const isAr = locale === "ar";
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const thumbStripRef = useRef<HTMLDivElement>(null);

  const sanitizedImages = rawImages
    .filter((src): src is string => typeof src === "string" && Boolean(src.trim()))
    .map((src) => src.trim());
  const images = sanitizedImages.length > 0 ? sanitizedImages : ["/product-placeholder.svg"];

  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [zoomOpen, setZoomOpen] = useState(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, images.length - 1));

  useEffect(() => {
    setActiveIndex(0);
  }, [images.length, images[0]]);

  // Observe visible slide inside the horizontal scroll-snap track (works in LTR & RTL)
  useEffect(() => {
    const track = trackRef.current;
    if (!track || images.length <= 1 || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idx = Number((entry.target as HTMLElement).dataset.slideIndex);
            if (!Number.isNaN(idx)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idx;
            }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.5) {
          setActiveIndex(bestIdx);
        }
      },
      { root: track, threshold: [0.55, 0.85] },
    );

    slideRefs.current.slice(0, images.length).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [images.length]);

  // Keep active thumbnail visible within the horizontal strip without scrolling the outer page
  useEffect(() => {
    const strip = thumbStripRef.current;
    const thumb = thumbRefs.current[safeIndex];
    if (!strip || !thumb) return;
    const targetLeft = thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2;
    strip.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [safeIndex]);

  const scrollToSlide = (idx: number) => {
    const bounded = Math.max(0, Math.min(images.length - 1, idx));
    setActiveIndex(bounded);
    const track = trackRef.current;
    const slide = slideRefs.current[bounded];
    if (!track || !slide) return;
    track.scrollTo({
      left: slide.offsetLeft - track.offsetLeft,
      behavior: "smooth",
    });
  };

  const ratioClass =
    config.aspectRatio === "1/1"
      ? "aspect-square"
      : config.aspectRatio === "3/4"
        ? "aspect-[3/4]"
        : "aspect-[4/5]";

  const fitClass = config.imageFit === "cover" ? "object-cover object-center" : "object-contain p-3 sm:p-5";
  const isSideThumbs =
    config.showThumbnails &&
    config.thumbnailPosition === "side" &&
    images.length > 1;

  const resolveSrc = (src: string) => (failedUrls[src] ? "/product-placeholder.svg" : src);

  return (
    <div className="lg:sticky lg:top-24 space-y-3 sm:space-y-4">
      <div className={isSideThumbs ? "md:grid md:grid-cols-[72px_minmax(0,1fr)] md:gap-3.5 md:items-start" : ""}>
        {isSideThumbs && (
          <div className="hidden md:flex md:flex-col gap-2.5 max-h-[520px] overflow-y-auto no-scrollbar">
            {images.map((src, idx) => (
              <button
                key={`side-thumb-${src}-${idx}`}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={isAr ? `عرض الصورة ${idx + 1}` : `View image ${idx + 1}`}
                aria-current={safeIndex === idx}
                className={`relative w-[68px] ${ratioClass} bg-[#F8F8F8] dark:bg-neutral-900/60 border rounded-sm transition-all shrink-0 overflow-hidden ${
                  safeIndex === idx
                    ? "border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white opacity-100"
                    : "border-neutral-200 dark:border-neutral-800 opacity-65 hover:opacity-100"
                }`}
              >
                <Image
                  src={resolveSrc(src)}
                  alt={`${alt} ${idx + 1}`}
                  fill
                  sizes="72px"
                  className={fitClass}
                  onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
                />
              </button>
            ))}
          </div>
        )}

        {/* Main Gallery Viewport */}
        <div
          className={`relative ${ratioClass} w-full bg-[#F8F8F8] dark:bg-neutral-900/60 border border-neutral-100 dark:border-neutral-800 overflow-hidden rounded-sm`}
        >
          <div
            ref={trackRef}
            data-testid="pdp-gallery-track"
            role="region"
            aria-roledescription="carousel"
            aria-label={alt}
            dir={isAr ? "rtl" : "ltr"}
            className={`flex h-full w-full no-scrollbar scroll-smooth overscroll-x-contain ${
              config.mobileSwipe && images.length > 1
                ? "overflow-x-auto snap-x snap-mandatory touch-pan-y"
                : "overflow-x-hidden"
            }`}
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {images.map((src, index) => (
              <div
                key={`slide-${src}-${index}`}
                ref={(el) => {
                  slideRefs.current[index] = el;
                }}
                data-slide-index={index}
                data-testid={`pdp-gallery-slide-${index}`}
                className="relative h-full w-full min-w-full shrink-0 snap-center snap-always"
              >
                <Image
                  src={resolveSrc(src)}
                  alt={index === 0 ? alt : `${alt} (${index + 1})`}
                  fill
                  priority={index === 0}
                  draggable={false}
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className={fitClass}
                  onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
                />
              </div>
            ))}
          </div>

          {/* Overlay Actions Dock (Wishlist, Compare, Share) */}
          {overlayActions}

          {/* Zoom Trigger */}
          {config.showZoom && (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={isAr ? "تكبير الصورة" : "Zoom product image"}
              className="hidden sm:flex absolute bottom-3 end-3 z-20 w-10 h-10 items-center justify-center rounded-full bg-white/90 dark:bg-neutral-900/90 border border-neutral-200/80 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:text-black dark:hover:text-white shadow-sm transition-colors"
            >
              <ZoomIn size={16} />
            </button>
          )}

          {/* Optional Previous / Next Navigation Arrows */}
          {config.showNavControls && images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => scrollToSlide(safeIndex > 0 ? safeIndex - 1 : images.length - 1)}
                aria-label={isAr ? "الصورة السابقة" : "Previous image"}
                className="hidden sm:flex absolute top-1/2 -translate-y-1/2 start-3 z-20 w-10 h-10 items-center justify-center rounded-full bg-white/90 dark:bg-neutral-900/90 border border-neutral-200/80 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 shadow-sm hover:scale-105 transition-transform"
              >
                <ChevronLeft size={18} className="rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide((safeIndex + 1) % images.length)}
                aria-label={isAr ? "الصورة التالية" : "Next image"}
                className="hidden sm:flex absolute top-1/2 -translate-y-1/2 end-3 z-20 w-10 h-10 items-center justify-center rounded-full bg-white/90 dark:bg-neutral-900/90 border border-neutral-200/80 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 shadow-sm hover:scale-105 transition-transform"
              >
                <ChevronRight size={18} className="rtl:rotate-180" />
              </button>
            </>
          )}

          {/* Minimal Pagination Dots (hidden when single image or disabled) */}
          {config.showPaginationDots && images.length > 1 && (
            <div
              data-testid="pdp-gallery-dots"
              className="absolute bottom-3 inset-x-0 z-20 flex items-center justify-center gap-1.5 pointer-events-none"
            >
              {images.map((_, idx) => (
                <button
                  key={`dot-${idx}`}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={isAr ? `الانتقال للصورة ${idx + 1}` : `Go to image ${idx + 1}`}
                  aria-current={safeIndex === idx}
                  className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                    safeIndex === idx
                      ? "w-5 bg-neutral-900 dark:bg-white"
                      : "w-1.5 bg-neutral-400/70 hover:bg-neutral-700 dark:bg-neutral-600"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Thumbnail Strip */}
      {config.showThumbnails && images.length > 1 && (
        <div
          ref={thumbStripRef}
          data-testid="pdp-gallery-thumbnails"
          className={`${isSideThumbs ? "flex md:hidden" : "flex"} gap-2.5 overflow-x-auto no-scrollbar pb-1`}
        >
          {images.map((src, idx) => (
            <button
              key={`thumb-${src}-${idx}`}
              ref={(el) => {
                thumbRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-label={isAr ? `عرض الصورة ${idx + 1}` : `View image ${idx + 1}`}
              aria-current={safeIndex === idx}
              data-active={safeIndex === idx ? "true" : "false"}
              className={`relative w-16 h-16 sm:w-20 sm:h-20 bg-[#F8F8F8] dark:bg-neutral-900/60 border rounded-sm transition-all shrink-0 overflow-hidden ${
                safeIndex === idx
                  ? "border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white opacity-100"
                  : "border-neutral-200 dark:border-neutral-800 opacity-65 hover:opacity-100"
              }`}
            >
              <Image
                src={resolveSrc(src)}
                alt={`${alt} ${idx + 1}`}
                fill
                sizes="80px"
                className={fitClass}
                onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
              />
            </button>
          ))}
        </div>
      )}

      {/* Lightbox Zoom Dialog */}
      {zoomOpen && config.showZoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label={isAr ? "إغلاق التكبير" : "Close zoom"}
            className="absolute top-4 end-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X size={20} />
          </button>
          <div
            className="relative w-full max-w-2xl aspect-square bg-white dark:bg-neutral-950 rounded-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={resolveSrc(images[safeIndex] || images[0]!)}
              alt={alt}
              fill
              sizes="(max-width: 768px) 95vw, 680px"
              className="object-contain p-4"
            />
          </div>
        </div>
      )}
    </div>
  );
}
