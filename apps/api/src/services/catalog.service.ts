import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import {
  ProductFilter,
  BrandType,
  GenderCategory,
  Concentration,
} from "@muschio/types";
import { storefrontProduct } from "./storefront-catalog";

export class CatalogService {
  static async getProducts(filters: ProductFilter) {
    const {
      search,
      brandSlug,
      scentFamilySlug,
      noteSlug,
      brandType,
      gender,
      concentration,
      minPrice,
      maxPrice,
      inStock,
      isFeatured,
      isNewArrival,
      isBestSeller,
      sort = "featured",
      page = 1,
      limit = 20,
    } = filters;

    const skip = (page - 1) * limit;

    const where: any = {
      isPublished: true,
    };

    if (search) {
      where.OR = [
        { nameEn: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { brand: { name: { contains: search, mode: "insensitive" } } },
        { descriptionEn: { contains: search, mode: "insensitive" } },
        { descriptionAr: { contains: search, mode: "insensitive" } },
      ];
    }

    if (brandSlug) {
      where.brand = { slug: brandSlug };
    }

    if (brandType) {
      where.brand = { ...where.brand, type: brandType as BrandType };
    }

    if (scentFamilySlug) {
      where.scentFamily = { slug: scentFamilySlug };
    }

    if (noteSlug) {
      where.notes = {
        some: {
          note: {
            OR: [{ slugEn: noteSlug }, { slugAr: noteSlug }],
          },
        },
      };
    }

    if ((filters as any).tag || (filters as any).tagSlug) {
      const tagFilter = String((filters as any).tagSlug || (filters as any).tag).trim();
      where.tags = {
        some: {
          tag: {
            OR: [
              { slug: tagFilter },
              { nameEn: { equals: tagFilter, mode: "insensitive" } },
              { nameAr: { equals: tagFilter, mode: "insensitive" } },
            ],
          },
        },
      };
    }

    if ((filters as any).scentProfile || (filters as any).profile) {
      const profileFilter = String((filters as any).scentProfile || (filters as any).profile).trim();
      where.scentProfiles = {
        some: {
          scentProfile: {
            OR: [
              { slug: profileFilter },
              { nameEn: { equals: profileFilter, mode: "insensitive" } },
              { nameAr: { equals: profileFilter, mode: "insensitive" } },
            ],
          },
        },
      };
    }

    if ((filters as any).collection || (filters as any).collectionSlug) {
      const colFilter = String((filters as any).collectionSlug || (filters as any).collection).trim();
      where.collections = {
        some: {
          collection: {
            OR: [
              { slug: colFilter },
              { nameEn: { equals: colFilter, mode: "insensitive" } },
              { nameAr: { equals: colFilter, mode: "insensitive" } },
            ],
          },
        },
      };
    }

    if (gender) {
      where.gender = gender as GenderCategory;
    }

    if (concentration) {
      where.concentration = concentration as Concentration;
    }

    if (isFeatured !== undefined) where.isFeatured = isFeatured;
    if (isNewArrival !== undefined) where.isNewArrival = isNewArrival;
    if (isBestSeller !== undefined) where.isBestSeller = isBestSeller;

    if (
      minPrice !== undefined ||
      maxPrice !== undefined ||
      inStock !== undefined
    ) {
      where.variants = {
        some: {
          ...(minPrice !== undefined ? { price: { gte: minPrice } } : {}),
          ...(maxPrice !== undefined ? { price: { lte: maxPrice } } : {}),
          ...(inStock ? { inventory: { sealedQuantity: { gt: 0 } } } : {}),
        },
      };
    }

    let orderBy: any = [{ createdAt: "desc" }];
    if (sort === "newest" || sort === "featured") orderBy = { createdAt: "desc" };
    if (sort === "rating") orderBy = [{ ratingAverage: "desc" }, { createdAt: "desc" }];

    try {
      const [items, totalItems] = await Promise.all([
        prisma.product.findMany({
          where,
          include: {
            brand: true,
            scentFamily: true,
            variants: {
              include: {
                inventory: true,
              },
              orderBy: { price: "asc" },
            },
            notes: {
              include: {
                note: true,
              },
            },
            tags: {
              include: {
                tag: true,
              },
            },
            scentProfiles: {
              include: {
                scentProfile: true,
              },
            },
          },
          orderBy,
          skip,
          take: limit,
        }),
        prisma.product.count({ where }),
      ]);

      const totalPages = Math.ceil(totalItems / limit);

      return {
        items,
        pagination: {
          page,
          limit,
          totalItems,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      };
    } catch (e) {
      throw new ApiError(
        503,
        "CATALOG_UNAVAILABLE",
        "The live catalog is temporarily unavailable",
      );
    }
  }

  static async getProductBySlug(slug: string) {
    const product = await prisma.product.findFirst({
      where: {
        slug: { equals: slug, mode: "insensitive" },
        isPublished: true,
      },
      include: {
        brand: true,
        scentFamily: true,
        variants: {
          include: {
            inventory: true,
          },
          orderBy: { volumeMl: "asc" },
        },
        notes: {
          include: {
            note: true,
          },
          orderBy: { prominence: "desc" },
        },
        tags: {
          include: {
            tag: true,
          },
        },
        scentProfiles: {
          include: {
            scentProfile: true,
          },
        },
      },
    });

    if (!product) return null;

    // Get related products from the same brand or same scent family
    const relatedProducts = await prisma.product.findMany({
      where: {
        isPublished: true,
        id: { not: product.id },
        OR: [
          { brandId: product.brandId },
          { scentFamilyId: product.scentFamilyId },
        ],
      },
      include: {
        brand: true,
        variants: {
          include: { inventory: true },
          orderBy: { price: "asc" },
        },
      },
      take: 4,
    });

    return {
      product,
      relatedProducts,
    };
  }

  static async getBrands() {
    return prisma.brand.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { products: { where: { isPublished: true } } },
        },
      },
    });
  }

  static async getBrandDirectory() {
    return prisma.brand.findMany({
      orderBy: [{ name: "asc" }, { slug: "asc" }],
      select: {
        id: true, name: true, slug: true, type: true, countryOfOrigin: true,
        descriptionEn: true, descriptionAr: true, logoUrl: true, heroImageUrl: true,
        products: {
          where: { isPublished: true },
          orderBy: [{ isFeatured: "desc" }, { nameEn: "asc" }, { slug: "asc" }],
          select: {
            nameEn: true, nameAr: true, concentration: true,
            scentProfiles: {
              select: {
                scentProfile: { select: { slug: true, nameEn: true, nameAr: true } },
              },
            },
          },
        },
      },
    });
  }

  static async getBrandBySlug(slug: string) {
    const brand = await prisma.brand.findFirst({
      where: {
        slug: { equals: slug, mode: "insensitive" },
      },
      include: {
        products: {
          where: { isPublished: true },
          include: {
            brand: true,
            scentFamily: true,
            variants: {
              include: {
                inventory: true,
              },
              orderBy: { volumeMl: "asc" },
            },
            notes: {
              include: {
                note: true,
              },
              orderBy: { prominence: "desc" },
            },
          },
        },
      },
    });

    if (!brand) return null;

    return {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      type: brand.type,
      descriptionEn: brand.descriptionEn,
      descriptionAr: brand.descriptionAr,
      metaTitleEn: brand.metaTitleEn,
      metaTitleAr: brand.metaTitleAr,
      metaDescriptionEn: brand.metaDescriptionEn,
      metaDescriptionAr: brand.metaDescriptionAr,
      logoUrl: brand.logoUrl,
      heroImageUrl: brand.heroImageUrl,
      countryOfOrigin: brand.countryOfOrigin,
      isFeatured: brand.isFeatured,
      products: brand.products.map(storefrontProduct),
    };
  }

  static async getScentFamilies() {
    return prisma.scentFamily.findMany({
      orderBy: { nameEn: "asc" },
      include: {
        _count: {
          select: { products: { where: { isPublished: true } } },
        },
      },
    });
  }

  static async getScentProfiles() {
    const profiles = await prisma.scentProfile.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: {
          select: {
            products: {
              where: {
                product: { isPublished: true },
              },
            },
          },
        },
      },
    });

    return profiles.map((p) => ({
      ...p,
      productCount: p._count.products,
    }));
  }

  static async getScentProfileBySlug(slug: string) {
    const profile = await prisma.scentProfile.findFirst({
      where: {
        slug: { equals: slug, mode: "insensitive" },
      },
      include: {
        products: {
          where: {
            product: { isPublished: true },
          },
          include: {
            product: {
              include: {
                brand: true,
                scentFamily: true,
                variants: {
                  include: { inventory: true },
                  orderBy: { price: "asc" },
                },
                notes: {
                  include: { note: true },
                },
                tags: {
                  include: { tag: true },
                },
                scentProfiles: {
                  include: { scentProfile: true },
                },
              },
            },
          },
        },
      },
    });

    if (!profile) return null;

    return {
      id: profile.id,
      nameEn: profile.nameEn,
      nameAr: profile.nameAr,
      slug: profile.slug,
      descriptionEn: profile.descriptionEn,
      descriptionAr: profile.descriptionAr,
      imageUrl: profile.imageUrl,
      colorHex: profile.colorHex,
      isFeatured: profile.isFeatured,
      sortOrder: profile.sortOrder,
      productCount: profile.products.length,
      products: profile.products.map((psp) => storefrontProduct(psp.product)),
    };
  }
}

