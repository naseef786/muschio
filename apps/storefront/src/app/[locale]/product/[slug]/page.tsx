import { selectInitialProductVariant } from "../../../../lib/product-variant-selection";
import { getCatalogSlugRedirect } from "@muschio/api";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CatalogService, storefrontProduct } from "@muschio/api";
import { ProductExperience } from "../../../../components/product-experience";
import { buildLocalizedMetadata } from "../../../../lib/page-metadata";
import { resolveProductSlug } from "../../../../lib/seo-redirects";
import { generateProductJsonLd, generateBreadcrumbJsonLd, safeJsonLd } from "../../../../lib/seo";

export const dynamic = "force-dynamic";

const getProductBySlug = cache((slug: string) => CatalogService.getProductBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: "en" | "ar"; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const cleanSlug = slug.trim();
  const result = await getProductBySlug(cleanSlug).catch(() => null);

  if (!result?.product) {
    return buildLocalizedMetadata({
      locale,
      path: `/product/${cleanSlug}`,
      title: locale === "ar" ? "العطر غير متوفر | موسكيو" : "Fragrance Unavailable | Muschio",
      description: locale === "ar" ? "هذا العطر غير متوفر حالياً في مجموعة موسكيو." : "This fragrance is not currently available in the Muschio collection.",
      index: false,
    });
  }

  const product = storefrontProduct(result.product);
  const name = locale === "ar" ? product.nameAr || product.nameEn : product.nameEn || product.nameAr;
  const description = locale === "ar"
    ? product.descriptionAr || product.descriptionEn
    : product.descriptionEn || product.descriptionAr;

  const rawProduct = result.product as any;
  const customMetaTitle = locale === "ar"
    ? rawProduct.metaTitleAr
    : rawProduct.metaTitleEn || rawProduct.metaTitleAr;
  const customMetaDescription = locale === "ar"
    ? rawProduct.metaDescriptionAr
    : rawProduct.metaDescriptionEn || rawProduct.metaDescriptionAr;

  const title = customMetaTitle || (locale === "ar"
    ? `${name} من ${product.brand.name} | موسكيو`
    : `${name} by ${product.brand.name} | Muschio`);
  const metaDescription = customMetaDescription || description || (locale === "ar"
    ? `${name} من ${product.brand.name}. اكتشف الأحجام المتوفرة وتفاصيل العطر لدى موسكيو.`
    : `${name} by ${product.brand.name}. Explore available sizes and fragrance details at Muschio.`);

  const metadata = buildLocalizedMetadata({
    locale,
    path: `/product/${product.slug}`,
    title,
    description: metaDescription,
    image: product.images[0],
  });
  return { ...metadata, title: { absolute: title } };
}

