"use client";

import React, { useState } from "react";
import { isValidBrandLogoUrl } from "../lib/brand-logos";

interface BrandLogoOrNameProps {
  name: string;
  logoUrl?: string | null;
  imgClassName?: string;
  nameClassName?: string;
  decorative?: boolean;
}

export function BrandLogoOrName({
  name,
  logoUrl,
  decorative = false,
  imgClassName = "max-h-7 sm:max-h-8 max-w-[128px] w-auto object-contain",
  nameClassName = "text-[15px] sm:text-[16px] font-medium leading-snug tracking-[0.02em] text-luxury-text line-clamp-2 break-words",
}: BrandLogoOrNameProps) {
  const [failed, setFailed] = useState(false);

  if (isValidBrandLogoUrl(logoUrl) && !failed) {
    return (
      <img
        src={logoUrl}
        alt={decorative ? "" : name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    );
  }

  return <span aria-hidden={decorative || undefined} className={nameClassName}>{name}</span>;
}
