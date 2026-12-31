import { getCatalogSlugRedirect } from "@muschio/api";
import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Link } from "../../../../navigation";
import { ProductCard } from "../../../../components/product-card";
import { Globe } from "lucide-react";
import { CatalogService } from "@muschio/api";
import { buildLocalizedMetadata } from "../../../../lib/page-metadata";
import { resolveBrandSlug } from "../../../../lib/seo-redirects";
import { customerCopy } from "../../../../lib/customer-copy";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../../lib/seo";
import { SITE_URL } from "../../../../lib/site-url";
import { getBrandStory } from "../../../../lib/brand-stories";

export const dynamic = "force-dynamic";

const getBrandBySlug = cache((slug: string) => CatalogService.getBrandBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: "en" | "ar"; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const cleanSlug = slug.trim();
  const brand = await getBrandBySlug(cleanSlug).catch(() => null);

  if (!brand) {
    return buildLocalizedMetadata({
      locale,
      path: `/brands/${cleanSlug}`,
      title: locale === "ar" ? "دار العطور غير متوفرة | موسكيو" : "Fragrance House Unavailable | Muschio",
      description: locale === "ar" ? "دار العطور المطلوبة غير متوفرة حالياً." : "The requested fragrance house is not currently available.",
      index: false,
    });
  }

  const story = getBrandStory(brand.slug);
  const description = locale === "ar"
    ? brand.descriptionAr || story?.ar || brand.descriptionEn
    : brand.descriptionEn || story?.en || brand.descriptionAr;

  return buildLocalizedMetadata({
    locale,
    path: `/brands/${brand.slug}`,
    title: (locale === "ar" ? brand.metaTitleAr || brand.metaTitleEn : brand.metaTitleEn || brand.metaTitleAr) || (locale === "ar" ? `${brand.name} للعطور | موسكيو` : `${brand.name} Perfumes | Muschio`),
    description: (locale === "ar" ? brand.metaDescriptionAr || brand.metaDescriptionEn : brand.metaDescriptionEn || brand.metaDescriptionAr) || description || (locale === "ar"
      ? `اكتشف عطور ${brand.name} المتوفرة لدى موسكيو.`
      : `Discover ${brand.name} fragrances, the house story, and the collection available at Muschio.`),
    image: brand.heroImageUrl || brand.logoUrl,
  });
}

