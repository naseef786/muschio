import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";

export interface DiscoverySetVoucherTerms {
  active: boolean;
  value: number;
  currency: "AED";
  descriptionEn: string | null;
  descriptionAr: string | null;
}

export interface DiscoverySetOffer {
  available: boolean;
  requiredCount: number;
  product: {
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    descriptionEn: string;
    descriptionAr: string;
    brandName: string;
    images: string[];
  } | null;
  variant: {
    id: string;
    sku: string;
    price: number;
    compareAtPrice: number | null;
    currency: "AED";
    stock: number;
  } | null;
  voucher: DiscoverySetVoucherTerms | null;
  sampleCount: number;
}

export class DiscoverySetService {
  /**
   * Retrieves all products that have official 2ml tester sample vials available.
   */
  static async getAvailableSampleVials() {
    return prisma.productVariant.findMany({
      where: {
        isSampleVial: true,
        volumeMl: 2,
        product: { isPublished: true },
        inventory: {
          OR: [
            { sealedQuantity: { gt: 0 } },
            { testerQuantity: { gt: 0 } },
          ],
        },
      },
      include: {
        product: {
          include: {
            brand: true,
            scentFamily: true,
            notes: {
              include: { note: true },
            },
          },
        },
        inventory: true,
      },
      orderBy: {
        product: {
          nameEn: "asc",
        },
      },
    });
  }

  /**
   * Returns the authoritative published Discovery Set product, price,
   * available sample count, and active voucher promotion terms (if any).
   * Never invents a price, compare-at price, or voucher promise.
   */
  static async getDiscoverySetOffer(): Promise<DiscoverySetOffer> {
    const now = new Date();
    const [setProduct, promo, sampleCount] = await Promise.all([
      prisma.product.findFirst({
        where: {
          isPublished: true,
          OR: [
            { slug: "discovery-set-5x2ml" },
            { concentration: "DISCOVERY_SET" },
          ],
        },
        include: {
          brand: true,
          variants: {
            include: { inventory: true },
            orderBy: { price: "asc" },
          },
        },
      }),
      prisma.promotion.findFirst({
        where: {
          isActive: true,
          AND: [
            {
              OR: [
                { nameEn: { contains: "Discovery", mode: "insensitive" } },
                { descriptionEn: { contains: "Discovery", mode: "insensitive" } },
              ],
            },
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        orderBy: { priority: "desc" },
      }),
      prisma.productVariant.count({
        where: {
          isSampleVial: true,
          volumeMl: 2,
          product: { isPublished: true },
          inventory: {
            OR: [
              { sealedQuantity: { gt: 0 } },
              { testerQuantity: { gt: 0 } },
            ],
          },
        },
      }),
    ]);

    const sellableVariant =
      setProduct?.variants?.find((v) => !v.isSampleVial && Number(v.price) > 0) ||
      null;

    const availableStock = sellableVariant?.inventory
      ? Math.max(
          0,
          (sellableVariant.inventory.sealedQuantity ?? 0) -
            (sellableVariant.inventory.reservedQuantity ?? 0),
        )
      : 0;

    const voucher =
      promo && Number(promo.value) > 0
        ? {
            active: true,
            value: Number(promo.value),
            currency: "AED" as const,
            descriptionEn: promo.descriptionEn ?? null,
            descriptionAr: promo.descriptionAr ?? null,
          }
        : null;

    if (!setProduct || !sellableVariant) {
      return {
        available: false,
        requiredCount: 5,
        product: null,
        variant: null,
        voucher,
        sampleCount,
      };
    }

    const price = Number(sellableVariant.price);
    const compareAtRaw = sellableVariant.compareAtPrice
      ? Number(sellableVariant.compareAtPrice)
      : null;

    return {
      available: availableStock > 0 && sampleCount >= 5,
      requiredCount: 5,
      product: {
        id: setProduct.id,
        slug: setProduct.slug,
        nameEn: setProduct.nameEn,
        nameAr: setProduct.nameAr,
        descriptionEn: setProduct.descriptionEn,
        descriptionAr: setProduct.descriptionAr,
        brandName: setProduct.brand?.name || "",
        images: Array.isArray(setProduct.images) ? setProduct.images : [],
      },
      variant: {
        id: sellableVariant.id,
        sku: sellableVariant.sku,
        price,
        compareAtPrice:
          compareAtRaw !== null && compareAtRaw > price ? compareAtRaw : null,
        currency: "AED",
        stock: availableStock,
      },
      voucher,
      sampleCount,
    };
  }

  /**
   * Validates a 5 x 2ml custom discovery set and checks authoritative pricing and sample inventory.
   */
  static async validateCustomSet(variantIds: string[]) {
    if (!Array.isArray(variantIds) || variantIds.length !== 5) {
      throw new ApiError(400, "INVALID_SET_SIZE", "A custom discovery set requires exactly 5 distinct sample vials");
    }

    const uniqueIds = new Set(variantIds);
    if (uniqueIds.size !== 5) {
      throw new ApiError(400, "DUPLICATE_SAMPLES", "Please select 5 unique fragrances for your discovery set");
    }

    const offer = await this.getDiscoverySetOffer();
    if (!offer.available || !offer.variant) {
      throw new ApiError(
        503,
        "DISCOVERY_SET_UNAVAILABLE",
        "Discovery sets are not currently available for purchase.",
      );
    }

    const samples = await prisma.productVariant.findMany({
      where: {
        id: { in: variantIds },
        isSampleVial: true,
        product: { isPublished: true },
        inventory: {
          OR: [
            { sealedQuantity: { gt: 0 } },
            { testerQuantity: { gt: 0 } },
          ],
        },
      },
      include: {
        product: { include: { brand: true } },
        inventory: true,
      },
    });

    if (samples.length !== 5) {
      throw new ApiError(400, "INVALID_SAMPLE_SELECTION", "One or more selected vials are not valid or out of stock");
    }

    return {
      variantId: offer.variant.id,
      price: offer.variant.price,
      compareAtPrice: offer.variant.compareAtPrice,
      currency: offer.variant.currency,
      voucher: offer.voucher,
      samples,
    };
  }
}
