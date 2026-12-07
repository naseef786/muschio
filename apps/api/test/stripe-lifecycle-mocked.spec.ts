import { createHmac, randomUUID } from "node:crypto";
import { DEFAULT_PAYMENT_SETTINGS } from "@muschio/types";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, isDatabaseConfigured } from "../src/prisma";
import { CheckoutService } from "../src/services/checkout.service";
import { PaymentService } from "../src/services/payment.service";
import { SettingsService } from "../src/services/settings.service";
import { DeliveryService } from "../src/services/delivery.service";

const TEST_SECRET_KEY = ["sk", "test", "fixturelifecycle01"].join("_");
const TEST_WEBHOOK_SECRET = ["whsec", "fixturelifecycle01"].join("_");

function signStripePayload(
  rawBody: Buffer,
  secret = TEST_WEBHOOK_SECRET,
  ts = Math.floor(Date.now() / 1000),
) {
  const sig = createHmac("sha256", secret).update(`${ts}.`).update(rawBody).digest("hex");
  return `t=${ts},v1=${sig}`;
}

describe.skipIf(!isDatabaseConfigured)(
  "Stripe Integration Lifecycle (Mocked Stripe HTTPS Boundary)",
  { timeout: 90000 },
  () => {
    const runTag = `stripe-mock-${Date.now()}`;
    const createdOrderIds: string[] = [];
    const createdAddressIds: string[] = [];
    const createdCartIds: string[] = [];
    const createdEventIds: string[] = [];
    let brandId = "";
    let productId = "";
    let variantId = "";
    let warehouseId = "";
    let createdOwnWarehouse = false;

    beforeEach(() => {
      vi.spyOn(SettingsService, "getPaymentSettings").mockResolvedValue(DEFAULT_PAYMENT_SETTINGS);
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    afterAll(async () => {
      if (createdEventIds.length > 0) {
        await prisma.webhookEvent.deleteMany({ where: { eventId: { in: createdEventIds } } }).catch(() => null);
      }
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
      if (productId) {
        await prisma.product.deleteMany({ where: { id: productId } }).catch(() => null);
      }
      if (brandId) {
        await prisma.brand.deleteMany({ where: { id: brandId } }).catch(() => null);
      }
      if (createdOwnWarehouse && warehouseId) {
        await prisma.warehouse.deleteMany({ where: { id: warehouseId } }).catch(() => null);
      }
      await prisma.$disconnect();
    }, 30000);

    async function ensureFixture() {
      if (variantId) return;
      const brand = await prisma.brand.create({
        data: {
          name: `Audit Stripe Maison ${runTag}`,
          slug: `audit-stripe-maison-${runTag}`,
          countryOfOrigin: "AE",
          isFeatured: false,
        },
      });
      brandId = brand.id;

      const product = await prisma.product.create({
        data: {
          brandId: brand.id,
          nameEn: `Oud Verification Extrait ${runTag}`,
          nameAr: "عطر اختبار سترايب",
          slug: `oud-stripe-test-${runTag}`,
          descriptionEn: "Isolated integration test fragrance",
          descriptionAr: "عطر اختبار معزول",
          concentration: "EXTRAIT_DE_PARFUM",
          gender: "UNISEX",
          isPublished: true,
          isFeatured: false,
        },
      });
      productId = product.id;

      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: `STR-${runTag.slice(-8)}`,
          volume: "50ml",
          volumeMl: 50,
          sizeLabelEn: "50ml",
          sizeLabelAr: "٥٠ مل",
          price: 925,
          isDefault: true,
        },
      });
      variantId = variant.id;

      let wh = await prisma.warehouse.findFirst({ where: { code: "DXB-MAIN" } });
      if (!wh) {
        wh = await prisma.warehouse.create({
          data: {
            name: `Test Hub ${runTag}`,
            code: `TH-${runTag.slice(-6)}`,
            city: "Dubai",
          },
        });
        createdOwnWarehouse = true;
      }
      warehouseId = wh.id;

      await prisma.inventory.create({
        data: {
          variantId,
          sealedQuantity: 10,
          reservedQuantity: 0,
        },
      });
    }

    async function createCart(quantity = 1) {
      await ensureFixture();
      const guestSessionId = `guest-${randomUUID()}`;
      const cart = await prisma.cart.create({
        data: {
          guestSessionId,
          items: { create: { variantId, quantity } },
        },
      });
      createdCartIds.push(cart.id);
      return { cartId: cart.id, guestSessionId };
    }

    function stubStripeEnv(enabled = true) {
      vi.stubEnv("PAYMENTS_ENABLED", enabled ? "true" : "false");
      vi.stubEnv("PAYMENT_PROVIDER", "stripe");
      vi.stubEnv("STRIPE_SECRET_KEY", enabled ? TEST_SECRET_KEY : "");
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", enabled ? TEST_WEBHOOK_SECRET : "");
      vi.spyOn(DeliveryService, "getSettings").mockResolvedValue({
        enabled: true,
        rules: [
          {
            id: "uae-standard",
            country: "AE",
            name: "UAE Standard",
            nameAr: "توصيل الإمارات",
            feeFils: 0,
            freeAboveFils: 0,
            minBusinessDays: 1,
            maxBusinessDays: 2,
          },
        ],
      });
    }

    it("blocks CREDIT_CARD checkout cleanly when Stripe is unconfigured without creating orders or holding stock", async () => {
      stubStripeEnv(false);
      const { cartId, guestSessionId } = await createCart(1);
      const email = `${runTag}-unavail@example.com`;
      const ordersBefore = await prisma.order.count({ where: { guestEmail: email } });
      const stockBefore = await prisma.inventory.findUnique({ where: { variantId } });

      await expect(
        CheckoutService.processCheckout(
          {
            cartId,
            paymentMethod: "CREDIT_CARD",
            currency: "AED",
            shippingAddress: {
              fullName: "Test Client",
              phone: "+971501112233",
              email,
              addressLine1: "Downtown Dubai Blvd 1",
              city: "Dubai",
              stateOrEmirate: "Dubai",
              country: "AE",
            },
          },
          guestSessionId,
        ),
      ).rejects.toMatchObject({ statusCode: 503, code: "PAYMENTS_UNAVAILABLE" });

      const ordersAfter = await prisma.order.count({ where: { guestEmail: email } });
      const stockAfter = await prisma.inventory.findUnique({ where: { variantId } });
      expect(ordersAfter).toBe(ordersBefore);
      expect(stockAfter?.reservedQuantity).toBe(stockBefore?.reservedQuantity);
      expect(stockAfter?.sealedQuantity).toBe(stockBefore?.sealedQuantity);
    });

    it("executes full mocked Stripe flow: session -> checkout.session.completed capture -> replay idempotency -> refundOrder -> double refund rejection", async () => {
      stubStripeEnv(true);
      const { cartId, guestSessionId } = await createCart(1);

      const stripeSessionId = `cs_test_${runTag.replace(/[^a-z0-9]/gi, "")}`;
      const stripePiId = `pi_test_${runTag.replace(/[^a-z0-9]/gi, "")}`;
      const stripeRefundId = `re_test_${runTag.replace(/[^a-z0-9]/gi, "")}`;

      const order = await CheckoutService.processCheckout(
        {
          cartId,
          paymentMethod: "CREDIT_CARD",
          currency: "AED",
          shippingAddress: {
            fullName: "Nadia Al-Mansoori",
            phone: "+971502223344",
            email: `${runTag}-card@example.com`,
            addressLine1: "Jumeirah 1 Villa 12",
            city: "Dubai",
            stateOrEmirate: "Dubai",
            country: "AE",
          },
        },
        guestSessionId,
      );
      createdOrderIds.push(order.id);
      if (order.shippingAddressId) createdAddressIds.push(order.shippingAddressId);
      expect(order.status).toBe("PAYMENT_PENDING");
      const orderTotal = Number(order.totalAmount);
      const orderTotalFils = Math.round(orderTotal * 100);
      expect(orderTotal).toBeGreaterThan(0);

      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method || "GET").toUpperCase();
        if (url.endsWith("/checkout/sessions") && method === "POST") {
          return new Response(
            JSON.stringify({
              id: stripeSessionId,
              status: "open",
              payment_status: "unpaid",
              url: `https://checkout.stripe.com/c/pay/${stripeSessionId}`,
              payment_intent: stripePiId,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/refunds") && method === "POST") {
          return new Response(
            JSON.stringify({
              id: stripeRefundId,
              status: "succeeded",
              amount: orderTotalFils,
              currency: "aed",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        throw new Error(`Unexpected external fetch during mocked Stripe test: ${method} ${url}`);
      });
      vi.stubGlobal("fetch", fetchMock);

      const stockReserved = await prisma.inventory.findUnique({ where: { variantId } });
      expect(stockReserved?.sealedQuantity).toBe(10);
      expect(stockReserved?.reservedQuantity).toBe(1);

      const session = await PaymentService.initiatePayment({
        orderId: order.id,
        amount: orderTotal,
        currency: "AED",
        method: "CREDIT_CARD",
        returnUrl: "http://localhost:3000/en/order-confirmation/test?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "http://localhost:3000/en/checkout?cancelled=true",
        customerEmail: `${runTag}-card@example.com`,
      });
      expect(session.sessionId).toBe(stripeSessionId);
      expect(session.redirectUrl).toContain("https://checkout.stripe.com/");

      const paidEvtId = `evt_paid_${runTag}`;
      createdEventIds.push(paidEvtId);
      const paidPayload = Buffer.from(
        JSON.stringify({
          id: paidEvtId,
          type: "checkout.session.completed",
          livemode: false,
          data: {
            object: {
              id: stripeSessionId,
              payment_status: "paid",
              payment_intent: stripePiId,
              currency: "aed",
              amount_total: orderTotalFils,
              metadata: { orderId: order.id, orderNumber: order.orderNumber },
            },
          },
        }),
      );
      const webhookRes = await PaymentService.handleStripeWebhook(
        paidPayload,
        signStripePayload(paidPayload),
      );
      expect(webhookRes).toEqual({ status: "PROCESSED" });

      // Duplicate webhook replay must not commit stock twice or re-process
      const replayRes = await PaymentService.handleStripeWebhook(
        paidPayload,
        signStripePayload(paidPayload),
      );
      expect(replayRes).toEqual({ status: "ALREADY_PROCESSED" });

      const paidOrder = await prisma.order.findUnique({
        where: { id: order.id },
        include: { payments: true },
      });
      expect(paidOrder?.status).toBe("PAID");
      expect(paidOrder?.payments[0]?.status).toBe("CAPTURED");
      expect(paidOrder?.payments[0]?.gatewayPaymentIntentId).toBe(stripePiId);

      const stockCommitted = await prisma.inventory.findUnique({ where: { variantId } });
      expect(stockCommitted?.sealedQuantity).toBe(9);
      expect(stockCommitted?.reservedQuantity).toBe(0);

      // Mocked Stripe refund -> REFUNDED + duplicate refund protection
      const refundRes = await PaymentService.refundOrder(order.id, "Client cancellation test", {
        idempotencyKey: `idem-${runTag}`,
      });
      expect(refundRes.status).toBe("SUCCEEDED");
      expect(refundRes.refundId).toBe(stripeRefundId);
      expect(refundRes.providerConfirmed).toBe(true);

      await expect(
        PaymentService.refundOrder(order.id, "Duplicate refund attempt"),
      ).rejects.toMatchObject({ statusCode: 409, code: "REFUND_REFERENCE_MISSING" });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const refundedOrder = await prisma.order.findUnique({
        where: { id: order.id },
        include: { payments: true },
      });
      expect(refundedOrder?.status).toBe("REFUNDED");
      expect(refundedOrder?.payments[0]?.status).toBe("REFUNDED");
    });

    it("reconciles expired session cancellation and charge.refunded webhook reconciliation safely", async () => {
      stubStripeEnv(true);

      // 1. Expired session releases reservation & cancels PAYMENT_PENDING order
      const { cartId: cart1, guestSessionId: sess1 } = await createCart(1);
      const expSessionId = `cs_exp_${runTag.replace(/[^a-z0-9]/gi, "")}`;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              id: expSessionId,
              status: "open",
              payment_status: "unpaid",
              url: `https://checkout.stripe.com/c/pay/${expSessionId}`,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        ),
      );
      const expOrder = await CheckoutService.processCheckout(
        {
          cartId: cart1,
          paymentMethod: "CREDIT_CARD",
          currency: "AED",
          shippingAddress: {
            fullName: "Expired Session Client",
            phone: "+971503334455",
            email: `${runTag}-exp@example.com`,
            addressLine1: "Al Wasl Road 9",
            city: "Dubai",
            stateOrEmirate: "Dubai",
            country: "AE",
          },
        },
        sess1,
      );
      createdOrderIds.push(expOrder.id);
      if (expOrder.shippingAddressId) createdAddressIds.push(expOrder.shippingAddressId);
      const expTotal = Number(expOrder.totalAmount);
      const expFils = Math.round(expTotal * 100);

      await PaymentService.initiatePayment({
        orderId: expOrder.id,
        amount: expTotal,
        currency: "AED",
        method: "CREDIT_CARD",
        returnUrl: "http://localhost:3000/en/order-confirmation/exp?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "http://localhost:3000/en/checkout?cancelled=true",
      });

      const expEvtId = `evt_exp_${runTag}`;
      createdEventIds.push(expEvtId);
      const expPayload = Buffer.from(
        JSON.stringify({
          id: expEvtId,
          type: "checkout.session.expired",
          livemode: false,
          data: {
            object: {
              id: expSessionId,
              payment_status: "unpaid",
              currency: "aed",
              amount_total: expFils,
              metadata: { orderId: expOrder.id, orderNumber: expOrder.orderNumber },
            },
          },
        }),
      );
      await expect(
        PaymentService.handleStripeWebhook(expPayload, signStripePayload(expPayload)),
      ).resolves.toEqual({ status: "PROCESSED" });

      const cancelledOrder = await prisma.order.findUnique({ where: { id: expOrder.id } });
      expect(cancelledOrder?.status).toBe("CANCELLED");

      // 2. charge.refunded webhook reconciles external dashboard refund
      const { cartId: cart2, guestSessionId: sess2 } = await createCart(1);
      const chgSessionId = `cs_chg_${runTag.replace(/[^a-z0-9]/gi, "")}`;
      const chgPiId = `pi_chg_${runTag.replace(/[^a-z0-9]/gi, "")}`;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              id: chgSessionId,
              status: "open",
              payment_status: "unpaid",
              url: `https://checkout.stripe.com/c/pay/${chgSessionId}`,
              payment_intent: chgPiId,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        ),
      );
      const chgOrder = await CheckoutService.processCheckout(
        {
          cartId: cart2,
          paymentMethod: "CREDIT_CARD",
          currency: "AED",
          shippingAddress: {
            fullName: "Webhook Refund Client",
            phone: "+971504445566",
            email: `${runTag}-chg@example.com`,
            addressLine1: "Palm Jumeirah Frond N",
            city: "Dubai",
            stateOrEmirate: "Dubai",
            country: "AE",
          },
        },
        sess2,
      );
      createdOrderIds.push(chgOrder.id);
      if (chgOrder.shippingAddressId) createdAddressIds.push(chgOrder.shippingAddressId);
      const chgTotal = Number(chgOrder.totalAmount);
      const chgFils = Math.round(chgTotal * 100);

      await PaymentService.initiatePayment({
        orderId: chgOrder.id,
        amount: chgTotal,
        currency: "AED",
        method: "CREDIT_CARD",
        returnUrl: "http://localhost:3000/en/order-confirmation/chg?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "http://localhost:3000/en/checkout?cancelled=true",
      });

      const paid2Id = `evt_paid2_${runTag}`;
      const refund2Id = `evt_ref2_${runTag}`;
      createdEventIds.push(paid2Id, refund2Id);
      const paid2Payload = Buffer.from(
        JSON.stringify({
          id: paid2Id,
          type: "checkout.session.completed",
          livemode: false,
          data: {
            object: {
              id: chgSessionId,
              payment_status: "paid",
              payment_intent: chgPiId,
              currency: "aed",
              amount_total: chgFils,
              metadata: { orderId: chgOrder.id, orderNumber: chgOrder.orderNumber },
            },
          },
        }),
      );
      await expect(
        PaymentService.handleStripeWebhook(paid2Payload, signStripePayload(paid2Payload)),
      ).resolves.toEqual({ status: "PROCESSED" });

      const chgRefundPayload = Buffer.from(
        JSON.stringify({
          id: refund2Id,
          type: "charge.refunded",
          livemode: false,
          data: {
            object: {
              id: `ch_${runTag}`,
              payment_intent: chgPiId,
              amount_refunded: chgFils,
              status: "succeeded",
            },
          },
        }),
      );
      await expect(
        PaymentService.handleStripeWebhook(chgRefundPayload, signStripePayload(chgRefundPayload)),
      ).resolves.toEqual({ status: "PROCESSED" });

      const finalOrder = await prisma.order.findUnique({
        where: { id: chgOrder.id },
        include: { payments: true },
      });
      expect(finalOrder?.status).toBe("REFUNDED");
      expect(finalOrder?.payments[0]?.status).toBe("REFUNDED");
    });
  },
);
