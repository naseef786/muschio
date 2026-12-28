"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "../navigation";
import { customerCopy } from "../lib/customer-copy";
import { BrandHouseCard } from "./BrandHouseCard";

interface BrandHouseCarouselProps {
  houses: { slug: string; name: string; logoUrl: string | null }[];
  locale: "en" | "ar";
  eyebrow?: string;
  title: string;
  subtitle?: string;
  ctaText?: string;
  ctaUrl?: string;
  autoplay?: boolean;
  intervalMs?: number;
  showViewAll?: boolean;
  cardSize?: "COMPACT" | "BALANCED" | "SPACIOUS";
  cardStyle?: "GLASS" | "OUTLINE" | "MINIMAL";
}

const cardWidthClasses: Record<"COMPACT" | "BALANCED" | "SPACIOUS", string> = {
  COMPACT: "w-[172px] sm:w-[196px]",
  BALANCED: "w-[208px] sm:w-[240px]",
  SPACIOUS: "w-[252px] sm:w-[288px]",
};

export function BrandHouseCarousel({
  houses,
  locale,
  eyebrow,
  title,
  subtitle,
  ctaText,
  ctaUrl = "/brands",
  intervalMs = 5000,
  showViewAll = true,
  cardSize = "BALANCED",
  cardStyle = "GLASS",
}: BrandHouseCarouselProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isMouseDragging, setIsMouseDragging] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const halfRef = useRef<HTMLDivElement>(null);
  const isTouchingRef = useRef(false);
  const resumeAtRef = useRef(0);
  const virtualPosRef = useRef(0);
  const dragRef = useRef<{
    startX: number;
    startScrollLeft: number;
    didDrag: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);

  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  const canLoop = !reduceMotion && houses.length > 1;
  const speedPxPerSec = Math.min(70, Math.max(24, (5000 / Math.max(2000, intervalMs)) * 42));

  useEffect(() => {
    if (!canLoop) return;
    const rail = scrollRef.current;
    const half = halfRef.current;
    if (!rail || !half) return;

    let frameId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const halfWidth = half.offsetWidth;
      const isPaused =
        document.hidden ||
        isTouchingRef.current ||
        dragRef.current !== null ||
        Date.now() < resumeAtRef.current;

      if (halfWidth > 0) {
        if (isPaused) {
          virtualPosRef.current = Math.abs(rail.scrollLeft);
        } else {
          let nextPos = virtualPosRef.current + speedPxPerSec * dt;
          if (nextPos >= halfWidth) {
            nextPos -= halfWidth;
          }
          virtualPosRef.current = nextPos;
          rail.scrollLeft = isAr ? -nextPos : nextPos;
        }
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [canLoop, isAr, speedPxPerSec, houses.length]);

  if (!houses.length) return null;

  const widthClass = cardWidthClasses[cardSize];
  const repeatCount = houses.length < 8 ? Math.ceil(8 / houses.length) : 1;

  const renderCard = (
    house: { slug: string; name: string; logoUrl: string | null },
    key: string,
    tabIndex?: number,
  ) => (
    <BrandHouseCard
      key={key}
      {...house}
      cardSize={cardSize}
      cardStyle={cardStyle}
      tabIndex={tabIndex}
      ariaLabel={c(`Explore ${house.name}`, `اكتشف ${house.name}`)}
    />
  );

  const handleManualScrollWrap = () => {
    if (!canLoop) return;
    const rail = scrollRef.current;
    const half = halfRef.current;
    if (!rail || !half) return;
    const halfWidth = half.offsetWidth;
    if (halfWidth <= 0) return;

    const pos = Math.abs(rail.scrollLeft);
    if (isTouchingRef.current || dragRef.current !== null || Date.now() < resumeAtRef.current) {
      if (pos >= halfWidth) {
        const wrapped = pos - halfWidth;
        virtualPosRef.current = wrapped;
        rail.scrollLeft = isAr ? -wrapped : wrapped;
      } else {
        virtualPosRef.current = pos;
      }
    }
  };

  return (
    <section
      aria-labelledby="fragrance-houses-heading"
      className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10"
    >
      <div className="mb-4 flex flex-row items-end justify-between gap-3 pb-4 border-b border-luxury-border">
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <span className="eyebrow text-accent mb-1">{eyebrow}</span>
          )}
          {title && (
            <h2
              id="fragrance-houses-heading"
              className="font-serif text-lg sm:text-2xl font-normal text-luxury-text tracking-tight leading-snug line-clamp-2"
            >
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="mt-1 text-xs sm:text-sm text-luxury-muted leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {showViewAll && ctaUrl && (
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href={ctaUrl}
              aria-label={ctaText || c("View all brands", "عرض جميع العلامات التجارية")}
              className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-medium text-luxury-text hover:text-accent transition-colors whitespace-nowrap py-1"
            >
              <span>{ctaText || c("View All", "عرض الكل")}</span>
              <ArrowRight size={13} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
            </Link>
          </div>
        )}
      </div>

      {canLoop ? (
        <div
          ref={scrollRef}
          onScroll={handleManualScrollWrap}
          onTouchStart={() => {
            isTouchingRef.current = true;
          }}
          onTouchEnd={() => {
            isTouchingRef.current = false;
            resumeAtRef.current = Date.now() + 900;
          }}
          onTouchCancel={() => {
            isTouchingRef.current = false;
            resumeAtRef.current = Date.now() + 900;
          }}
          onWheel={() => {
            resumeAtRef.current = Date.now() + 900;
          }}
          onMouseDown={(event) => {
            if (event.button !== 0 || !scrollRef.current) return;
            dragRef.current = {
              startX: event.pageX,
              startScrollLeft: scrollRef.current.scrollLeft,
              didDrag: false,
            };
            setIsMouseDragging(true);
          }}
          onMouseMove={(event) => {
            const drag = dragRef.current;
            const rail = scrollRef.current;
            if (!drag || !rail) return;
            const walk = event.pageX - drag.startX;
            if (Math.abs(walk) > 6) {
              drag.didDrag = true;
              event.preventDefault();
              rail.scrollLeft = drag.startScrollLeft - walk;
            }
          }}
          onMouseUp={() => {
            if (dragRef.current?.didDrag) {
              suppressClickUntilRef.current = Date.now() + 220;
              resumeAtRef.current = Date.now() + 900;
            }
            dragRef.current = null;
            setIsMouseDragging(false);
          }}
          onMouseLeave={() => {
            if (dragRef.current) {
              resumeAtRef.current = Date.now() + 500;
            }
            dragRef.current = null;
            setIsMouseDragging(false);
          }}
          onClickCapture={(event) => {
            if (Date.now() < suppressClickUntilRef.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onDragStart={(event) => event.preventDefault()}
          style={{ WebkitOverflowScrolling: "touch" }}
          className={`no-scrollbar houses-marquee-viewport flex w-full overflow-x-auto py-1.5 ${
            isMouseDragging ? "cursor-grabbing select-none" : "cursor-grab"
          }`}
        >
          <div ref={halfRef} className="flex shrink-0 items-stretch gap-3 pe-3">
            <ul id="fragrance-houses-track" className="flex shrink-0 items-stretch gap-3">
              {houses.map((house) => (
                <li key={house.slug} className={`min-w-0 shrink-0 ${widthClass}`}>
                  {renderCard(house, house.slug)}
                </li>
              ))}
            </ul>
            {repeatCount > 1 && (
              <div aria-hidden="true" className="flex shrink-0 items-stretch gap-3">
                {Array.from({ length: repeatCount - 1 }).map((_, copyIndex) =>
                  houses.map((house) => (
                    <div
                      key={`fill-${copyIndex}-${house.slug}`}
                      className={`min-w-0 shrink-0 ${widthClass}`}
                    >
                      {renderCard(house, `fill-${copyIndex}-${house.slug}`, -1)}
                    </div>
                  )),
                )}
              </div>
            )}
          </div>

          <div aria-hidden="true" className="flex shrink-0 items-stretch gap-3 pe-3">
            {Array.from({ length: repeatCount }).map((_, copyIndex) =>
              houses.map((house) => (
                <div
                  key={`dup-${copyIndex}-${house.slug}`}
                  className={`min-w-0 shrink-0 ${widthClass}`}
                >
                  {renderCard(house, `dup-${copyIndex}-${house.slug}`, -1)}
                </div>
              )),
            )}
          </div>
        </div>
      ) : (
        <ul
          id="fragrance-houses-track"
          className="no-scrollbar flex gap-3 overflow-x-auto px-0.5 py-1.5"
        >
          {houses.map((house) => (
            <li key={house.slug} className={`min-w-0 shrink-0 ${widthClass}`}>
              {renderCard(house, house.slug)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
