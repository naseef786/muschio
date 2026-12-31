import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDb = vi.hoisted(() => ({
  promotion: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  coupon: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  promotionRedemption: {
    count: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  voucher: {
    findUnique: vi.fn(),
  },
  voucherRedemption: {
    create: vi.fn(),
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  businessEvent: {
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  order: {
    count: vi.fn(),
  },
}));

vi.mock("../src/prisma", () => ({ prisma: mockDb }));

import { PromotionService } from "../src/services/promotion.service";
import { CartService } from "../src/services/cart.service";
import { storefrontProduct } from "../src/services/storefront-catalog";

describe("Discount Logic Audit Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.order.count.mockResolvedValue(0);
    mockDb.promotionRedemption.count.mockResolvedValue(0);
  });

  it("queries ONLY isAutomatic: true promotions when no coupon is provided", async () => {
    mockDb.promotion.findMany.mockResolvedValueOnce([]);
    await PromotionService.evaluateCartPromotions(
      [{ productId: "p1", variantId: "v1", brandId: "b1", price: 500, quantity: 1 }],
      500,
    );
    expect(mockDb.promotion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          isAutomatic: true,
        }),
      }),
    );
  });

  it("enforces product/brand targeting & exclusions on coupons and automatic promotions", async () => {
    mockDb.coupon.findUnique.mockResolvedValueOnce({
      id: "cp-1",
      code: "AMOUAGE10",
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usedCount: 0,
      assignedCustomerId: null,
      promotion: {
        id: "pr-1",
        nameEn: "10% off Amouage",
        nameAr: null,
        type: "PERCENTAGE",
        value: 10,
        isActive: true,
        startsAt: null,
        endsAt: null,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: ["brand-amouage"],
        excludedProductIds: ["prod-excluded"],
      },
    });

    const quote = await PromotionService.evaluateCartPromotions(
      [
        { productId: "prod-interlude", variantId: "v1", brandId: "brand-amouage", price: 1000, quantity: 1 },
        { productId: "prod-excluded", variantId: "v2", brandId: "brand-amouage", price: 500, quantity: 1 },
        { productId: "prod-other", variantId: "v3", brandId: "brand-other", price: 800, quantity: 1 },
      ],
      2300,
      "cust-1",
      "AMOUAGE10",
    );

    // Only prod-interlude (1000 AED) is eligible -> 10% = 100 AED (NOT 230 AED!)
    expect(quote.totalDiscount).toBe(100);
    expect(quote.payableSubtotal).toBe(2200);
  });

  it("uses exact 2-decimal fils rounding consistently in verifyCoupon and evaluateCartPromotions", async () => {
    const couponRow = {
      id: "cp-round",
      code: "SAVE10",
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usedCount: 0,
      assignedCustomerId: null,
      promotion: {
        id: "pr-round",
        nameEn: "10% Off",
        nameAr: null,
        type: "PERCENTAGE",
        value: 10,
        isActive: true,
        startsAt: null,
        endsAt: null,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
    };
    mockDb.coupon.findUnique.mockResolvedValueOnce(couponRow);
    const verified = await PromotionService.verifyCoupon("SAVE10", 355.5, "cust-1");
    expect(verified.valid).toBe(true);
    expect(verified.discountAmount).toBe(35.55);

    mockDb.coupon.findUnique.mockResolvedValueOnce(couponRow);
    const evaluated = await PromotionService.evaluateCartPromotions(
      [{ productId: "p1", variantId: "v1", price: 355.5, quantity: 1 }],
      355.5,
      "cust-1",
      "SAVE10",
    );
    expect(evaluated.totalDiscount).toBe(35.55);
    expect(evaluated.payableSubtotal).toBe(319.95);
  });

  it("supports FREE_SHIPPING coupons and rejects depleted/private/expired-campaign coupons in verifyCoupon", async () => {
    mockDb.coupon.findUnique.mockResolvedValueOnce({
      id: "cp-fs",
      code: "FREESHIP",
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usedCount: 0,
      assignedCustomerId: null,
      promotion: {
        id: "pr-fs",
        nameEn: "Free Delivery",
        type: "FREE_SHIPPING",
        value: 0,
        isActive: true,
        startsAt: null,
        endsAt: null,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
    });
    const evalFs = await PromotionService.evaluateCartPromotions(
      [{ productId: "p1", variantId: "v1", price: 200, quantity: 1 }],
      200,
      undefined,
      "FREESHIP",
    );
    expect(evalFs.freeShippingQualified).toBe(true);
    expect(evalFs.appliedDiscounts).toHaveLength(1);
    expect(evalFs.appliedDiscounts[0]?.code).toBe("FREESHIP");

    mockDb.coupon.findUnique.mockResolvedValueOnce({
      id: "cp-priv",
      code: "VIPONLY",
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usedCount: 0,
      assignedCustomerId: "cust-owner",
      promotion: {
        id: "pr-priv",
        type: "FIXED_AMOUNT",
        value: 100,
        isActive: true,
        startsAt: null,
        endsAt: null,
        totalUsageLimit: 10,
        usageCount: 10,
      },
    });
    const privRes = await PromotionService.verifyCoupon("VIPONLY", 500, "cust-other");
    expect(privRes.valid).toBe(false);
  });

  it("skips automatic promotions whose totalUsageLimit or customerUsageLimit is reached", async () => {
    mockDb.promotion.findMany.mockResolvedValueOnce([
      {
        id: "pr-capped",
        nameEn: "Capped Promo",
        type: "FIXED_AMOUNT",
        value: 100,
        isAutomatic: true,
        isActive: true,
        totalUsageLimit: 5,
        usageCount: 5,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
      {
        id: "pr-cust-capped",
        nameEn: "Once Per Customer",
        type: "FIXED_AMOUNT",
        value: 75,
        isAutomatic: true,
        isActive: true,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: 1,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
    ]);
    mockDb.promotionRedemption.count.mockResolvedValueOnce(1);

    const quote = await PromotionService.evaluateCartPromotions(
      [{ productId: "p1", variantId: "v1", price: 500, quantity: 1 }],
      500,
      "cust-1",
    );
    expect(quote.totalDiscount).toBe(0);
    expect(quote.appliedDiscounts).toHaveLength(0);
  });

  it("fails atomically with 409 when a coupon hits maxUses concurrently inside recordRedemptions", async () => {
    mockDb.coupon.findUnique.mockResolvedValueOnce({
      id: "cp-race",
      code: "ONCE",
      maxUses: 1,
      usedCount: 0,
      promotionId: "pr-race",
      promotion: { id: "pr-race", totalUsageLimit: null, usageCount: 0 },
    });
    mockDb.coupon.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      PromotionService.recordRedemptions("ord-1", "cust-1", [
        { id: "pr-race", code: "ONCE", discountAmount: 100 },
      ]),
    ).rejects.toMatchObject({ statusCode: 409, code: "COUPON_DEPLETED" });
  });

  it("keeps storefront-catalog effective selling price aligned with checkout effectiveVariantPrice", () => {
    const projected = storefrontProduct({
      id: "p1",
      slug: "test-perfume",
      nameEn: "Test Perfume",
      nameAr: "عطر تجريبي",
      descriptionEn: "",
      descriptionAr: "",
      brand: { id: "b1", name: "Brand", slug: "brand", type: "NICHE" },
      concentration: "EAU_DE_PARFUM",
      gender: "UNISEX",
      images: [],
      variants: [
        {
          id: "v1",
          sku: "SKU-1",
          sizeLabelEn: "100ml",
          sizeLabelAr: "100 مل",
          price: 1000,
          compareAtPrice: 1200,
          discountPrice: 1100, // Greater than price (1000) -> checkout ignores it
          inventory: { sealedQuantity: 5, reservedQuantity: 0 },
          isDefault: true,
          isSampleVial: false,
        },
      ],
      notes: [],
      tags: [],
      scentProfiles: [],
    });

    // Must NOT display 1100 when checkout charges 1000
    expect(projected.variants[0]?.price).toBe(1000);
    expect(projected.variants[0]?.compareAtPrice).toBe(1200);
  });

  it("releases coupon, promotion, and voucher redemptions idempotently on cancellation/expiry", async () => {
    mockDb.businessEvent.findFirst.mockResolvedValueOnce(null);
    mockDb.promotionRedemption.findMany.mockResolvedValueOnce([
      { id: "r1", promotionId: "pr-1", couponId: "cp-1" },
    ]);
    mockDb.voucherRedemption.findMany.mockResolvedValueOnce([
      { id: "vr-1", voucherId: "v-1" },
    ]);

    const first = await PromotionService.releaseOrderRedemptions("ord-cancel-1");
    expect(first).toEqual({ releasedCount: 2, alreadyReleased: false });
    expect(mockDb.coupon.updateMany).toHaveBeenCalledWith({
      where: { id: "cp-1", usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
    expect(mockDb.promotion.updateMany).toHaveBeenCalledWith({
      where: { id: "pr-1", usageCount: { gt: 0 } },
      data: { usageCount: { decrement: 1 } },
    });
    expect(mockDb.promotionRedemption.deleteMany).toHaveBeenCalledWith({ where: { orderId: "ord-cancel-1" } });
    expect(mockDb.voucherRedemption.deleteMany).toHaveBeenCalledWith({ where: { orderId: "ord-cancel-1" } });
    expect(mockDb.businessEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventName: "ORDER_PROMOTIONS_RELEASED",
          aggregateId: "ord-cancel-1",
        }),
      }),
    );

    // Second invocation is a safe no-op
    mockDb.businessEvent.findFirst.mockResolvedValueOnce({ id: "evt-existing" });
    const second = await PromotionService.releaseOrderRedemptions("ord-cancel-1");
    expect(second).toEqual({ releasedCount: 0, alreadyReleased: true });
    expect(mockDb.coupon.updateMany).toHaveBeenCalledTimes(1);
  });

  it("includes automatic promotion discount and free shipping in CartService totals", async () => {
    mockDb.promotion.findMany.mockResolvedValueOnce([
      {
        id: "pr-auto-cart",
        nameEn: "10% Off + Auto",
        type: "PERCENTAGE",
        value: 10,
        isAutomatic: true,
        isActive: true,
        stackable: true,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
      {
        id: "pr-auto-fs",
        nameEn: "Free Delivery",
        type: "FREE_SHIPPING",
        value: 0,
        isAutomatic: true,
        isActive: true,
        stackable: false,
        totalUsageLimit: null,
        usageCount: 0,
        customerUsageLimit: null,
        firstOrderOnly: false,
        minOrderAmount: null,
        maxDiscountAmount: null,
        applicableProductIds: [],
        applicableBrandIds: [],
        excludedProductIds: [],
      },
    ]);

    const totals = await CartService.calculateCartTotalsWithPromotions({
      id: "cart-1",
      createdAt: new Date(),
      updatedAt: new Date(),
      items: [
        {
          id: "ci-1",
          variantId: "v1",
          quantity: 1,
          variant: {
            price: 300,
            discountPrice: null,
            productId: "p1",
            product: { brandId: "b1" },
          },
        },
      ],
    });

    expect(totals.subtotal).toBe(300);
    expect(totals.discountTotal).toBe(30);
    expect(totals.freeShippingQualified).toBe(true);
    expect(totals.shippingTotal).toBe(0);
    expect(totals.grandTotal).toBe(270);
    expect(totals.taxTotal).toBe(12.86);
  });
});
