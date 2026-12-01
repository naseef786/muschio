"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "../navigation";
import { BrandLogoOrName } from "./BrandLogoOrName";

interface BrandHouseCardProps {
  slug: string;
  name: string;
  logoUrl?: string | null;
  ariaLabel?: string;
}

export function BrandHouseCard({
  slug,
  name,
  logoUrl,
  ariaLabel,
}: BrandHouseCardProps) {
  return (
    <Link
      href={`/brands/${slug}`}
      aria-label={ariaLabel || name}
      className="group flex min-h-[76px] sm:min-h-[84px] w-full min-w-0 items-center justify-between gap-3 rounded-sm border border-[#E7E0D3] bg-[#FAF7F0] px-4 py-3.5 sm:px-5 sm:py-4 text-start transition-colors duration-200 hover:border-[#C9BEA8] hover:bg-[#F3EDE0] dark:border-luxury-border dark:bg-luxury-surface2 dark:hover:border-accent dark:hover:bg-luxury-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
    >
      <div className="flex h-8 sm:h-9 min-w-0 flex-1 items-center">
        <BrandLogoOrName
          name={name}
          logoUrl={logoUrl}
          imgClassName="max-h-7 sm:max-h-8 max-w-[128px] w-auto object-contain"
          nameClassName="text-[15px] sm:text-[16px] font-medium leading-snug tracking-[0.02em] text-[#171717] dark:text-luxury-text line-clamp-2 break-words"
        />
      </div>
      <ArrowRight
        size={14}
        aria-hidden="true"
        className="shrink-0 text-[#737373] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#171717] dark:text-luxury-muted dark:group-hover:text-luxury-text rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none"
      />
    </Link>
  );
}
