import React from "react";
import { CatalogService } from "@muschio/api";
import { BrandDirectory, DirectoryBrandItem } from "../../../components/BrandDirectory";
import { muschioApi } from "../../../lib/api";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../lib/seo";

export const dynamic = "force-dynamic";

export default async function BrandsDirectoryPage(props: {
  params: Promise<{ locale: "en" | "ar" }>;
}) {
  const { locale } = await props.params;
  let rawBrands: any[] = [];
  try {
    rawBrands = await CatalogService.getBrands();
  } catch {
    const apiBrands = await muschioApi.getBrands().catch(() => []);
    rawBrands = Array.isArray(apiBrands) ? apiBrands : [];
  }

  const brands: DirectoryBrandItem[] = (Array.isArray(rawBrands) ? rawBrands : [])
    .filter((b) => b && typeof b.name === "string" && typeof b.slug === "string")
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      type: b.type,
      countryOfOrigin: b.countryOfOrigin || null,
      descriptionEn: b.descriptionEn || null,
      descriptionAr: b.descriptionAr || null,
      logoUrl: b.logoUrl || null,
      heroImageUrl: b.heroImageUrl || null,
      productCount: b._count?.products ?? b.productCount ?? undefined,
    }));

  const breadcrumbJsonLd = generateBreadcrumbJsonLd([
    { name: locale === "ar" ? "الرئيسية" : "Home", url: `/${locale}` },
    { name: locale === "ar" ? "العلامات التجارية" : "Brands", url: `/${locale}/brands` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <BrandDirectory brands={brands} locale={locale} />
    </>
  );
}
