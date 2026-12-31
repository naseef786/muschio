import { prisma } from "../prisma";
import { DeliveryService } from "./delivery.service";
import { DeliveryRequestSchema } from "@muschio/types";
import { ApiError } from "../middleware/error-handler";
import { CheckoutPayload } from "@muschio/types";
import { OrderStatus, PaymentMethodType, PaymentStatus, Prisma } from "@prisma/client";
import { randomInt } from "node:crypto";
import { InventoryService } from "./inventory.service";
import { LoyaltyService } from "./loyalty.service";
import { PromotionService } from "./promotion.service";
import { PaymentService } from "./payment.service";

export function effectiveVariantPrice(variant: {
  price: Prisma.Decimal;
  discountPrice?: Prisma.Decimal | null;
}) {
  return variant.discountPrice &&
    variant.discountPrice.greaterThan(0) &&
    variant.discountPrice.lessThan(variant.price)
    ? variant.discountPrice
    : variant.price;
}

export function checkoutCartWhere(
  cartId: string,
  sessionId: string,
  customerId?: string | null,
): Prisma.CartWhereInput {
  return {
    id: cartId,
    OR: [
      { guestSessionId: sessionId },
      ...(customerId ? [{ customerId }] : []),
    ],
  };
}

type TimelineBusinessEvent = {
  id: string;
  eventName: string;
  payload: unknown;
  createdAt: Date | string;
};

import { buildOrderMilestones } from "./order-milestones";

export function visibleOrderUpdates(
  businessEvents: TimelineBusinessEvent[],
  isAdmin = false,
) {
  const result = buildOrderMilestones({
    order: { id: "temp", orderNumber: "", status: "PENDING" },
    businessEvents,
    isAdmin,
  });
  return result.events.filter((e) => e.milestoneKey !== "PLACED");
}

export class CheckoutService {
  static async processCheckout(
    payload: CheckoutPayload,
    sessionId: string,
    customerId?: string,
  ) {
    const {
      cartId,
      shippingAddress,
      currency = "AED",
      customerNotes,
      loyaltyCreditsRedeemed = 0,
      couponCode,
    } = payload;

    // The authenticated identity is authoritative. Never trust a customerId
    // supplied by a guest request body.
    const effectiveCustomerId = customerId;

    if (currency !== "AED") {
      throw new ApiError(
        400,
        "UNSUPPORTED_CURRENCY",
        "Checkout currently supports AED only",
      );
    }

    if (loyaltyCreditsRedeemed > 0 && !effectiveCustomerId) {
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Muschio Privilege sign-in is required to redeem loyalty credits",
      );
    }

    if (!shippingAddress) {
      throw new ApiError(
        400,
        "INVALID_SHIPPING_ADDRESS",
        "Shipping address is required for checkout",
      );
    }

    const rawPaymentMethod = payload.paymentMethod as string | undefined;
    const normalizedPaymentMethod: PaymentMethodType =
      rawPaymentMethod === "CASH_ON_DELIVERY" || rawPaymentMethod === "COD"
        ? PaymentMethodType.CASH_ON_DELIVERY
        : rawPaymentMethod === "APPLE_PAY"
          ? PaymentMethodType.APPLE_PAY
          : rawPaymentMethod === "GOOGLE_PAY"
            ? PaymentMethodType.GOOGLE_PAY
            : rawPaymentMethod === "TABBY"
              ? PaymentMethodType.TABBY
              : rawPaymentMethod === "TAMARA"
                ? PaymentMethodType.TAMARA
                : PaymentMethodType.CREDIT_CARD;

    const paymentAvailability = await PaymentService.assertMethodAvailableAsync(
      normalizedPaymentMethod,
      {
        country: shippingAddress.country,
        stateOrEmirate: shippingAddress.stateOrEmirate,
        deliveryServiceId: payload.deliveryServiceId,
      },
    );

    if (!payload.deliveryServiceId && shippingAddress.country !== "AE") {
      throw new ApiError(
        400,
        "DELIVERY_UNAVAILABLE",
        "Configure delivery for this destination before checkout",
      );
    }

    const loyaltyConfig = loyaltyCreditsRedeemed > 0
      ? await LoyaltyService.getProgramConfig().catch(() => null)
      : null;

