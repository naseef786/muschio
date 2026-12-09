"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "../navigation";
import { customerCopy } from "../lib/customer-copy";
import { BrandHouseCard } from "./BrandHouseCard";

interface BrandHouseCarouselProps {
  houses: { slug: string; name: string; logoUrl: string | null }[];
  locale: "en" | "ar";
  title: string;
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
  title,
  intervalMs = 5000,
  showViewAll = true,
  cardSize = "BALANCED",
  cardStyle = "GLASS",
}: BrandHouseCarouselProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  if (!houses.length) return null;

  const widthClass = cardWidthClasses[cardSize];
  const canLoop = !reduceMotion && houses.length > 1;
  const repeatCount = houses.length < 8 ? Math.ceil(8 / houses.length) : 1;
  const secondsPerCard = Math.min(7, Math.max(2.8, (intervalMs / 5000) * 4.8));
  const durationSec = Math.round(houses.length * repeatCount * secondsPerCard);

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

  return (
    <section
      aria-labelledby="fragrance-houses-heading"
      className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2
          id="fragrance-houses-heading"
          className="font-serif text-2xl leading-tight tracking-[-0.015em] text-luxury-text sm:text-3xl"
        >
          {title}
        </h2>
        {showViewAll && (
          <Link
            href="/brands"
            className="editorial-text-link inline-flex min-h-11 items-center gap-2"
          >
            {c("View all brands", "عرض جميع العلامات التجارية")}
            <ArrowRight size={15} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
          </Link>
        )}
      </div>

      {canLoop ? (
        <div className="houses-marquee-viewport overflow-hidden py-1.5">
          <div
            className="houses-marquee-track"
            style={{ "--houses-marquee-duration": `${durationSec}s` } as React.CSSProperties}
          >
            <div className="flex shrink-0 items-stretch gap-3 pe-3">
              <ul
                id="fragrance-houses-track"
                className="flex shrink-0 items-stretch gap-3"
              >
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
