/**
 * Structured-data helpers.
 *
 * Keep this module evidence-based: optional facts are emitted only when the
 * caller supplies a value obtained from the catalog or another verified
 * backend source. Customer-facing policy and business claims do not belong
 * here as defaults.
 */

import { SITE_URL } from "./site-url";

export interface ProductJsonLdParams {
  name: string;
  description: string;
  slug: string;
  brand: string;
  images: string[];
  sku: string;
  price: number;
  lowPrice?: number;
  highPrice?: number;
  offerCount?: number;
  currency?: string;
  ratingValue?: number;
  reviewCount?: number;
  concentration?: string;
  countryOfOrigin?: string;
  inStock?: boolean;
}

function cleanStructuredText(value: string | null | undefined, maxLength = 500): string {
  const plain = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > maxLength ? `${plain.slice(0, maxLength - 1).trim()}…` : plain;
}

export function generateProductJsonLd(
  params: ProductJsonLdParams,
  locale = "en",
) {
  const currency = params.currency || "AED";
  const url = `${SITE_URL}/${locale}/product/${encodeURIComponent(params.slug)}`;
  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    url,
    name: params.name,
    description: cleanStructuredText(params.description, 500),
    image: params.images.filter(Boolean).map((image) => new URL(image, SITE_URL).href),
    sku: params.sku,
    itemCondition: "https://schema.org/NewCondition",
    brand: {
      "@type": "Brand",
      name: params.brand,
    },
  };

  if (params.concentration) {
    product.additionalProperty = {
      "@type": "PropertyValue",
      name: "Concentration",
      value: params.concentration,
    };
  }

  if (params.countryOfOrigin) {
    product.countryOfOrigin = {
      "@type": "Country",
      name: params.countryOfOrigin,
    };
  }

  const hasRange =
    typeof params.lowPrice === "number" &&
    typeof params.highPrice === "number" &&
    Number.isFinite(params.lowPrice) &&
    Number.isFinite(params.highPrice) &&
    params.lowPrice > 0 &&
    params.highPrice > params.lowPrice &&
    typeof params.offerCount === "number" &&
    params.offerCount > 1;

  if (hasRange) {
    product.offers = {
      "@type": "AggregateOffer",
      url,
      priceCurrency: currency,
      lowPrice: params.lowPrice!.toFixed(2),
      highPrice: params.highPrice!.toFixed(2),
      offerCount: params.offerCount,
      ...(typeof params.inStock === "boolean"
        ? {
            availability: params.inStock
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          }
        : {}),
      seller: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Muschio",
      },
    };
  } else if (Number.isFinite(params.price) && params.price > 0) {
    const offer: Record<string, unknown> = {
      "@type": "Offer",
      url,
      priceCurrency: currency,
      price: params.price.toFixed(2),
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Muschio",
      },
    };

    if (typeof params.inStock === "boolean") {
      offer.availability = params.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock";
    }

    product.offers = offer;
  }

  if (
    typeof params.ratingValue === "number" &&
    Number.isFinite(params.ratingValue) &&
    params.ratingValue > 0 &&
    params.ratingValue <= 5 &&
    typeof params.reviewCount === "number" &&
    Number.isInteger(params.reviewCount) &&
    params.reviewCount > 0
  ) {
    product.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: params.ratingValue,
      reviewCount: params.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return product;
}

export function generateBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.url.startsWith("/") ? item.url : `/${item.url}`}`,
    })),
  };
}

export interface VerifiedFaq {
  question: string;
  answer: string;
}

export function generateFaqJsonLd(faqs: VerifiedFaq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function generateOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: "Muschio Haute Parfumerie",
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icon.png`,
      width: 512,
      height: 512,
    },
    description:
      "Luxury & niche fragrance store serving Dubai and all seven Emirates of the United Arab Emirates.",
    sameAs: [
      "https://www.instagram.com/muschio_ae",
      "https://www.tiktok.com/@muschio.ae",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      telephone: "+971543731674",
      contactType: "customer service",
      areaServed: ["AE"],
      availableLanguage: ["English", "Arabic"],
    },
  };
}

export function generateWebSiteJsonLd(locale = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/${locale}#website`,
    url: `${SITE_URL}/${locale}`,
    inLanguage: locale === "ar" ? "ar-AE" : "en-AE",
    name: locale === "ar" ? "موسكيو للعطور الفاخرة" : "Muschio Haute Parfumerie",
    alternateName: [
      "Muschio",
      "موسكيو",
      "Muschio Perfumes Dubai",
      "Muschio UAE",
    ],
    publisher: {
      "@id": `${SITE_URL}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/${locale}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export interface ArticleJsonLdParams {
  title: string;
  description: string;
  slug: string;
  imageUrl?: string | null;
  datePublished?: string | Date;
  dateModified?: string | Date;
  authorName?: string;
  locale?: string;
}

export function generateArticleJsonLd(params: ArticleJsonLdParams) {
  const locale = params.locale || "en";
  const url = `${SITE_URL}/${locale}/journal/${encodeURIComponent(params.slug)}`;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    inLanguage: locale === "ar" ? "ar-AE" : "en-AE",
    headline: params.title,
    description: cleanStructuredText(params.description, 320),
    url,
    ...(params.imageUrl ? { image: [new URL(params.imageUrl, SITE_URL).href] } : {}),
    ...(params.datePublished ? { datePublished: new Date(params.datePublished).toISOString() } : {}),
    ...(params.dateModified ? { dateModified: new Date(params.dateModified).toISOString() } : {}),
    author: {
      "@type": "Person",
      name: params.authorName || (locale === "ar" ? "محرر موسكيو للعطور" : "Muschio Olfactory Editor"),
    },
    publisher: {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Muschio",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icon.png`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
  };
}

/**
 * Serializes JSON-LD safely for embedding inside <script type="application/ld+json">,
 * escaping characters that could prematurely close the script tag.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

