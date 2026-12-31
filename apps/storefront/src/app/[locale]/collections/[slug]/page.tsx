import Image from "next/image";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@muschio/api";
import { resolveBrandSlug } from "../../../../lib/seo-redirects";
import { getCollectionBySlug, getFilteredCollectionProducts, safeCollectionImage } from "../../../../lib/collections";
import { buildLocalizedMetadata, languageAlternates, type StorefrontLocale } from "../../../../lib/page-metadata";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../../lib/seo";
import { SITE_URL } from "../../../../lib/site-url";
import { needsUnoptimizedImage } from "../../../../lib/image-source";
import {
  hasActiveCollectionFilters,
  parseCollectionFilters,
} from "../../../../lib/collection-filters";
import { CollectionProductsExplorer } from "../../../../components/CollectionProductsExplorer";
import { Link } from "../../../../navigation";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 24;
type Props = {
  params: Promise<{ locale: StorefrontLocale; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const filters = parseCollectionFilters(await searchParams);
  const page = filters.page;
  const collection = await getCollectionBySlug(slug);
  const ar = locale === "ar";
  if (!collection || !collection._count.products || !page) return buildLocalizedMetadata({
    locale, path: "/collections", index: false,
    title: ar ? "المجموعة غير متوفرة | موسكيو" : "Collection unavailable | Muschio",
    description: ar ? "المجموعة المطلوبة غير متوفرة." : "The requested collection is unavailable.",
  });
  const path = `/collections/${encodeURIComponent(collection.slug)}`;
  const name = ar ? collection.nameAr : collection.nameEn;
  const description = (ar ? collection.descriptionAr : collection.descriptionEn) ||
    (ar ? `تصفح عطور مجموعة ${name} لدى موسكيو.` : `Browse the ${name} fragrance collection at Muschio.`);
  const filtered = hasActiveCollectionFilters(filters);
  const metadata = buildLocalizedMetadata({
    locale, path, title: `${name} | Muschio`, description, image: safeCollectionImage(collection.heroImageUrl),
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

export default async function CollectionPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const filters = parseCollectionFilters(await searchParams);
  const page = filters.page;
  if (!page) notFound();
  const collection = await getCollectionBySlug(slug);
  if (!collection) {
    const brand = await prisma.brand.findUnique({
      where: { slug: resolveBrandSlug(slug) }, select: { slug: true },
    });
    if (brand) permanentRedirect(`/${locale}/brands/${brand.slug}`);
    notFound();
  }
  const result = await getFilteredCollectionProducts(collection.id, filters, PAGE_SIZE);
  const { total, totalUnfiltered, products } = result;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (!totalUnfiltered || (page > pages && total > 0)) notFound();
  const ar = locale === "ar";
  const name = ar ? collection.nameAr : collection.nameEn;
  const description = ar ? collection.descriptionAr : collection.descriptionEn;
  const image = safeCollectionImage(collection.heroImageUrl);
  const path = `/collections/${encodeURIComponent(collection.slug)}`;
  const breadcrumb = generateBreadcrumbJsonLd([
    { name: ar ? "الرئيسية" : "Home", url: `/${locale}` },
    { name: ar ? "المجموعات" : "Collections", url: `/${locale}/collections` },
    { name, url: `/${locale}${path}` },
  ]);
  const itemList = {
    "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem", position: (page - 1) * PAGE_SIZE + index + 1,
      url: `${SITE_URL}/${locale}/product/${encodeURIComponent(product.slug)}`,
    })),
  };
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd([breadcrumb, itemList]) }} />
      <nav aria-label={ar ? "مسار التنقل" : "Breadcrumb"} className="mb-6 flex flex-wrap gap-2 text-sm text-luxury-muted">
        <Link href="/" className="hover:text-accent">{ar ? "الرئيسية" : "Home"}</Link><span aria-hidden="true">/</span>
        <Link href="/collections" className="hover:text-accent">{ar ? "المجموعات" : "Collections"}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">{name}</span>
      </nav>
      <header className="mb-6 overflow-hidden rounded-xl border border-luxury-border bg-luxury-surface">
        {image && page === 1 && !hasActiveCollectionFilters(filters) && <div className="relative aspect-[5/2] max-h-[420px] bg-luxury-surface2">
          <Image src={image} alt="" fill unoptimized={needsUnoptimizedImage(image)} sizes="100vw" className="object-cover" />
        </div>}
        <div className="space-y-2.5 p-5 sm:p-8">
          <h1 className="font-serif text-3xl text-luxury-text sm:text-5xl">{name}</h1>
          {description && <p className="max-w-3xl text-base leading-relaxed text-luxury-muted">{description}</p>}
          <p className="text-sm text-luxury-muted">{ar ? `عدد العطور: ${totalUnfiltered}` : `${totalUnfiltered} fragrances`}</p>
        </div>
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
