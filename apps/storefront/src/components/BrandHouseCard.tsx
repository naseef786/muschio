"use client";

import React from "react";
import { Link } from "../navigation";
import { BrandLogoOrName } from "./BrandLogoOrName";

interface BrandHouseCardProps {
  slug: string;
  name: string;
  logoUrl?: string | null;
  ariaLabel?: string;
  cardStyle?: "GLASS" | "OUTLINE" | "MINIMAL";
  cardSize?: "COMPACT" | "BALANCED" | "SPACIOUS";
  tabIndex?: number;
}

const sizeClasses: Record<"COMPACT" | "BALANCED" | "SPACIOUS", string> = {
  COMPACT: "min-h-[74px] sm:min-h-[82px] px-4 py-3",
  BALANCED: "min-h-[84px] sm:min-h-[92px] px-5 py-4",
  SPACIOUS: "min-h-[96px] sm:min-h-[104px] px-6 py-5",
};

const styleClasses: Record<"GLASS" | "OUTLINE" | "MINIMAL", string> = {
  OUTLINE:
    "border-luxury-borderBold bg-transparent hover:border-luxury-text/40 hover:bg-luxury-surface/60",
  MINIMAL:
    "border-transparent bg-luxury-surface2/70 hover:border-luxury-borderBold/70 hover:bg-luxury-surface",
  GLASS:
    "border-luxury-borderBold/75 bg-luxury-surface/90 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] backdrop-blur-sm hover:border-accent/45 hover:bg-luxury-surface hover:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.09)] dark:shadow-[0_4px_16px_-6px_rgba(0,0,0,0.35)]",
};

export function BrandHouseCard({
  slug,
  name,
  logoUrl,
  ariaLabel,
  cardStyle = "GLASS",
  cardSize = "BALANCED",
  tabIndex,
}: BrandHouseCardProps) {
  return (
    <Link
      href={`/brands/${slug}`}
      aria-label={ariaLabel || name}
      tabIndex={tabIndex}
      draggable={false}
      className={`group flex h-full w-full min-w-0 items-center justify-center rounded-xl border text-center transition-all duration-300 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${sizeClasses[cardSize]} ${styleClasses[cardStyle]}`}
    >
      <BrandLogoOrName
        name={name}
        logoUrl={logoUrl}
        imgClassName="max-h-9 max-w-[144px] w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
        nameClassName="line-clamp-2 break-words text-center text-[15px] font-medium leading-snug tracking-[0.015em] text-luxury-text transition-colors duration-200 group-hover:text-accent sm:text-base"
      />
    </Link>
  );
}
