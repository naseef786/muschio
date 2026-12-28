import type { Metadata } from "next";
import { SITE_URL } from "./site-url";

export type StorefrontLocale = "en" | "ar";

export const privateRouteMetadata: Metadata = {
  alternates: { canonical: null, languages: {} },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export function buildShopMetadata(locale: StorefrontLocale, query: Record<string, string | string[] | undefined>) {
  const pageValue = Number(query.page);
  const page = Number.isInteger(pageValue) && pageValue > 1 ? pageValue : 1;
  const filtered = ["search", "brandType", "family", "brand", "profile", "scentProfile", "tag", "tagSlug", "collection", "deal", "sort", "availability", "minPrice", "maxPrice"]
    .some((key) => Boolean(query[key]));
  const path = !filtered && page > 1 ? `/shop?page=${page}` : "/shop";
  const title = locale === "ar" ? "تسوق العطور | موسكيو" : "Shop Niche & Luxury Perfumes | Muschio";
  return buildLocalizedMetadata({
    locale, path, index: !filtered,
    title: page > 1 ? `${title} — ${locale === "ar" ? "صفحة" : "Page"} ${page}` : title,
    description: locale === "ar" ? "تسوق مجموعة موسكيو من العطور النيش والعطور الفاخرة." : "Shop Muschio's collection of niche perfumes, rare extraits, and luxury fragrances.",
  });
}

type SocialImage = {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
};

type LocalizedMetadataOptions = {
  locale: StorefrontLocale;
  path: string;
  title: string;
  description: string;
  image?: string | SocialImage | null;
  index?: boolean;
};

function normalizePath(path: string) {
  if (!path || path === "/") return "";
  return path.startsWith("/") ? path : `/${path}`;
}

function absoluteUrl(value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  return `${SITE_URL}${value.startsWith("/") ? value : `/${value}`}`;
}

export function languageAlternates(path: string) {
  const routePath = normalizePath(path);
  return {
    en: `${SITE_URL}/en${routePath}`,
    ar: `${SITE_URL}/ar${routePath}`,
    "en-AE": `${SITE_URL}/en${routePath}`,
    "ar-AE": `${SITE_URL}/ar${routePath}`,
    "x-default": `${SITE_URL}/en${routePath}`,
  };
}

export function buildLocalizedMetadata({
  locale,
  path,
  title,
  description,
  image,
  index = true,
}: LocalizedMetadataOptions): Metadata {
  const routePath = normalizePath(path);
  const canonical = `${SITE_URL}/${locale}${routePath}`;
  const imageDetails: SocialImage | null | undefined = typeof image === "string" ? { url: image } : image;
  const customImage = imageDetails?.url && !imageDetails.url.includes("placeholder") ? imageDetails : undefined;
  const socialImage = customImage
    ? { ...customImage, url: absoluteUrl(customImage.url) }
    : {
        url: absoluteUrl("/icon.png"),
        width: 512,
        height: 512,
        alt: locale === "ar" ? "موسكيو للعطور الفاخرة" : "Muschio Haute Parfumerie",
      };

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
      languages: index ? languageAlternates(routePath) : {},
    },
    robots: {
      index,
      follow: index,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: locale === "ar" ? "موسكيو للعطور الفاخرة" : "Muschio Haute Parfumerie",
      locale: locale === "ar" ? "ar_AE" : "en_AE",
      alternateLocale: locale === "ar" ? ["en_AE"] : ["ar_AE"],
      type: "website",
      images: [socialImage],
    },
    twitter: {
      card: customImage ? "summary_large_image" : "summary",
      title,
      description,
      images: [socialImage.alt ? { url: socialImage.url, alt: socialImage.alt } : socialImage.url],
    },
  };
}