    return prisma.$transaction(async (tx) => {
      await LoyaltyService.releaseExpiredReservations(tx);
      // 0. Verify and sanitize customer ID (never accept guest-* session as a database foreign key)
      let verifiedCustomerId: string | null = null;
      if (effectiveCustomerId && !effectiveCustomerId.startsWith("guest-")) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(effectiveCustomerId);
        if (isUuid) {
          const existingCust = await tx.customer.findUnique({
            where: { id: effectiveCustomerId },
            select: { id: true, loyaltyPoints: true },
          });
          if (existingCust) {
            verifiedCustomerId = existingCust.id;
          }
        }
      }

      const ownedCart = await tx.cart.findFirst({
        where: checkoutCartWhere(cartId, sessionId, verifiedCustomerId),
        select: { id: true },
      });

      if (!ownedCart) {
        throw new ApiError(400, "EMPTY_CART", "Cart is empty or not found");
      }

      await tx.$queryRaw`SELECT id FROM "Cart" WHERE id = ${ownedCart.id} FOR UPDATE`;
      const cart = await tx.cart.findUnique({
        where: { id: ownedCart.id },
        include: {
          items: {
            include: {
              variant: {
                include: {
                  product: { include: { brand: true } },
                  inventory: true,
                },
              },
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new ApiError(400, "EMPTY_CART", "Cart is empty or not found");
      }

      // 1. Revalidate price & inventory server-side
      let subtotal = new Prisma.Decimal(0);
      const itemsToReserve: Array<{ variantId: string; quantity: number }> = [];

      for (const item of cart.items) {
        if (
          !item.variant.product.isPublished ||
          item.variant.isSampleVial ||
          item.quantity < 1 ||
          item.quantity > 99
        ) {
          throw new ApiError(
            409,
            "VARIANT_UNAVAILABLE",
            "An item in your bag is unavailable",
          );
        }
        const effectivePrice = effectiveVariantPrice(item.variant);
        subtotal = subtotal.plus(effectivePrice.times(item.quantity));
        itemsToReserve.push({
          variantId: item.variantId,
          quantity: item.quantity,
        });
      }

      const deliveryInput = DeliveryRequestSchema.parse({
        country: shippingAddress.country,
        subtotal: subtotal.toNumber(),
        currency,
      });
      const deliveryQuote = await DeliveryService.quote(deliveryInput);
      if (!deliveryQuote.enabled || deliveryQuote.services.length === 0) {
        throw new ApiError(
          409,
          "DELIVERY_UNAVAILABLE",
          "Delivery is not currently configured for this address",
        );
      }
      const deliveryService = payload.deliveryServiceId
        ? deliveryQuote.services.find((service) => service.id === payload.deliveryServiceId)
        : deliveryQuote.services[0];
      if (!deliveryService) {
        throw new ApiError(409, "DELIVERY_UNAVAILABLE", "Selected delivery service is unavailable");
      }
      const shippingAmount = deliveryService.feeFils / 100;

      // Loyalty redemption is held against the order and only deducted after
      // verified payment. Active holds are included to prevent concurrent
      // checkouts from spending the same balance twice.
      let discountAmount = new Prisma.Decimal(0);
      let loyaltyReservationPoints = 0;
      if (loyaltyCreditsRedeemed > 0) {
        if (!verifiedCustomerId) {
          throw new ApiError(
            401,
            "UNAUTHORIZED",
            "Muschio Privilege sign-in is required to redeem loyalty credits",
          );
        }

        await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${verifiedCustomerId} FOR UPDATE`;
        const customer = await tx.customer.findUnique({
          where: { id: verifiedCustomerId },
          select: { loyaltyPoints: true },
        });

        if (!customer) {
          throw new ApiError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
        }

        const config = loyaltyConfig || await LoyaltyService.getProgramConfig();
        if (!config.isEnabled) {
          throw new ApiError(409, "LOYALTY_DISABLED", "Loyalty redemption is currently unavailable");
        }
        const rate = Math.max(1, config.pointsRedemptionRate || 10);
        const activeHolds = await tx.loyaltyReservation.aggregate({
          where: {
            customerId: verifiedCustomerId,
            status: "HELD",
            expiresAt: { gt: new Date() },
          },
          _sum: { points: true },
        });
        const heldPoints = activeHolds._sum.points || 0;
        const availableCredits = Math.floor(Math.max(0, customer.loyaltyPoints - heldPoints) / rate);
        if (availableCredits <= 0) {
          throw new ApiError(
            400,
            "INSUFFICIENT_LOYALTY_POINTS",
            "No loyalty credits available to redeem",
          );
        }

        let maxApplicableDiscount = Math.min(
          loyaltyCreditsRedeemed,
          availableCredits,
          subtotal.toNumber(),
        );

        if (config.maxRedemptionAedPerOrder) {
          maxApplicableDiscount = Math.min(maxApplicableDiscount, Number(config.maxRedemptionAedPerOrder));
        }

        loyaltyReservationPoints = Math.floor(maxApplicableDiscount * rate);
        if (loyaltyReservationPoints < Math.max(1, config.minRedemptionPoints || 0)) {
          throw new ApiError(400, "MINIMUM_LOYALTY_REDEMPTION", "The requested loyalty redemption is below the configured minimum");
        }
        discountAmount = new Prisma.Decimal(loyaltyReservationPoints)
          .dividedBy(rate)
          .toDecimalPlaces(2);
      }

      // Centralized Promotion Engine Evaluation
      const cartItemsForPromo = cart.items.map((it) => ({
        variantId: it.variantId,
        productId: it.variant.productId,
        brandId: (it.variant.product as any).brandId,
        price: effectiveVariantPrice(it.variant).toNumber(),
        quantity: it.quantity,
      }));

      const promoEval = await PromotionService.evaluateCartPromotions(
        cartItemsForPromo,
        subtotal.minus(discountAmount).toNumber(),
        verifiedCustomerId || undefined,
        couponCode,
      );

      let appliedPromotionsToRecord: any[] = [];
      if (promoEval.totalDiscount > 0) {
        discountAmount = discountAmount.plus(promoEval.totalDiscount);
      }
      if (discountAmount.greaterThan(subtotal)) {
        discountAmount = subtotal;
      }
      discountAmount = discountAmount.toDecimalPlaces(2);
      if (Array.isArray(promoEval.appliedDiscounts) && promoEval.appliedDiscounts.length > 0) {
        appliedPromotionsToRecord = promoEval.appliedDiscounts;
      }
      const effectiveShippingAmount = promoEval.freeShippingQualified ? 0 : shippingAmount;

      // Dynamic GCC Country VAT: 15% for Saudi Arabia (ZATCA), 5% for UAE/BH/OM, 0% for KW/QA
      const destinationCountry = (shippingAddress.country || "AE").toUpperCase();
      let vatRate = 0.05;
      if (destinationCountry === "SA" || destinationCountry === "KSA") {
        vatRate = 0.15;
      } else if (destinationCountry === "KW" || destinationCountry === "QA") {
        vatRate = 0.0;
      } else if (destinationCountry === "BH" || destinationCountry === "OM" || destinationCountry === "AE") {
        vatRate = 0.05;
      }

      const taxableBase = subtotal.minus(discountAmount);
      const taxAmount = taxableBase.greaterThan(0) && vatRate > 0
        ? taxableBase.minus(taxableBase.dividedBy(1 + vatRate)).toDecimalPlaces(2)
        : new Prisma.Decimal(0);

      let codServiceFee = new Prisma.Decimal(0);
      if (normalizedPaymentMethod === PaymentMethodType.CASH_ON_DELIVERY) {
        const netOrderValue = Math.max(0, taxableBase.toNumber());
        const { minOrderAed, maxOrderAed, serviceChargeAed } = paymentAvailability.codRules;
        if (minOrderAed !== null && netOrderValue < minOrderAed) {
          throw new ApiError(
            400,
            "COD_MINIMUM_NOT_MET",
            `Cash on Delivery requires a minimum order of AED ${minOrderAed}.`,
          );
        }
        if (maxOrderAed !== null && netOrderValue > maxOrderAed) {
          throw new ApiError(
            400,
            "COD_MAXIMUM_EXCEEDED",
            `Cash on Delivery is limited to orders up to AED ${maxOrderAed}.`,
          );
        }
        if (serviceChargeAed > 0) {
          codServiceFee = new Prisma.Decimal(serviceChargeAed).toDecimalPlaces(2);
        }
      }

      const totalAmount = Prisma.Decimal.max(
        0,
        subtotal
          .plus(effectiveShippingAmount)
          .plus(codServiceFee)
          .minus(discountAmount),
      ).toDecimalPlaces(2);

      // Generate Short & Pro Luxury Order Reference: MSC-YYYY-XXXXXX (e.g. MSC-2026-849201)
      const year = new Date().getFullYear();
      let orderNumber = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        const token = randomInt(100000, 1000000); // 6 cryptographically secure digits
        const candidate = `MSC-${year}-${token}`;
        const existing = await tx.order.findUnique({
          where: { orderNumber: candidate },
          select: { id: true },
        });
        if (!existing) {
          orderNumber = candidate;
          break;
        }
      }
      if (!orderNumber) {
        orderNumber = `MSC-${year}-${randomInt(100000, 1000000)}`;
      }

      // 2. Create Address record (check if already saved to profile to prevent duplicate rows)
      let shouldLinkAddressToCustomer = false;

      if (payload.saveAddressToProfile && verifiedCustomerId) {
        const normStreet = (shippingAddress.addressLine1 || "").trim().toLowerCase();
        const normCity = (shippingAddress.city || "").trim().toLowerCase();
        const normCountry = (shippingAddress.country || "AE").trim().toUpperCase();

        const existingAddresses = await tx.address.findMany({
          where: { customerId: verifiedCustomerId },
          select: { streetAddress: true, city: true, countryCode: true },
        });

        const alreadyExists = existingAddresses.some(
          (addr) =>
            addr.streetAddress.trim().toLowerCase() === normStreet &&
            addr.city.trim().toLowerCase() === normCity &&
            addr.countryCode.trim().toUpperCase() === normCountry,
        );

        shouldLinkAddressToCustomer = !alreadyExists;
      }

      const address = await tx.address.create({
        data: {
          customerId: shouldLinkAddressToCustomer ? verifiedCustomerId : null,
          fullName: shippingAddress.fullName,
          phone: shippingAddress.phone,
          streetAddress: shippingAddress.addressLine1 || "Dubai",
          apartment: shippingAddress.addressLine2,
          city: shippingAddress.city,
          emirateState: shippingAddress.stateOrEmirate,
          countryCode: shippingAddress.country || "AE",
          postalCode: shippingAddress.postalCode,
        },
      });

      // 3. Create Order (PENDING for COD, PAYMENT_PENDING for online card payments)
      const isCod = normalizedPaymentMethod === PaymentMethodType.CASH_ON_DELIVERY;
      const initialStatus = isCod ? OrderStatus.PENDING : OrderStatus.PAYMENT_PENDING;

      const order = await tx.order.create({
        data: {
          orderNumber,
          guestEmail: shippingAddress.email,
          customerId: verifiedCustomerId || null,
          status: initialStatus,
          currency,
          subtotal,
          discountAmount,
          taxAmount,
          shippingAmount: effectiveShippingAmount,
          totalAmount,
          shippingAddressId: address.id,
          customerNotes,
          items: {
            create: cart.items.map((item) => {
              const unitPrice = effectiveVariantPrice(item.variant);
              return {
                variantId: item.variantId,
                productNameEn: item.variant.product.nameEn,
                productNameAr: item.variant.product.nameAr,
                brandName: item.variant.product.brand.name,
                sizeLabel: item.variant.sizeLabelEn,
                sku: item.variant.sku,
                unitPrice,
                quantity: item.quantity,
                totalPrice: unitPrice.times(item.quantity),
              };
            }),
          },
        },
        include: {
          items: true,
          shippingAddress: true,
          payments: true,
        },
      });

      if (loyaltyReservationPoints > 0 && verifiedCustomerId) {
        await tx.loyaltyReservation.create({
          data: {
            customerId: verifiedCustomerId,
            orderId: order.id,
            points: loyaltyReservationPoints,
            expiresAt: new Date(Date.now() + 35 * 60 * 1000),
          },
        });
      }

      // 3b. Create initial Payment record in DB (Guarantees every order has an immutable payment ledger entry)
      const isTabby = normalizedPaymentMethod === PaymentMethodType.TABBY;
      const isTamara = normalizedPaymentMethod === PaymentMethodType.TAMARA;
      const initialProvider = normalizedPaymentMethod;

      const initialPaymentStatus = PaymentStatus.INITIATED;

      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          provider: initialProvider,
          status: initialPaymentStatus,
          amount: totalAmount,
          currency,
          gatewayReference: isCod ? `cod_${order.orderNumber}` : isTabby ? `tabby_${order.orderNumber}` : isTamara ? `tamara_${order.orderNumber}` : null,
        },
      });

      (order as any).payments = [payment];

      // A COD order is an accepted commercial order, so its held loyalty
      // redemption can be committed immediately. Prepaid orders remain held
      // until Stripe confirms capture.
      if (isCod && loyaltyReservationPoints > 0) {
        await LoyaltyService.commitOrderRedemption(order.id, tx);
      }

      // 3c. Record Promotion & Coupon Redemptions if applied
      if (appliedPromotionsToRecord && appliedPromotionsToRecord.length > 0) {
        await PromotionService.recordRedemptions(
          order.id,
          verifiedCustomerId || null,
          appliedPromotionsToRecord,
          tx,
        );
      }

      // 3c-bis. Immutable Pricing & Discount Snapshot (survives later promo/coupon edits or deletions)
      const loyaltyDiscountAmount =
        loyaltyReservationPoints > 0
          ? Number(
              new Prisma.Decimal(loyaltyReservationPoints)
                .dividedBy(Math.max(1, (loyaltyConfig?.pointsRedemptionRate || 10)))
                .toDecimalPlaces(2),
            )
          : 0;
      const snapshotDiscounts = [
        ...appliedPromotionsToRecord.map((d: any) => ({
          code: d.code ? String(d.code).trim().toUpperCase() : null,
          nameEn: d.nameEn ? String(d.nameEn).trim() : null,
          nameAr: d.nameAr ? String(d.nameAr).trim() : null,
          type: d.type ? String(d.type).trim().toUpperCase() : null,
          discountAmount: Number(d.discountAmount || 0),
        })),
        ...(loyaltyDiscountAmount > 0
          ? [
              {
                code: null,
                nameEn: "Muschio Privilege Rewards",
                nameAr: "مكافآت مسكيو",
                type: "LOYALTY",
                discountAmount: loyaltyDiscountAmount,
              },
            ]
          : []),
      ];
      const primarySnapshotDiscount = snapshotDiscounts[0] || null;
      const itemSnapshots = cart.items.map((item) => {
        const unitPrice = effectiveVariantPrice(item.variant);
        const listPrice = item.variant.price;
        const compareAt = item.variant.compareAtPrice;
        const originalCandidate =
          compareAt && compareAt.greaterThan(unitPrice)
            ? compareAt
            : listPrice.greaterThan(unitPrice)
              ? listPrice
              : null;
        return {
          variantId: item.variantId,
          sku: item.variant.sku,
          quantity: item.quantity,
          unitPrice: unitPrice.toFixed(2),
          totalPrice: unitPrice.times(item.quantity).toFixed(2),
          originalUnitPrice: originalCandidate ? originalCandidate.toFixed(2) : null,
          originalTotalPrice: originalCandidate
            ? originalCandidate.times(item.quantity).toFixed(2)
            : null,
        };
      });

      if ((tx as any).businessEvent?.create) {
        await tx.businessEvent.create({
          data: {
            eventName: "ORDER_PRICING_SNAPSHOT",
            aggregateType: "ORDER",
            aggregateId: order.id,
            payload: {
              orderNumber: order.orderNumber,
              currency,
              subtotal: subtotal.toFixed(2),
              discountCode: primarySnapshotDiscount?.code || null,
              discountLabelEn: primarySnapshotDiscount?.nameEn || null,
              discountLabelAr: primarySnapshotDiscount?.nameAr || null,
              discountType: primarySnapshotDiscount?.type || null,
              discountAmount: discountAmount.toFixed(2),
              appliedDiscounts: snapshotDiscounts,
              shippingAmount: Number(effectiveShippingAmount).toFixed(2),
              codFeeAmount: codServiceFee.toFixed(2),
              taxRatePercent: Number((vatRate * 100).toFixed(2)),
              taxInclusive: true,
              taxAmount: taxAmount.toFixed(2),
              totalAmount: totalAmount.toFixed(2),
              items: itemSnapshots,
            } as Prisma.InputJsonValue,
          },
        });
      }

      // 3d. Dynamic Discovery Set Voucher Creation (configurable via Promotion Engine)
      const hasDiscoverySet = cart.items.some(
        (item) =>
          item.variant.product.nameEn.toLowerCase().includes("discovery") ||
          item.variant.product.nameAr.includes("استكشاف") ||
          item.variant.product.slug?.toLowerCase().includes("discovery"),
      );

      if (hasDiscoverySet) {
        // Query if an active discovery promotion campaign overrides the voucher value
        const discPromo = await tx.promotion.findFirst({
          where: {
            isActive: true,
            OR: [
              { nameEn: { contains: "Discovery", mode: "insensitive" } },
              { descriptionEn: { contains: "Discovery", mode: "insensitive" } },
            ],
          },
        });
        // A voucher is issued only when an administrator has configured an
        // active Discovery promotion. There is intentionally no storefront
        // fallback amount for this business-controlled benefit.
        if (!discPromo) {
          console.info("No active Discovery promotion configured; no voucher issued");
        } else {
          const discValue = Number(discPromo.value);
          const discCode = `MSC-DISC-${randomInt(10000, 99999)}`;

          await tx.voucher.create({
          data: {
            code: discCode,
            discountAmount: new Prisma.Decimal(discValue),
            currency: "AED",
            isDiscoveryVoucher: true,
            expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
          },
          });

          await tx.businessEvent.create({
          data: {
            eventName: "DISCOVERY_VOUCHER_ISSUED",
            aggregateType: "Order",
            aggregateId: order.id,
            payload: {
              voucherCode: discCode,
              discountAmount: discValue,
              customerEmail: shippingAddress.email,
              orderNumber,
            },
          },
          });
        }
      }

      // 4. Reserve inventory for 35 minutes
      await InventoryService.reserveInventory(
        {
          items: itemsToReserve,
          sessionId: cart.guestSessionId || undefined,
          orderId: order.id,
          durationMinutes: 35,
        },
        tx,
      );

      // 6. Clear cart items
      await tx.cartItem.deleteMany({
        where: { cartId: cart.id },
      });

      return order;
    }, { maxWait: 15000, timeout: 30000 });
  }

  static async getOrderById(orderId: string) {
    return prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        shippingAddress: true,
        payments: true,
      },
    });
  }

  static async getSessionOrders(
    sessionId: string,
    customerId?: string,
    authorizedOrderIds: string[] = [],
  ) {
    const reservations = await prisma.inventoryReservation.findMany({
      where: { sessionId, orderId: { not: null } },
      distinct: ["orderId"],
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { orderId: true },
    });

    const reservedOrderIds = reservations.flatMap((res) =>
      res.orderId ? [res.orderId] : [],
    );
    const mergedOrderIds = Array.from(new Set([...reservedOrderIds, ...authorizedOrderIds]));

    if (mergedOrderIds.length === 0 && !customerId) {
      return [];
    }

    return prisma.order.findMany({
      where: {
        OR: [
          ...(mergedOrderIds.length > 0 ? [{ id: { in: mergedOrderIds } }] : []),
          ...(customerId ? [{ customerId }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        shippingAddress: true,
        payments: { orderBy: { createdAt: "desc" } },
        fulfillments: { include: { shipments: true } },
      },
    });
  }

  static async getOrderByNumber(orderNumber: string) {
    const clean = orderNumber.trim();
    const upper = clean.toUpperCase();
    return prisma.order.findFirst({
      where: {
        OR: [
          { orderNumber: clean },
          { orderNumber: upper },
          { id: clean },
          ...(upper.startsWith("MSC-") ? [] : [{ orderNumber: `MSC-${new Date().getFullYear()}-${upper}` }]),
          ...(clean.length >= 6 ? [{ orderNumber: { endsWith: clean } }] : []),
        ],
      },
      include: {
        items: true,
        shippingAddress: true,
        payments: true,
      },
    });
  }

  static async enrichOrderForStorefront(
    order: any,
    opts?: { isAdmin?: boolean; accessMode?: string },
  ) {
    if (!order) return null;
    const { storefrontOrder } = await import("./storefront-order.js");
    const { ReturnsService } = await import("./returns.service.js");
    const { DeliveryService } = await import("./delivery.service.js");

    const [businessEvents, redemptions, outboxJobs, delSettings] = await Promise.all([
      (prisma as any).businessEvent?.findMany
        ? prisma.businessEvent
            .findMany({
              where: { aggregateType: "ORDER", aggregateId: order.id },
              orderBy: { createdAt: "asc" },
            })
            .catch(() => [])
        : Promise.resolve([]),
      (prisma as any).promotionRedemption?.findMany
        ? prisma.promotionRedemption
            .findMany({
              where: { orderId: order.id },
              include: { promotion: true, coupon: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
      (prisma as any).notificationOutbox?.findMany
        ? prisma.notificationOutbox
            .findMany({
              where: { orderId: order.id, channel: "EMAIL" },
              orderBy: { createdAt: "desc" },
              take: 5,
            })
            .catch(() => [])
        : Promise.resolve([]),
      DeliveryService.getSettings().catch(() => null),
    ]);

    const returnRequestsWithMeta = opts?.isAdmin
      ? await ReturnsService.getReturnRequests()
          .then((all: any[]) => all.filter((r: any) => r.orderId === order.id))
          .catch(() => order.returnRequests || [])
      : await ReturnsService.attachCustomerMetadata(order.returnRequests || []).catch(
          () => order.returnRequests || [],
        );

    const shipment = order.fulfillments?.[0]?.shipments?.[0];
    const trackingNumber = shipment?.trackingNumber || order.trackingNumber || null;

    const { OrderLifecycleService } = await import("./order-lifecycle.service.js");
    const { SettingsService } = await import("./settings.service.js");
    const policy = await SettingsService.getPolicySettings().catch(() => null);
    const milestoneResult = buildOrderMilestones({
      order,
      businessEvents,
      isAdmin: opts?.isAdmin,
    });
    const cancellationEligibility = OrderLifecycleService.getCustomerCancellationEligibility(order, {
      allowGuestCancellationBeforeDispatch: policy?.allowGuestCancellationBeforeDispatch,
    });

    const pricingSnapshotEvent = businessEvents.find(
      (ev: any) => ev.eventName === "ORDER_PRICING_SNAPSHOT",
    );
    const pricingSnapshot =
      pricingSnapshotEvent?.payload && typeof pricingSnapshotEvent.payload === "object"
        ? (pricingSnapshotEvent.payload as any)
        : null;

    const snapshotPromotions = Array.isArray(pricingSnapshot?.appliedDiscounts)
      ? pricingSnapshot.appliedDiscounts.map((d: any) => ({
          code: d.code || null,
          nameEn: d.nameEn || d.labelEn || null,
          nameAr: d.nameAr || d.labelAr || null,
          type: d.type || null,
          discountAmount: Number(d.discountAmount ?? d.amount ?? 0),
        }))
      : null;

    const fallbackPromotions = redemptions.map((r: any) => ({
      code: r.coupon?.code || null,
      nameEn: r.promotion?.nameEn || null,
      nameAr: r.promotion?.nameAr || null,
      type: r.promotion?.type || null,
      discountAmount: Number(r.discountAmount || 0),
    }));

    const appliedPromotions =
      snapshotPromotions && snapshotPromotions.length > 0
        ? snapshotPromotions
        : fallbackPromotions;

    const snapshotItemMap = new Map<string, any>();
    if (Array.isArray(pricingSnapshot?.items)) {
      for (const si of pricingSnapshot.items) {
        if (si?.variantId) snapshotItemMap.set(String(si.variantId), si);
        if (si?.sku) snapshotItemMap.set(`sku:${si.sku}`, si);
      }
    }

    const latestOrderEmailJob =
      outboxJobs.find((j) => j.eventType === "PAYMENT_CONFIRMED" || j.eventType === "ORDER_PLACED") ||
      outboxJobs[0] ||
      null;

    const notificationStatus = latestOrderEmailJob
      ? {
          state: latestOrderEmailJob.state,
          eventType: latestOrderEmailJob.eventType,
          recipientEmail: latestOrderEmailJob.recipientEmail,
          updatedAt: latestOrderEmailJob.updatedAt ? new Date(latestOrderEmailJob.updatedAt).toISOString() : null,
          detail: latestOrderEmailJob.lastError || null,
        }
      : {
          state: "NOT_QUEUED" as const,
          eventType: null,
          recipientEmail: order.guestEmail || order.customer?.email || null,
          updatedAt: null,
          detail: null,
        };

    const shippingCountry = order.shippingAddress?.countryCode || "AE";
    const matchingDeliveryRule = delSettings?.enabled
      ? (delSettings.rules || []).find((r: any) => r.country === shippingCountry) || delSettings.rules?.[0]
      : null;

    const estimatedDelivery =
      shipment?.estimatedDelivery
        ? new Date(shipment.estimatedDelivery).toISOString()
        : matchingDeliveryRule
        ? new Date(
            new Date(order.createdAt).getTime() +
              matchingDeliveryRule.maxBusinessDays * 24 * 60 * 60 * 1000,
          ).toISOString()
        : null;

    const base = storefrontOrder({
      ...order,
      returnRequests: returnRequestsWithMeta,
      appliedPromotions,
      discountCode: pricingSnapshot?.discountCode ?? appliedPromotions[0]?.code ?? null,
      discountLabelEn: pricingSnapshot?.discountLabelEn ?? appliedPromotions[0]?.nameEn ?? null,
      discountLabelAr: pricingSnapshot?.discountLabelAr ?? appliedPromotions[0]?.nameAr ?? null,
      discountType: pricingSnapshot?.discountType ?? appliedPromotions[0]?.type ?? null,
      taxRatePercent: pricingSnapshot?.taxRatePercent ?? null,
      taxInclusive: pricingSnapshot?.taxInclusive ?? true,
      notificationStatus,
      accessMode: opts?.accessMode,
    });

    const safePayments = opts?.isAdmin
      ? order.payments
      : (order.payments || []).map((payment: any) => ({
          id: payment.id,
          provider: payment.provider,
          status: payment.status,
          amount: Number(payment.amount),
          currency: payment.currency,
          gatewayReference: payment.gatewayReference,
        }));

    return {
      ...base,
      payments: safePayments,
      items: (order.items || []).map((item: any) => {
        const snap =
          snapshotItemMap.get(String(item.variantId || "")) ||
          snapshotItemMap.get(`sku:${item.sku || ""}`) ||
          null;
        const unitPriceNum = Number(
          item.unitPrice || (item.totalPrice ? Number(item.totalPrice) / (item.quantity || 1) : 0),
        );
        const origUnitRaw = snap?.originalUnitPrice != null ? Number(snap.originalUnitPrice) : null;
        const origTotalRaw = snap?.originalTotalPrice != null ? Number(snap.originalTotalPrice) : null;
        const hasItemDiscount = origUnitRaw !== null && Number.isFinite(origUnitRaw) && origUnitRaw > unitPriceNum;
        return {
          id: item.id,
          productNameEn: item.productNameEn,
          productNameAr: item.productNameAr,
          brandName: item.brandName || item.variant?.product?.brand?.name || "Muschio",
          sizeLabel: item.sizeLabel || "Standard Bottle",
          quantity: item.quantity,
          unitPrice: unitPriceNum,
          totalPrice: Number(item.totalPrice),
          originalUnitPrice: hasItemDiscount ? origUnitRaw : null,
          originalTotalPrice: hasItemDiscount
            ? origTotalRaw !== null && Number.isFinite(origTotalRaw)
              ? origTotalRaw
              : Number((origUnitRaw! * Number(item.quantity || 1)).toFixed(2))
            : null,
          image: item.variant?.product?.images?.[0] || "/product-placeholder.svg",
          slug: item.variant?.product?.slug || null,
        };
      }),
      shippingAddress: order.shippingAddress
        ? {
            ...order.shippingAddress,
            country: order.shippingAddress.countryCode || order.shippingAddress.country || "AE",
            stateOrEmirate: order.shippingAddress.emirateState || order.shippingAddress.stateOrEmirate || null,
          }
        : null,
      customerName:
        order.shippingAddress?.fullName ||
        (order.customer ? `${order.customer.firstName || ""} ${order.customer.lastName || ""}`.trim() : null) ||
        null,
      customerEmail: order.guestEmail || order.customer?.email || order.shippingAddress?.email || null,
      customerPhone: order.shippingAddress?.phone || order.customer?.phone || null,
      trackingNumber,
      carrier: shipment?.carrier ? String(shipment.carrier).replace(/_/g, " ") : null,
      estimatedDelivery,
      currentStage: milestoneResult.currentStage,
      stepStates: milestoneResult.stepStates,
      cancellationEligibility,
      events: milestoneResult.events,
    };
  }
}