export default async function ProductPage(
  props: {
    params: Promise<{ locale: "en" | "ar"; slug: string }>;
  }
) {
  const params = await props.params;

  const {
    locale,
    slug
  } = params;

  // Directly query the catalog in-process for instant, 100% live database data
  let result = await getProductBySlug(slug);

  if (!result || !result.product) {
    // Attempt alias resolution for legacy Google links
    const canonicalSlug = await getCatalogSlugRedirect("product", slug) || resolveProductSlug(slug);
    if (canonicalSlug && canonicalSlug !== slug) {
      permanentRedirect(`/${locale}/product/${canonicalSlug}`);
    }
    notFound();
  }

  if (slug !== result.product.slug) permanentRedirect(`/${locale}/product/${result.product.slug}`);
  const live = storefrontProduct(result.product);

  const brandName = live.brand.name;
  const brandSlug = live.brand.slug || brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const images = live.images.length > 0 ? live.images : ["/product-placeholder.svg"];

  const product = {
    id: live.id,
    slug: live.slug,
    nameEn: live.nameEn,
    nameAr: live.nameAr,
    descriptionEn: live.descriptionEn,
    descriptionAr: live.descriptionAr,
    concentration: (live.concentration || "").replaceAll("_", " "),
    brand: { name: brandName, slug: brandSlug, type: live.brand.type },
    origin: (live as any).countryOfOrigin || (live.brand as any)?.countryOfOrigin || undefined,
    perfumer: (live as any).perfumer || undefined,
    perfumerBio: (live as any).perfumerBio || undefined,
    scentFamily: live.scentFamily?.nameEn || undefined,
    longevity: (live as any).longevity || undefined,
    sillage: (live as any).sillage || undefined,
    images,
    variants: [...live.variants]
      .sort((a, b) => {
        const volA = a.volumeMl ?? (typeof a.volume === "number" ? a.volume : parseInt(String(a.volume || "").replace(/[^0-9]/g, "")) || 0);
        const volB = b.volumeMl ?? (typeof b.volume === "number" ? b.volume : parseInt(String(b.volume || "").replace(/[^0-9]/g, "")) || 0);
        return volA - volB;
      })
      .map((v) => {
        const volNum = v.volumeMl ?? (typeof v.volume === "number" ? v.volume : parseInt(String(v.volume || "").replace(/[^0-9]/g, "")) || 100);
        const volStr = typeof v.volume === "string" && v.volume ? v.volume : `${volNum}ml`;
        const regPrice = Number(v.basePrice ?? v.regularPrice ?? v.originalPrice ?? (v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : v.price));
        const rawDisc = v.discountPrice !== null && v.discountPrice !== undefined
          ? Number(v.discountPrice)
          : (v.salePrice ? Number(v.salePrice) : (v.compareAtPrice && v.compareAtPrice > v.price ? v.price : null));
        const hasDisc = rawDisc !== null && rawDisc > 0 && rawDisc < regPrice;
        const sellingPrice = hasDisc ? rawDisc! : regPrice;
        const compareAt = hasDisc ? regPrice : null;
        const stock = v.stock ?? v.stockQuantity ?? v.availableQuantity ?? 0;

        return {
          id: v.id,
          sku: v.sku,
          volume: volStr,
          volumeMl: volNum,
          sizeLabelEn: v.sizeLabelEn || `${volStr} Flacon`,
          sizeLabelAr: v.sizeLabelAr || `${volNum} مل`,
          basePrice: regPrice,
          regularPrice: regPrice,
          originalPrice: regPrice,
          price: sellingPrice,
          compareAtPrice: compareAt,
          discountPrice: hasDisc ? rawDisc : null,
          salePrice: hasDisc ? rawDisc : null,
          isSampleVial: Boolean(v.isSampleVial),
          stock: stock,
          stockQuantity: stock,
          availableQuantity: stock,
          warehouse: v.warehouse || "DXB-MAIN",
          isDefault: Boolean(v.isDefault),
        };
      }),
    notes: (live.notes || []).map((n: any) => ({
      id: n.slug,
      name: locale === "ar" ? n.nameAr : n.nameEn,
      slug: n.slug,
      position: n.position,
    })),
    tags: live.tags || [],
    scentProfiles: (live as any).scentProfiles || [],
  };

  const rawRelated = (result.relatedProducts || []).map((rp: any) => storefrontProduct(rp));

  const houseProducts = rawRelated
    .filter((p: any) => p.slug !== slug && p.brand.name === brandName)
    .map((p: any) => {
      const v = p.variants.find((variant: any) => !variant.isSampleVial) || p.variants[0];
      return {
        slug: p.slug,
        nameEn: p.nameEn,
        nameAr: p.nameAr,
        brand: p.brand.name,
        concentration: (p.concentration || "").replaceAll("_", " "),
        price: v?.price || 0,
        compareAtPrice: v?.compareAtPrice,
        variants: p.variants,
        images: p.images.length > 0 ? p.images : ["/product-placeholder.svg"],
      };
    });

  const relatedProducts = rawRelated
    .filter((p: any) => p.slug !== slug && p.brand.name !== brandName)
    .slice(0, 10)
    .map((p: any) => {
      const v = p.variants.find((variant: any) => !variant.isSampleVial) || p.variants[0];
      return {
        slug: p.slug,
        nameEn: p.nameEn,
        nameAr: p.nameAr,
        brand: p.brand.name,
        concentration: (p.concentration || "").replaceAll("_", " "),
        price: v?.price || 0,
        compareAtPrice: v?.compareAtPrice,
        variants: p.variants,
        images: p.images.length > 0 ? p.images : ["/product-placeholder.svg"],
      };
    });

  const bottles = product.variants.filter((v) => !v.isSampleVial && v.volumeMl > 5);
  const commercial = bottles.length ? bottles : product.variants;
  const defaultVariant = selectInitialProductVariant(commercial);
  const firstVariantPrice = defaultVariant?.price || 0;
  const commercialPrices = commercial
    .map((v) => Number(v.price || 0))
    .filter((p) => Number.isFinite(p) && p > 0);
  const lowPrice = commercialPrices.length ? Math.min(...commercialPrices) : undefined;
  const highPrice = commercialPrices.length ? Math.max(...commercialPrices) : undefined;
  const inStock = commercial.some((v) => (v.stockQuantity ?? 0) > 0);

  const productJsonLd = generateProductJsonLd(
    {
      name: locale === "ar" ? product.nameAr || product.nameEn : product.nameEn || product.nameAr,
      description: locale === "ar" ? product.descriptionAr || product.descriptionEn || "" : product.descriptionEn || product.descriptionAr || "",
      slug: product.slug,
      brand: brandName,
      images: images.filter((img: string) => !img.includes("placeholder")),
      sku: defaultVariant?.sku || product.slug,
      price: firstVariantPrice,
      lowPrice,
      highPrice,
      offerCount: commercialPrices.length,
      currency: "AED",
      concentration: product.concentration,
      countryOfOrigin: product.origin,
      inStock,
      ratingValue: Number(live.ratingAverage) > 0 ? Number(live.ratingAverage) : undefined,
      reviewCount: (live.ratingCount && live.ratingCount > 0) ? live.ratingCount : undefined,
    },
    locale
  );

  const breadcrumbJsonLd = generateBreadcrumbJsonLd([
    { name: locale === "ar" ? "الرئيسية" : "Home", url: `/${locale}` },
    { name: locale === "ar" ? "دور العطور" : "Houses", url: `/${locale}/brands` },
    { name: brandName, url: `/${locale}/brands/${brandSlug}` },
    { name: locale === "ar" ? product.nameAr || product.nameEn : product.nameEn || product.nameAr, url: `/${locale}/product/${product.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <ProductExperience
        product={product}
        houseProducts={houseProducts}
        relatedProducts={relatedProducts}
        locale={locale}
      />
    </>
  );
}