export default async function BrandDetailPage(
  props: {
    params: Promise<{ locale: "en" | "ar"; slug: string }>;
  }
) {
  const params = await props.params;

  const {
    locale,
    slug
  } = params;

  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const cleanSlug = slug.trim();

  let brand: any = null;
  let dbUnavailable = false;
  try {
    brand = await getBrandBySlug(cleanSlug);
  } catch (err) {
    console.error("Direct CatalogService.getBrandBySlug error:", err);
    dbUnavailable = true;
  }

  if (dbUnavailable) {
    throw new Error("Brand directory is temporarily unavailable.");
  }

  if (!brand) {
    const canonicalBrandSlug = await getCatalogSlugRedirect("brand", cleanSlug) || resolveBrandSlug(cleanSlug);
    if (canonicalBrandSlug && canonicalBrandSlug !== cleanSlug) {
      permanentRedirect(`/${locale}/brands/${canonicalBrandSlug}`);
    }
    notFound();
  }

  const products = brand.products || [];
  const story = getBrandStory(brand.slug);
  const managedDescription = isAr ? brand.descriptionAr : brand.descriptionEn;
  const description = managedDescription || story?.[locale] || (isAr ? brand.descriptionEn : brand.descriptionAr);
  const country = brand.countryOfOrigin || story?.country[locale];

  if (slug !== brand.slug) permanentRedirect(`/${locale}/brands/${brand.slug}`);

  const breadcrumbJsonLd = generateBreadcrumbJsonLd([
    { name: isAr ? "الرئيسية" : "Home", url: `/${locale}` },
    { name: isAr ? "دور العطور" : "Houses", url: `/${locale}/brands` },
    { name: brand.name, url: `/${locale}/brands/${brand.slug}` },
  ]);

  const brandItemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: isAr ? `${brand.name} للعطور` : `${brand.name} Perfumes`,
    url: `${SITE_URL}/${locale}/brands/${encodeURIComponent(brand.slug)}`,
    ...(products.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: products.length,
            itemListElement: products.slice(0, 24).map((p: any, idx: number) => ({
              "@type": "ListItem",
              position: idx + 1,
              url: `${SITE_URL}/${locale}/product/${encodeURIComponent(p.slug)}`,
            })),
          },
        }
      : {}),
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 md:py-10 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd([breadcrumbJsonLd, brandItemListJsonLd]) }}
      />
      {/* 1. Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-xs text-luxury-muted">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="hover:text-luxury-text transition-colors">
              {c("Home", "الرئيسية")}
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link href="/brands" className="hover:text-luxury-text transition-colors">
              {c("The Houses", "دور العطور")}
            </Link>
          </li>
          <li>/</li>
          <li className="text-luxury-text font-medium">{brand.name}</li>
        </ol>
      </nav>

      {/* 2. Compact Maison Editorial Header */}
      <div className="border border-luxury-border bg-luxury-surface p-6 sm:p-10 space-y-5">
        {country && (
          <p className="flex items-center gap-2 text-sm text-luxury-muted">
            <Globe size={15} aria-hidden="true" className="text-accent" />
            {country}
          </p>
        )}

        <div className="max-w-3xl space-y-3">
          <h1 className="font-serif text-3xl sm:text-5xl text-luxury-text font-normal">
            {brand.name}
          </h1>
          {description && <p className="text-sm sm:text-base text-luxury-muted leading-relaxed">{description}</p>}
          {!managedDescription && story?.source && (
            <a className="inline-block py-2 text-sm underline underline-offset-4" href={story.source}>
              {c("Read the source", "اقرأ المصدر")}
            </a>
          )}
        </div>
      </div>

      {/* 3. Products by This House Section */}
      <section className="space-y-6 pt-4">
        <div className="flex items-end justify-between pb-4 border-b border-luxury-border">
          <div>
            <span className="eyebrow mb-1">
              {c("AVAILABLE FRAGRANCES", "العطور المتوفرة")}
            </span>
            <h2 className="font-serif text-2xl text-luxury-text font-normal">
              {c(`Creations by ${brand.name}`, `إصدارات دار ${brand.name}`)}
            </h2>
          </div>
          <span className="text-xs text-luxury-muted">
            {products.length} {c("Available", "متوفر")}
          </span>
        </div>

        {/* Level Shoes 2-col mobile / 3-col tablet / 4-col desktop product grid */}
        {products.length === 0 ? (
          <div className="py-16 text-center border border-luxury-border bg-luxury-surface">
            <p className="text-sm text-luxury-muted font-sans">
              {c(
                "No published fragrances from this brand are currently available.",
                "لا توجد عطور منشورة لهذه الدار حالياً.",
              )}
            </p>
          </div>
        ) : (
          <div className="product-grid">
            {products.map((perfume: any) => (
              <ProductCard
                key={perfume.slug}
                slug={perfume.slug}
                nameEn={perfume.nameEn}
                nameAr={perfume.nameAr}
                brand={brand.name}
                brandType={brand.type}
                concentration={perfume.concentration}
                price={
                  perfume.variants?.find((v: any) => !v.isSampleVial)?.price ||
                  perfume.variants?.[0]?.price ||
                  perfume.price ||
                  0
                }
                compareAtPrice={
                  perfume.variants?.find((v: any) => !v.isSampleVial)?.compareAtPrice ||
                  perfume.variants?.[0]?.compareAtPrice ||
                  perfume.compareAtPrice
                }
                variants={perfume.variants}
                image={perfume.images?.[0] || "/placeholder-flacon.png"}
                secondaryImage={perfume.images?.[1]}
                images={perfume.images}
                badge={brand.type === "NICHE" ? "Haute Niche" : undefined}
                locale={locale}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
