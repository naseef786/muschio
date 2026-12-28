import { prisma, storefrontProduct } from "@muschio/api";
import { cache } from "react";
import type { ProductCardProps, ProductCardVariant } from "../components/product-card";
import { safeImageSource } from "./image-source";

export { safeImageSource as safeCollectionImage };

const published = { product: { isPublished: true } } as const;
const cardInclude = {
  brand: true,
  variants: { include: { inventory: true }, orderBy: { price: "asc" as const } },
} as const;

export const getCollectionDirectory = cache(async () => prisma.collection.findMany({
  where: { products: { some: published } },
  orderBy: [{ isFeatured: "desc" }, { nameEn: "asc" }],
  include: {
    products: {
      where: published, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], take: 4,
      include: { product: { select: { images: true } } },
    },
    _count: { select: { products: { where: published } } },
  },
}));

export const getCollectionBySlug = cache(async (slug: string) => prisma.collection.findUnique({
  where: { slug },
  select: { id: true, slug: true, nameEn: true, nameAr: true, descriptionEn: true,
    descriptionAr: true, heroImageUrl: true, updatedAt: true,
    _count: { select: { products: { where: published } } } },
}));

export async function getCollectionProducts(collectionId: string, page: number, pageSize: number) {
  const where = { collectionId, ...published };
  const total = await prisma.productCollection.count({ where });
  if ((page - 1) * pageSize >= total) return { total, products: [] };
  const rows = await prisma.productCollection.findMany({
    where, orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize, take: pageSize,
    include: { product: { include: cardInclude } },
  });
  const products = rows.map(({ product }) => productToCollectionCard(product));
  return { total, products };
}

export function productToCollectionCard(product: any): ProductCardProps {
    const projected = storefrontProduct({ ...product, notes: [], tags: [], scentProfiles: [] });
    const variants: ProductCardVariant[] = (projected.variants as ProductCardVariant[]).filter((v) => !v.isSampleVial);
    const primary = variants.find((v) => v.isDefault) || variants[0];
    return {
      slug: product.slug, nameEn: product.nameEn, nameAr: product.nameAr,
      brand: product.brand.name, brandType: product.brand.type,
      concentration: product.concentration.replaceAll("_", " "),
      image: product.images[0] || "/product-placeholder.svg",
      secondaryImage: product.images[1], images: product.images, variants,
      price: primary?.price, compareAtPrice: primary?.compareAtPrice,
    };
}

export function collectionImage(collection: {
  heroImageUrl: string | null;
  products: Array<{ product: { images: string[] } }>;
}) {
  return [collection.heroImageUrl, ...collection.products.flatMap(({ product }) => product.images)]
    .map(safeImageSource).find((url) => url && !url.toLowerCase().includes("placeholder")) || null;
}
