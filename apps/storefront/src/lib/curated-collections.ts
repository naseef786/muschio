import { prisma } from "@muschio/api";
import type { Prisma } from "@prisma/client";
import { cache } from "react";
import { productToCollectionCard, productToFilterableItem } from "./collections";
import { safeImageSource } from "./image-source";
import {
  filterAndSortCollectionProducts,
  type CollectionProductFilters,
} from "./collection-filters";

const serverCache = typeof cache === "function" ? cache : <T extends (...args: any[]) => any>(fn: T) => fn;

// These collections reflect catalog flags and brand types maintained in Admin.
const definitions = [
  { slug: "new-arrivals", nameEn: "New Arrivals", nameAr: "وصل حديثاً", where: { isNewArrival: true } },
  { slug: "bestsellers", nameEn: "Bestsellers", nameAr: "الأكثر مبيعاً", where: { isBestSeller: true } },
  { slug: "niche-perfumes", nameEn: "Niche Perfumes", nameAr: "عطور النيش", where: { brand: { type: "NICHE" } } },
  { slug: "designer-perfumes", nameEn: "Designer Perfumes", nameAr: "عطور المصممين", where: { brand: { type: "DESIGNER" } } },
  { slug: "extrait-de-parfum", nameEn: "Extrait de Parfum", nameAr: "خلاصة العطر", where: { concentration: "EXTRAIT_DE_PARFUM" } },
  { slug: "eau-de-parfum", nameEn: "Eau de Parfum", nameAr: "ماء العطر", where: { concentration: "EAU_DE_PARFUM" } },
  { slug: "eau-de-toilette", nameEn: "Eau de Toilette", nameAr: "ماء التواليت", where: { concentration: "EAU_DE_TOILETTE" } },
] satisfies Array<{ slug: string; nameEn: string; nameAr: string; where: Prisma.ProductWhereInput }>;

export function curatedCollection(slug: string) {
  return definitions.find((entry) => entry.slug === slug);
}

export const getCuratedDirectory = serverCache(async () => {
  const entries = await Promise.all(definitions.map(async (entry) => {
    const where = { ...entry.where, isPublished: true };
    const [count, imageProducts] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({ where: { ...where, images: { isEmpty: false } },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 12, select: { images: true } }),
    ]);
    const image = imageProducts.flatMap((product) => product.images)
      .map(safeImageSource).find((url) => url && !url.toLowerCase().includes("placeholder")) || null;
    return {
      slug: entry.slug, nameEn: entry.nameEn, nameAr: entry.nameAr,
      href: `/collections/browse/${entry.slug}`, heroImageUrl: image,
      descriptionEn: null, descriptionAr: null, products: [], _count: { products: count },
    };
  }));
  return entries.filter((entry) => entry._count.products > 0);
});

export function additionalCuratedCollections(
  published: Array<{ nameEn: string; slug: string }>,
  curated: Awaited<ReturnType<typeof getCuratedDirectory>>,
) {
  const existing = new Set(published.flatMap((entry) => [
    entry.nameEn.trim().toLowerCase(), entry.slug.trim().toLowerCase(),
  ]));
  return curated.filter((entry) => !existing.has(entry.nameEn.toLowerCase()) && !existing.has(entry.slug));
}

export async function getCuratedProducts(slug: string, page: number, pageSize: number) {
  const entry = curatedCollection(slug);
  if (!entry) return { total: 0, products: [] };
  const where = { ...entry.where, isPublished: true };
  const total = await prisma.product.count({ where });
  if ((page - 1) * pageSize >= total) return { total, products: [] };
  const rows = await prisma.product.findMany({ where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
    include: { brand: true, variants: { include: { inventory: true }, orderBy: { price: "asc" } } },
  });
  return { total, products: rows.map(productToCollectionCard) };
}

export async function getFilteredCuratedProducts(
  slug: string,
  filters: CollectionProductFilters,
  pageSize: number,
) {
  const entry = curatedCollection(slug);
  if (!entry) {
    return filterAndSortCollectionProducts(
      [] as ReturnType<typeof productToFilterableItem>[],
      filters,
      pageSize,
    );
  }
  const rows = await prisma.product.findMany({
    where: { ...entry.where, isPublished: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: {
      brand: true,
      scentFamily: true,
      variants: { include: { inventory: true }, orderBy: { price: "asc" } },
    },
  });
  const items = rows.map(productToFilterableItem);
  return filterAndSortCollectionProducts(items, filters, pageSize);
}
