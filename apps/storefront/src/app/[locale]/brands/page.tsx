import React from "react";
import { CatalogService } from "@muschio/api";
import { BrandDirectory, DirectoryBrandItem } from "../../../components/BrandDirectory";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../lib/seo";

export const dynamic = "force-dynamic";

export default async function BrandsDirectoryPage(props: {
  params: Promise<{ locale: "en" | "ar" }>;
}) {
  const { locale } = await props.params;
  let rawBrands: Awaited<ReturnType<typeof CatalogService.getBrandDirectory>> = [];
  let unavailable = false;
  try {
    rawBrands = await CatalogService.getBrandDirectory();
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

  const brands: DirectoryBrandItem[] = rawBrands.map(({ products, ...brand }) => ({
    ...brand,
    products: products.map(({ scentProfiles, ...product }) => ({
      ...product,
      profiles: scentProfiles.map(({ scentProfile }) => scentProfile),
    })),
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
