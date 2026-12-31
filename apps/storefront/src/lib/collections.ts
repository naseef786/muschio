import { prisma, storefrontProduct } from "@muschio/api";
import { cache } from "react";
import type { ProductCardProps, ProductCardVariant } from "../components/product-card";
import { safeImageSource } from "./image-source";
import {
  filterAndSortCollectionProducts,
  type CollectionFilterableProduct,
  type CollectionProductFilters,
} from "./collection-filters";

// The API test runner does not load React's server runtime, while Next does.
// Keep the server cache when available and remain directly callable in tests.
const serverCache = typeof cache === "function" ? cache : <T extends (...args: any[]) => any>(fn: T) => fn;

export { safeImageSource as safeCollectionImage };

const published = { product: { isPublished: true } } as const;
const cardInclude = {
  brand: true,
  scentFamily: true,
  variants: { include: { inventory: true }, orderBy: { price: "asc" as const } },
} as const;

export const getCollectionDirectory = serverCache(async () => prisma.collection.findMany({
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

export const getCollectionBySlug = serverCache(async (slug: string) => prisma.collection.findUnique({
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

export async function getFilteredCollectionProducts(
  collectionId: string,
  filters: CollectionProductFilters,
  pageSize: number,
) {
  const rows = await prisma.productCollection.findMany({
    where: { collectionId, ...published },
    orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    include: { product: { include: cardInclude } },
  });
  const items = rows.map(({ product }) => productToFilterableItem(product));
  return filterAndSortCollectionProducts(items, filters, pageSize);
}

export function productToFilterableItem(product: any): CollectionFilterableProduct<ProductCardProps> {
  const card = productToCollectionCard(product);
  const variants = card.variants || [];
  const prices = variants
    .map((v) => Number(v.price ?? 0))
    .filter((p) => Number.isFinite(p) && p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : Number(card.price ?? 0) || 0;
  const inStock = variants.some((v) =>
    typeof v.stock === "number" ? v.stock > 0 : true,
  );
  const brandSlug = String(product.brand?.slug || product.brand?.name || "other")
    .trim()
    .toLowerCase();
  const brandType: "NICHE" | "DESIGNER" =
    product.brand?.type === "DESIGNER" ? "DESIGNER" : "NICHE";
  const concentrationText = String(product.concentration || "").replaceAll("_", " ");
  const searchText = [
    product.nameEn,
    product.nameAr,
    product.brand?.name,
    product.brand?.slug,
    concentrationText,
    product.scentFamily?.nameEn,
    product.scentFamily?.nameAr,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return {
    card,
    searchText,
    brandSlug,
    brandName: String(product.brand?.name || ""),
    brandType,
    familySlug: product.scentFamily?.slug ? String(product.scentFamily.slug).toLowerCase() : null,
    familyNameEn: product.scentFamily?.nameEn || null,
    familyNameAr: product.scentFamily?.nameAr || null,
    minPrice,
    inStock,
    nameSort: String(product.nameEn || "").toLowerCase(),
  };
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
