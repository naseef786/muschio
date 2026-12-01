"use client";

import React, { useState } from "react";

export function isValidBrandLogoUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  // Ignore seeded Unsplash stock photos mistakenly stored in logoUrl
  if (trimmed.includes("images.unsplash.com")) return false;
  if (trimmed.includes("product-placeholder.svg")) return false;
  return true;
}

interface BrandLogoOrNameProps {
  name: string;
  logoUrl?: string | null;
  imgClassName?: string;
  nameClassName?: string;
}

export function BrandLogoOrName({
  name,
  logoUrl,
  imgClassName = "max-h-7 sm:max-h-8 max-w-[128px] w-auto object-contain",
  nameClassName = "text-[15px] sm:text-[16px] font-medium leading-snug tracking-[0.02em] text-luxury-text line-clamp-2 break-words",
}: BrandLogoOrNameProps) {
  const [failed, setFailed] = useState(false);

  if (isValidBrandLogoUrl(logoUrl) && !failed) {
    return (
      <img
        src={logoUrl}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    );
  }

  return <span className={nameClassName}>{name}</span>;
}
