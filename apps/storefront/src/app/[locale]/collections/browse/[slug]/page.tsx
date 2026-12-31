import { notFound } from "next/navigation";
import { curatedCollection, getFilteredCuratedProducts } from "../../../../../lib/curated-collections";
import { buildLocalizedMetadata, languageAlternates, type StorefrontLocale } from "../../../../../lib/page-metadata";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../../../lib/seo";
import { SITE_URL } from "../../../../../lib/site-url";
import { Link } from "../../../../../navigation";
import {
  hasActiveCollectionFilters,
  parseCollectionFilters,
} from "../../../../../lib/collection-filters";
import { CollectionProductsExplorer } from "../../../../../components/CollectionProductsExplorer";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 24;
type Props = {
  params: Promise<{ locale: StorefrontLocale; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const entry = curatedCollection(slug);
  const filters = parseCollectionFilters(await searchParams);
  const page = filters.page;
  const ar = locale === "ar";
  if (!entry || !page) return buildLocalizedMetadata({
    locale, path: "/collections", index: false,
    title: ar ? "المجموعة غير متوفرة | موسكيو" : "Collection unavailable | Muschio",
    description: ar ? "المجموعة المطلوبة غير متوفرة." : "The requested collection is unavailable.",
  });
  const name = ar ? entry.nameAr : entry.nameEn;
  const path = `/collections/browse/${entry.slug}`;
  const filtered = hasActiveCollectionFilters(filters);
  const metadata = buildLocalizedMetadata({
    locale, path, title: `${name} | Muschio`,
    description: ar ? `تصفح مجموعة ${name} من العطور لدى موسكيو.` : `Shop ${name} in the Muschio fragrance catalog.`,
    ...(filtered ? { index: false } : {}),
  });
  if (!filtered && page > 1) {
    const suffix = `?page=${page}`;
    metadata.title = { absolute: `${name} — ${ar ? "صفحة" : "Page"} ${page} | Muschio` };
    metadata.alternates = {
      canonical: `${SITE_URL}/${locale}${path}${suffix}`,
      languages: Object.fromEntries(Object.entries(languageAlternates(path)).map(([key, url]) => [key, url + suffix])),
    };
    metadata.openGraph = { ...metadata.openGraph, url: `${SITE_URL}/${locale}${path}${suffix}` } as typeof metadata.openGraph;
  }
  return metadata;
}

export default async function CuratedCollectionPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const entry = curatedCollection(slug);
  const filters = parseCollectionFilters(await searchParams);
  const page = filters.page;
  if (!entry || !page) notFound();
  const result = await getFilteredCuratedProducts(slug, filters, PAGE_SIZE);
  const { total, totalUnfiltered, products } = result;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (!totalUnfiltered || (page > pages && total > 0)) notFound();
  const ar = locale === "ar";
  const name = ar ? entry.nameAr : entry.nameEn;
  const path = `/collections/browse/${slug}`;
  const breadcrumb = generateBreadcrumbJsonLd([
    { name: ar ? "الرئيسية" : "Home", url: `/${locale}` },
    { name: ar ? "المجموعات" : "Collections", url: `/${locale}/collections` },
    { name, url: `/${locale}${path}` },
  ]);
  const list = {
    "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem", position: (page - 1) * PAGE_SIZE + index + 1,
      url: `${SITE_URL}/${locale}/product/${encodeURIComponent(product.slug)}`,
    })),
  };
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd([breadcrumb, list]) }} />
      <nav aria-label={ar ? "مسار التنقل" : "Breadcrumb"} className="mb-6 flex flex-wrap gap-2 text-sm text-luxury-muted">
        <Link href="/">{ar ? "الرئيسية" : "Home"}</Link><span aria-hidden="true">/</span>
        <Link href="/collections">{ar ? "المجموعات" : "Collections"}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">{name}</span>
      </nav>
      <header className="mb-6 space-y-2.5">
        <h1 className="font-serif text-3xl text-luxury-text sm:text-5xl">{name}</h1>
        <p className="text-sm text-luxury-muted">{ar ? `عدد العطور: ${totalUnfiltered}` : `${totalUnfiltered} fragrances`}</p>
      </header>
      <CollectionProductsExplorer
        locale={locale}
        basePath={path}
        collectionName={name}
        filters={filters}
        pageSize={PAGE_SIZE}
        total={result.total}
        totalUnfiltered={result.totalUnfiltered}
        products={result.products}
        brands={result.brands}
        brandTypes={result.brandTypes}
        families={result.families}
        inStockCount={result.inStockCount}
        outOfStockCount={result.outOfStockCount}
        highestPrice={result.highestPrice}
      />
    </div>
  );
}
