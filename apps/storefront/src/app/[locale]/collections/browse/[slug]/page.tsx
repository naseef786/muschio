import { notFound } from "next/navigation";
import { curatedCollection, getCuratedProducts } from "../../../../../lib/curated-collections";
import { buildLocalizedMetadata, languageAlternates, type StorefrontLocale } from "../../../../../lib/page-metadata";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../../../lib/seo";
import { SITE_URL } from "../../../../../lib/site-url";
import { ProductCard } from "../../../../../components/product-card";
import { Link } from "../../../../../navigation";
import { collectionPageNumber } from "../../../../../lib/collection-pagination";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 24;
type Props = {
  params: Promise<{ locale: StorefrontLocale; slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const entry = curatedCollection(slug);
  const page = collectionPageNumber((await searchParams).page);
  const ar = locale === "ar";
  if (!entry || !page) return buildLocalizedMetadata({
    locale, path: "/collections", index: false,
    title: ar ? "المجموعة غير متوفرة | موسكيو" : "Collection unavailable | Muschio",
    description: ar ? "المجموعة المطلوبة غير متوفرة." : "The requested collection is unavailable.",
  });
  const name = ar ? entry.nameAr : entry.nameEn;
  const path = `/collections/browse/${entry.slug}`;
  const metadata = buildLocalizedMetadata({
    locale, path, title: `${name} | Muschio`,
    description: ar ? `تصفح مجموعة ${name} من العطور لدى موسكيو.` : `Shop ${name} in the Muschio fragrance catalog.`,
  });
  if (page > 1) {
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
  const page = collectionPageNumber((await searchParams).page);
  if (!entry || !page) notFound();
  const { total, products } = await getCuratedProducts(slug, page, PAGE_SIZE);
  const pages = Math.ceil(total / PAGE_SIZE);
  if (!total || page > pages) notFound();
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
      <header className="mb-8 space-y-3">
        <h1 className="font-serif text-3xl text-luxury-text sm:text-5xl">{name}</h1>
        <p className="text-sm text-luxury-muted">{ar ? `عدد العطور: ${total}` : `${total} fragrances`}</p>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
        {products.map((product) => <ProductCard key={product.slug} {...product} locale={locale} />)}
      </div>
      {pages > 1 && <nav aria-label={ar ? "صفحات المجموعة" : "Collection pages"} className="mt-8 flex flex-wrap items-center justify-between gap-4">
        {page > 1 ? <Link className="underline" href={page === 2 ? path : `${path}?page=${page - 1}`}>{ar ? "السابق" : "Previous"}</Link> : <span />}
        <span className="text-sm text-luxury-muted">{ar ? `صفحة ${page} من ${pages}` : `Page ${page} of ${pages}`}</span>
        {page < pages ? <Link className="underline" href={`${path}?page=${page + 1}`}>{ar ? "التالي" : "Next"}</Link> : <span />}
      </nav>}
    </div>
  );
}
