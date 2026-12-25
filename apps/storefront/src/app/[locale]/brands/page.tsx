import React from "react";
import { CatalogService } from "@muschio/api";
import { BrandDirectory, DirectoryBrandItem } from "../../../components/BrandDirectory";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../lib/seo";

export const dynamic = "force-dynamic";

export default async function BrandsDirectoryPage(props: {
  params: Promise<{ locale: "en" | "ar" }>;
}) {
  const { locale } = await props.params;
  let rawBrands: any[] = [];
  let unavailable = false;
  try {
    rawBrands = await CatalogService.getBrands();
  } catch (err) {
    console.error("Brands directory query failed:", err);
    unavailable = true;
  }

  if (unavailable) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl text-luxury-text font-normal">
          {locale === "ar" ? "دليل الدور غير متاح مؤقتاً" : "Brands Temporarily Unavailable"}
        </h1>
        <p className="text-sm text-luxury-muted max-w-md mx-auto">
          {locale === "ar"
            ? "تعذر تحميل قائمة الدور حالياً. يرجى المحاولة مرة أخرى بعد قليل."
            : "We could not load the brands directory right now. Please try again shortly."}
        </p>
      </div>
    );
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
