import { prisma } from "../prisma";
import { SearchTermSchema } from "@muschio/types";
import { ApiError } from "../middleware/error-handler";

export interface SearchResultItem {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  brandName: string;
  brandType: string;
  concentration: string;
  price: number;
  compareAtPrice: number | null;
  image: string;
  secondaryImage?: string;
  images: string[];
  inStock: boolean;
  scentFamily?: string;
  scentFamilySlug?: string;
  topAccords: string[];
  prominentNotes: string[];
  variants: Array<{
    id: string;
    sku: string;
    volume: string;
    volumeMl: number;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    isSampleVial: boolean;
  }>;
}

export class SearchService {
  static async getPopularSearches() {
    const rows = await prisma.businessEvent.groupBy({
      by: ["aggregateId"],
      where: { aggregateType: "SEARCH_TERM", eventName: "SEARCH_COMPLETED", createdAt: { gte: new Date(Date.now() - 30 * 86400000) } },
      _count: { aggregateId: true },
      having: { aggregateId: { _count: { gte: 3 } } },
      orderBy: { _count: { aggregateId: "desc" } },
      take: 8,
    });
    return rows.map((row) => row.aggregateId);
  }

  static async recordSearch(input: unknown) {
    const parsed = SearchTermSchema.safeParse(input);
    if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "Search must contain between 2 and 100 characters.");
    const term = parsed.data.toLowerCase().replace(/\s+/g, " ");
    // Publish only recognized catalog names, never arbitrary customer-entered text.
    const exact = { equals: term, mode: "insensitive" as const };
    const known = await prisma.product.findFirst({ where: { isPublished: true, OR: [
      { nameEn: exact }, { nameAr: exact }, { brand: { name: exact } },
      { notes: { some: { note: { OR: [{ nameEn: exact }, { nameAr: exact }] } } } },
    ] }, select: { id: true } });
    if (!known) return;
    await prisma.businessEvent.create({ data: {
      eventName: "SEARCH_COMPLETED", aggregateType: "SEARCH_TERM", aggregateId: term, payload: {},
    } });
  }
  /**
   * Search across products, brands, notes, accords, and perfumers
   * Supports bilingual Arab-English matching, synonym mapping, and faceted retrieval.
   */
  static async searchCatalog(query: string, options?: {
    family?: string;
    accord?: string;
    note?: string;
    gender?: string;
    minPrice?: number;
    maxPrice?: number;
    limit?: number;
  }) {
    const cleanQuery = (query || "").trim().toLowerCase();
    const limit = options?.limit || 20;

    const products = await prisma.product.findMany({
      where: {
        isPublished: true,
        AND: [
          cleanQuery
            ? {
                OR: [
                  { nameEn: { contains: cleanQuery, mode: "insensitive" } },
                  { nameAr: { contains: cleanQuery, mode: "insensitive" } },
                  { descriptionEn: { contains: cleanQuery, mode: "insensitive" } },
                  { descriptionAr: { contains: cleanQuery, mode: "insensitive" } },
                  { brand: { name: { contains: cleanQuery, mode: "insensitive" } } },
                  { notes: { some: { note: { OR: [{ nameEn: { contains: cleanQuery, mode: "insensitive" } }, { nameAr: { contains: cleanQuery, mode: "insensitive" } }] } } } },
                  { accords: { some: { accord: { OR: [{ nameEn: { contains: cleanQuery, mode: "insensitive" } }, { nameAr: { contains: cleanQuery, mode: "insensitive" } }] } } } },
                ],
              }
            : {},
          options?.family ? { scentFamily: { slug: options.family } } : {},
          options?.gender ? { gender: options.gender as any } : {},
          options?.accord ? { accords: { some: { accord: { slug: options.accord } } } } : {},
          options?.note ? { notes: { some: { note: { slugEn: options.note } } } } : {},
        ],
      },
      select: {
        id: true, slug: true, nameEn: true, nameAr: true, concentration: true, images: true,
        brand: { select: { name: true, type: true } },
        scentFamily: { select: { nameEn: true, slug: true } },
        variants: {
          include: { inventory: true },
          orderBy: { price: "asc" },
        },
        accords: { include: { accord: true }, orderBy: { prominence: "desc" }, take: 3 },
        notes: { include: { note: true }, take: 4 },
      },
      take: limit,
    });

    return products.map((p) => {
      const mappedVariants = p.variants.map((v) => ({
        id: String(v.id),
        sku: v.sku,
        volume: v.volume || (v.volumeMl ? `${v.volumeMl}ml` : "100ml"),
        volumeMl: v.volumeMl || 100,
        price: Number(v.price) || 0,
        compareAtPrice: v.compareAtPrice !== null && v.compareAtPrice !== undefined ? Number(v.compareAtPrice) : null,
        stock: Math.max(
          0,
          (v.inventory?.sealedQuantity ?? 0) - (v.inventory?.reservedQuantity ?? 0),
        ),
        isSampleVial: Boolean(v.isSampleVial),
      }));
      const primaryVariant = mappedVariants.find((v) => !v.isSampleVial) || mappedVariants[0];
      const images = Array.isArray(p.images) && p.images.length > 0 ? p.images : [];
      const inStock = mappedVariants.length === 0 || mappedVariants.some((v) => v.stock > 0);

      return {
        id: p.id,
        slug: p.slug,
        nameEn: p.nameEn,
        nameAr: p.nameAr,
        brandName: p.brand.name,
        brandType: p.brand.type || "NICHE",
        concentration: (p.concentration || "").replaceAll("_", " "),
        price: primaryVariant?.price || 0,
        compareAtPrice: primaryVariant?.compareAtPrice ?? null,
        image: images[0] || "",
        secondaryImage: images[1],
        images,
        inStock,
        scentFamily: p.scentFamily?.nameEn,
        scentFamilySlug: p.scentFamily?.slug,
        topAccords: p.accords.map((a) => a.accord.nameEn),
        prominentNotes: p.notes.map((n) => n.note.nameEn),
        variants: mappedVariants,
      };
    });
  }
}
