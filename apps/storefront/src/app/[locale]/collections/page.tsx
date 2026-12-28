import { getCollectionDirectory } from "../../../lib/collections";
import { additionalCuratedCollections, getCuratedDirectory } from "../../../lib/curated-collections";
import { CollectionGrid } from "../../../components/collection-grid";
import { buildLocalizedMetadata, type StorefrontLocale } from "../../../lib/page-metadata";
import { Link } from "../../../navigation";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: StorefrontLocale }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  return buildLocalizedMetadata({
    locale, path: "/collections",
    title: ar ? "مجموعات العطور | موسكيو" : "Fragrance Collections | Muschio",
    description: ar ? "تصفح مجموعات العطور المنشورة لدى موسكيو واكتشف العطور في كل مجموعة."
      : "Explore Muschio's fragrance collections and browse the perfumes in each collection.",
  });
}

export default async function CollectionsPage({ params }: { params: Promise<{ locale: StorefrontLocale }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const [published, curated] = await Promise.all([
    getCollectionDirectory(), getCuratedDirectory().catch(() => []),
  ]);
  const collections = [...published, ...additionalCuratedCollections(published, curated)];
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <nav aria-label={ar ? "مسار التنقل" : "Breadcrumb"} className="mb-6 text-sm text-luxury-muted">
        <Link href="/" className="hover:text-accent">{ar ? "الرئيسية" : "Home"}</Link>
        <span aria-hidden="true"> / </span>{ar ? "المجموعات" : "Collections"}
      </nav>
      <header className="mb-8 max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-luxury-text sm:text-5xl">{ar ? "مجموعات العطور" : "Fragrance Collections"}</h1>
        <p className="text-base leading-relaxed text-luxury-muted">
          {ar ? "اكتشف العطور ضمن كل مجموعة." : "Explore the fragrances in each collection."}
        </p>
      </header>
      {collections.length ? <CollectionGrid collections={collections} locale={locale} /> : (
        <p className="rounded-xl border border-luxury-border p-6 text-luxury-muted">
          {ar ? "لا توجد مجموعات منشورة حالياً." : "There are no published collections at the moment."}
          {" "}<Link href="/shop" className="underline">{ar ? "تسوق العطور" : "Shop fragrances"}</Link>
        </p>
      )}
    </div>
  );
}
