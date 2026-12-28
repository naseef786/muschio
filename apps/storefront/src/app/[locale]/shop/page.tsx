import { getShopCatalogPage, readShopFilters, SHOP_PAGE_SIZE, type ShopParams } from "@muschio/api";
import { notFound } from "next/navigation";
import { ShopClient } from "./ShopClient";
import { buildShopMetadata, type StorefrontLocale } from "../../../lib/page-metadata";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: StorefrontLocale }>;
  searchParams: Promise<ShopParams>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  return buildShopMetadata((await params).locale, await searchParams);
}

export default async function ShopCatalogPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const filters = readShopFilters(await searchParams);
  if (!filters.page) notFound();

  let catalog;
  try {
    catalog = await getShopCatalogPage(filters, locale);
  } catch (error) {
    console.error("Shop catalog query failed", error);
    return (
      <section className="mx-auto max-w-xl space-y-4 px-4 py-20 text-center">
        <h1 className="font-serif text-3xl">
          {locale === "ar" ? "المتجر غير متاح مؤقتاً" : "Shop temporarily unavailable"}
        </h1>
        <a href={`/${locale}/shop`} className="inline-block py-3 underline">
          {locale === "ar" ? "حاول مرة أخرى" : "Try again"}
        </a>
      </section>
    );
  }

  if (filters.page > Math.max(1, Math.ceil(catalog.total / SHOP_PAGE_SIZE))) notFound();

  return <ShopClient locale={locale} filters={filters} catalog={catalog} pageSize={SHOP_PAGE_SIZE} />;
}
