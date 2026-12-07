import { createHmac, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prisma, isDatabaseConfigured } from "../src/prisma";
import { CheckoutService } from "../src/services/checkout.service";
import { PaymentService } from "../src/services/payment.service";
import { SettingsService } from "../src/services/settings.service";
import { DeliveryService } from "../src/services/delivery.service";

const TEST_SK = ["sk", "test", "paysettingsfixture01"].join("_");
const TEST_WH = ["whsec", "paysettingsfixture01"].join("_");
const TEST_SETTINGS_AGGREGATE = "payment_settings:local";

function signPayload(rawBody: Buffer, secret = TEST_WH, ts = Math.floor(Date.now() / 1000)) {
  const sig = createHmac("sha256", secret).update(`${ts}.`).update(rawBody).digest("hex");
  return `t=${ts},v1=${sig}`;
}

describe.skipIf(!isDatabaseConfigured)(
  "Admin Payment Settings, Hierarchy Enforcement & COD Settlement",
  { timeout: 90000 },
  () => {
    const runTag = `pay-cfg-${Date.now()}`;
    const createdEventIds: string[] = [];
    const createdOrderIds: string[] = [];
    const createdAddressIds: string[] = [];
    const createdCartIds: string[] = [];
    let brandId = "";
    let productId = "";
    let variantId = "";
    let adminId = "";
    let baselineEvent: { payload: any } | null = null;

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    afterAll(async () => {
      if (createdOrderIds.length > 0) {
        await prisma.stockLedger.deleteMany({ where: { referenceId: { in: createdOrderIds } } }).catch(() => null);
        await prisma.inventoryReservation.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => null);
        await prisma.paymentEvent.deleteMany({ where: { payment: { orderId: { in: createdOrderIds } } } }).catch(() => null);
        await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => null);
        await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => null);
        await prisma.businessEvent.deleteMany({ where: { aggregateId: { in: createdOrderIds } } }).catch(() => null);
        await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => null);
      }
      if (createdAddressIds.length > 0) {
        await prisma.address.deleteMany({ where: { id: { in: createdAddressIds } } }).catch(() => null);
      }
      if (createdCartIds.length > 0) {
        await prisma.cartItem.deleteMany({ where: { cartId: { in: createdCartIds } } }).catch(() => null);
        await prisma.cart.deleteMany({ where: { id: { in: createdCartIds } } }).catch(() => null);
      }
      if (variantId) {
        await prisma.stockLedger.deleteMany({ where: { variantId } }).catch(() => null);
        await prisma.inventory.deleteMany({ where: { variantId } }).catch(() => null);
        await prisma.productVariant.deleteMany({ where: { id: variantId } }).catch(() => null);
      }
      if (productId) await prisma.product.deleteMany({ where: { id: productId } }).catch(() => null);
      if (brandId) await prisma.brand.deleteMany({ where: { id: brandId } }).catch(() => null);
      if (adminId) {
        await prisma.auditLog.deleteMany({ where: { adminUserId: adminId } }).catch(() => null);
        await prisma.adminUser.deleteMany({ where: { id: adminId } }).catch(() => null);
      }
      await prisma.businessEvent.deleteMany({
        where: { aggregateType: "SYSTEM", aggregateId: TEST_SETTINGS_AGGREGATE, id: { in: createdEventIds } },
      }).catch(() => null);
      await prisma.businessEvent.deleteMany({
        where: {
          aggregateType: "SYSTEM",
          aggregateId: TEST_SETTINGS_AGGREGATE,
          payload: { path: ["reason"], string_contains: runTag },
        },
      }).catch(() => null);

      if (baselineEvent?.payload) {
        await prisma.businessEvent.create({
          data: {
            eventName: "PAYMENT_SETTINGS_UPDATED",
            aggregateType: "SYSTEM",
            aggregateId: TEST_SETTINGS_AGGREGATE,
            payload: baselineEvent.payload,
          },
        }).catch(() => null);
      }
      await prisma.$disconnect();
    }, 30000);

    async function ensureFixture() {
      if (variantId) return;
      baselineEvent = await prisma.businessEvent.findFirst({
        where: { aggregateType: "SYSTEM", aggregateId: TEST_SETTINGS_AGGREGATE, eventName: "PAYMENT_SETTINGS_UPDATED" },
        orderBy: { createdAt: "desc" },
        select: { payload: true },
      });

      const admin = await prisma.adminUser.create({
        data: {
          email: `__audit_pay_admin_${runTag}@muschio.local`,
          name: `Pay Audit ${runTag}`,
          passwordHash: "$2a$10$dummyhash0000000000000000000000000000000000000000000",
          role: "SUPER_ADMIN",
          isActive: true,
        },
      });
      adminId = admin.id;

      const brand = await prisma.brand.create({
        data: {
          name: `Pay Audit Maison ${runTag}`,
          slug: `pay-audit-maison-${runTag}`,
          countryOfOrigin: "AE",
          isFeatured: false,
        },
      });
      brandId = brand.id;

      const prod = await prisma.product.create({
        data: {
          brandId: brand.id,
          nameEn: `Oud Pay Fixture ${runTag}`,
          nameAr: "عطر الدفع",
          slug: `oud-pay-${runTag}`,
          descriptionEn: "Fixture fragrance",
          descriptionAr: "عطر",
          concentration: "EXTRAIT_DE_PARFUM",
          gender: "UNISEX",
          isPublished: true,
          images: ["/product-placeholder.svg"],
        },
      });
      productId = prod.id;

      const variant = await prisma.productVariant.create({
        data: {
          productId: prod.id,
          sku: `PAY-${runTag}`,
          volume: "100ml",
          volumeMl: 100,
          sizeLabelEn: "100ml Flacon",
          sizeLabelAr: "100 مل",
          price: 600,
          isDefault: true,
        },
      });
      variantId = variant.id;
      await prisma.inventory.create({ data: { variantId: variant.id, sealedQuantity: 10, reservedQuantity: 0 } });
    }

    it("enforces deployment/credential hierarchy and optimistic concurrency version checks", async () => {
      await ensureFixture();

      // Missing Stripe credentials -> admin stripeEnabled cannot force online payments on
      vi.stubEnv("PAYMENTS_ENABLED", "false");
      vi.stubEnv("STRIPE_SECRET_KEY", "");
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");

      const cur = await SettingsService.getPaymentSettings();
      const updated = await SettingsService.updatePaymentSettings(
        { stripeEnabled: true, cardEnabled: true, applePayEnabled: false, googlePayEnabled: true, codEnabled: true },
        { id: adminId, email: "admin@muschio.local", reason: `test-hierarchy-${runTag}`, expectedVersion: cur.version },
      );

      // Concurrent stale version fails closed with 409
      await expect(
        SettingsService.updatePaymentSettings(
          { codEnabled: false },
          { id: adminId, email: "admin@muschio.local", reason: `stale-${runTag}`, expectedVersion: cur.version },
        ),
      ).rejects.toMatchObject({ statusCode: 409, code: "CONCURRENT_SETTINGS_CONFLICT" });

      const unconfAvail = await PaymentService.getEffectiveAvailability();
      expect(unconfAvail.stripeCredentialsConfigured).toBe(false);
      expect(unconfAvail.effective.CREDIT_CARD).toBe(false);
      expect(unconfAvail.effective.CASH_ON_DELIVERY).toBe(true);

      // With valid Stripe test credentials -> individual switches control effective availability
      vi.stubEnv("PAYMENTS_ENABLED", "true");
      vi.stubEnv("PAYMENT_PROVIDER", "stripe");
      vi.stubEnv("STRIPE_SECRET_KEY", TEST_SK);
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_WH);

      const confAvail = await PaymentService.getEffectiveAvailability();
      expect(confAvail.stripeMode).toBe("TEST");
      expect(confAvail.effective.CREDIT_CARD).toBe(true);
      expect(confAvail.effective.APPLE_PAY).toBe(false);
      expect(confAvail.effective.GOOGLE_PAY).toBe(true);
      expect(confAvail.effective.CASH_ON_DELIVERY).toBe(true);
      expect(updated.version).toBe(cur.version + 1);
    });

    it("blocks disabled COD checkout & enforces COD bounds, then records non-duplicate COD collection", async () => {
      await ensureFixture();
      vi.stubEnv("PAYMENTS_ENABLED", "true");
      vi.stubEnv("PAYMENT_PROVIDER", "stripe");
      vi.stubEnv("STRIPE_SECRET_KEY", TEST_SK);
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_WH);
      vi.spyOn(DeliveryService, "getSettings").mockResolvedValue({
        enabled: true,
        rules: [{ id: "uae-std", country: "AE", name: "UAE Std", nameAr: "الإمارات", feeFils: 0, minBusinessDays: 1, maxBusinessDays: 2 }],
      });

      const cur = await SettingsService.getPaymentSettings();
      await SettingsService.updatePaymentSettings(
        { stripeEnabled: true, cardEnabled: true, codEnabled: false },
        { id: adminId, email: "admin@muschio.local", reason: `disable-cod-${runTag}`, expectedVersion: cur.version },
      );

      const session = `guest-cod-${runTag}`;
      const cart = await prisma.cart.create({ data: { guestSessionId: session } });
      createdCartIds.push(cart.id);
      await prisma.cartItem.create({ data: { cartId: cart.id, variantId, quantity: 1 } });

      // Disabled COD rejected cleanly before reservation
      await expect(
        CheckoutService.processCheckout(
          {
            cartId: cart.id,
            paymentMethod: "CASH_ON_DELIVERY",
            currency: "AED",
            deliveryServiceId: "uae-std",
            shippingAddress: {
              fullName: "Test Buyer",
              phone: "+971501234567",
              email: "naseefac786@gmail.com",
              addressLine1: "Downtown Dubai",
              city: "Dubai",
              stateOrEmirate: "Dubai",
              country: "AE",
            },
          },
          session,
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "PAYMENT_METHOD_DISABLED" });

      // Enable COD with minOrderAed = 1000 -> 600 AED rejected; minOrderAed = 100 -> allowed
      const cur2 = await SettingsService.getPaymentSettings();
      await SettingsService.updatePaymentSettings(
        {
          codEnabled: true,
          codRules: { minOrderAed: 1000, maxOrderAed: 5000, eligibleEmirates: ["Dubai"], serviceChargeAed: 0 },
        },
        { id: adminId, email: "admin@muschio.local", reason: `cod-min-${runTag}`, expectedVersion: cur2.version },
      );

      await expect(
        CheckoutService.processCheckout(
          {
            cartId: cart.id,
            paymentMethod: "CASH_ON_DELIVERY",
            currency: "AED",
            deliveryServiceId: "uae-std",
            shippingAddress: {
              fullName: "Test Buyer",
              phone: "+971501234567",
              email: "naseefac786@gmail.com",
              addressLine1: "Downtown Dubai",
              city: "Dubai",
              stateOrEmirate: "Dubai",
              country: "AE",
            },
          },
          session,
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "COD_MINIMUM_NOT_MET" });

      const cur3 = await SettingsService.getPaymentSettings();
      await SettingsService.updatePaymentSettings(
        { codRules: { minOrderAed: 100, maxOrderAed: 5000, eligibleEmirates: ["Dubai"], serviceChargeAed: 0 } },
        { id: adminId, email: "admin@muschio.local", reason: `cod-ok-${runTag}`, expectedVersion: cur3.version },
      );

      const order = await CheckoutService.processCheckout(
        {
          cartId: cart.id,
          paymentMethod: "CASH_ON_DELIVERY",
          currency: "AED",
          deliveryServiceId: "uae-std",
          shippingAddress: {
            fullName: "Test Buyer",
            phone: "+971501234567",
            email: "naseefac786@gmail.com",
            addressLine1: "Downtown Dubai",
            city: "Dubai",
            stateOrEmirate: "Dubai",
            country: "AE",
          },
        },
        session,
      );
      createdOrderIds.push(order.id);
      if (order.shippingAddressId) createdAddressIds.push(order.shippingAddressId);

      const collected = await PaymentService.recordCodCollection({
        orderId: order.id,
        collectionReference: `POS-${runTag}`,
        actor: { id: adminId, email: "admin@muschio.local" },
      });
      expect(collected.status).toBe("CAPTURED");
      expect(collected.amount).toBe(Number(order.totalAmount));

      // Duplicate COD collection blocked 409
      await expect(
        PaymentService.recordCodCollection({
          orderId: order.id,
          collectionReference: `POS-${runTag}-DUP`,
          actor: { id: adminId, email: "admin@muschio.local" },
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: "ALREADY_COLLECTED" });
    });

    it("keeps refunds working even after admin disables Stripe online checkouts", async () => {
      await ensureFixture();
      vi.stubEnv("PAYMENTS_ENABLED", "true");
      vi.stubEnv("PAYMENT_PROVIDER", "stripe");
      vi.stubEnv("STRIPE_SECRET_KEY", TEST_SK);
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_WH);

      const session = `guest-off-refund-${runTag}`;
      const order = await prisma.order.create({
        data: {
          orderNumber: `MSC-2026-${Math.floor(100000 + Math.random() * 899999)}`,
          guestEmail: "naseefac786@gmail.com",
          status: "PAID",
          currency: "AED",
          subtotal: 600,
          discountAmount: 0,
          taxAmount: 28.57,
          shippingAmount: 0,
          totalAmount: 600,
          shippingAddress: {
            create: {
              fullName: "Refund Fixture",
              phone: "+971501234567",
              streetAddress: "Downtown Dubai",
              city: "Dubai",
              emirateState: "Dubai",
              countryCode: "AE",
            },
          },
          payments: {
            create: {
              provider: "CREDIT_CARD",
              status: "CAPTURED",
              amount: 600,
              currency: "AED",
              gatewayReference: `cs_test_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
              gatewayPaymentIntentId: `pi_test_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
            },
          },
          items: {
            create: {
              variantId,
              productNameEn: "Oud Fixture",
              productNameAr: "عطر",
              brandName: "Maison",
              sizeLabel: "100ml",
              sku: `SKU-${runTag}`,
              unitPrice: 600,
              quantity: 1,
              totalPrice: 600,
            },
          },
        },
      });
      createdOrderIds.push(order.id);
      if (order.shippingAddressId) createdAddressIds.push(order.shippingAddressId);

      // Admin shuts down new Stripe checkouts
      const cur = await SettingsService.getPaymentSettings();
      await SettingsService.updatePaymentSettings(
        { stripeEnabled: false, codEnabled: true },
        { id: adminId, email: "admin@muschio.local", reason: `shutdown-${runTag}`, expectedVersion: cur.version },
      );

      // New checkouts rejected
      await expect(PaymentService.assertMethodAvailableAsync("CREDIT_CARD")).rejects.toMatchObject({
        code: "PAYMENT_METHOD_DISABLED",
      });

      // Historical refund MUST STILL SUCCEED when Stripe HTTP boundary responds
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              id: `re_mock_${randomUUID().slice(0, 8)}`,
              status: "succeeded",
              amount: 60000,
              currency: "aed",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        ),
      );
      const ref = await PaymentService.refundOrder(order.id, "Post-shutdown refund check", {
        actorId: adminId,
      });
      expect(ref.status).toBe("SUCCEEDED");
      expect(ref.amount).toBe(600);
      expect(signPayload(Buffer.from("x"))).toContain("v1=");
    });
  },
);
