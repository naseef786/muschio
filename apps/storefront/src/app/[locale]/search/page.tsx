import React from "react";
import { prisma, SearchService } from "@muschio/api";
import { SearchPageClient } from "./SearchPageClient";
import { buildLocalizedMetadata, type StorefrontLocale } from "../../../lib/page-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: StorefrontLocale }> }) {
  const { locale } = await params;
  return buildLocalizedMetadata({
    locale,
    path: "/search",
    title: locale === "ar" ? "البحث عن العطور | موسكيو" : "Search Fragrances | Muschio",
    description:
      locale === "ar"
        ? "ابحث في مجموعة موسكيو من العطور والعلامات والنوتات العطرية."
        : "Search Muschio's fragrance collection by perfume, brand, note, or scent family.",
    index: false,
  });
}

export default async function SearchPage(props: {
  params: Promise<{ locale: "en" | "ar" }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ locale }, searchParams, families, popularProducts, brands, mostSearched] = await Promise.all([
    props.params,
    props.searchParams,
    prisma.scentFamily.findMany({ orderBy: { nameEn: "asc" } }).catch(() => []),
    prisma.product
      .findMany({
        where: { isPublished: true, isFeatured: true },
        select: {
          id: true, slug: true, nameEn: true, nameAr: true, concentration: true, images: true,
          brand: { select: { name: true, type: true } },
          scentFamily: { select: { nameEn: true, slug: true } },
          variants: {
            include: { inventory: true },
            orderBy: { price: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 8,
      })
      .catch(() => []),
    prisma.brand
      .findMany({
        where: { products: { some: { isPublished: true } } },
        orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
        take: 6,
        select: { slug: true, name: true },
      })
      .catch(() => []),
    SearchService.getPopularSearches().catch(() => []),
  ]);

  const initialPopular = popularProducts.map((p) => {
    const mappedVariants = p.variants.map((v) => ({
      id: String(v.id),
      sku: v.sku,
      volume: v.volume || (v.volumeMl ? `${v.volumeMl}ml` : "100ml"),
      volumeMl: v.volumeMl || 100,
      price: Number(v.price) || 0,
      compareAtPrice:
        v.compareAtPrice !== null && v.compareAtPrice !== undefined ? Number(v.compareAtPrice) : null,
      stock: Math.max(
        0,
        (v.inventory?.sealedQuantity ?? 0) - (v.inventory?.reservedQuantity ?? 0),
      ),
      isSampleVial: Boolean(v.isSampleVial),
    }));
    const primaryVariant = mappedVariants.find((v) => !v.isSampleVial) || mappedVariants[0];
    const images = Array.isArray(p.images) && p.images.length > 0 ? p.images : [];

    return {
      id: p.id,
      slug: p.slug,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      brandName: p.brand.name,
      brandType: p.brand.type || "NICHE",
      concentration: (p.concentration || "").replaceAll("_", " "),
      price: primaryVariant?.price || 0,
      compareAtPrice: primaryVariant?.compareAtPrice ?? null,
      image: images[0] || "/product-placeholder.svg",
      secondaryImage: images[1],
      images,
      inStock: mappedVariants.length === 0 || mappedVariants.some((v) => v.stock > 0),
      scentFamily: p.scentFamily?.nameEn,
      scentFamilySlug: p.scentFamily?.slug,
      topAccords: [] as string[],
      prominentNotes: [] as string[],
      variants: mappedVariants,
    };
  });

  return (
    <SearchPageClient
      locale={locale}
      initialQuery={searchParams.q || ""}
      initialFamilies={families.map((family) => ({
        slug: family.slug,
        nameEn: family.nameEn,
        nameAr: family.nameAr || family.nameEn,
      }))}
      initialPopular={initialPopular}
      trendingBrands={brands}
      mostSearched={mostSearched}
    />
  );
}
