import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { Link } from "../navigation";
import { collectionImage } from "../lib/collections";
import { needsUnoptimizedImage } from "../lib/image-source";

type CollectionCard = {
  slug: string; href?: string; nameEn: string; nameAr: string;
  descriptionEn: string | null; descriptionAr: string | null;
  heroImageUrl: string | null;
  products: Array<{ product: { images: string[] } }>;
  _count: { products: number };
};

export function CollectionGrid({ collections, locale }: {
  collections: CollectionCard[]; locale: "en" | "ar";
}) {
  const ar = locale === "ar";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-7">
      {collections.map((collection) => {
        const image = collectionImage(collection);
        const name = ar ? collection.nameAr : collection.nameEn;
        const description = ar ? collection.descriptionAr : collection.descriptionEn;
        return (
          <Link key={collection.href || collection.slug} href={collection.href || `/collections/${encodeURIComponent(collection.slug)}`}
            className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-luxury-border bg-luxury-surface focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
            {image && <div className="relative aspect-[5/3] overflow-hidden bg-luxury-surface2">
              <Image src={image} alt="" fill unoptimized={needsUnoptimizedImage(image)}
                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                className={`${!collection.href && image === collection.heroImageUrl ? "object-cover" : "object-contain"} transition-transform duration-300 motion-safe:group-hover:scale-105`} />
            </div>}
            <div className="flex flex-1 flex-col gap-2 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-serif text-xl sm:text-2xl text-luxury-text">{name}</h3>
                <ArrowUpRight size={19} className="shrink-0 text-accent rtl:-scale-x-100" aria-hidden="true" />
              </div>
              {description && <p className="text-sm leading-relaxed text-luxury-muted">{description}</p>}
              <span className="mt-auto pt-2 text-xs text-luxury-muted">
                {ar ? `عدد العطور: ${collection._count.products}` : `${collection._count.products} fragrances`}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
