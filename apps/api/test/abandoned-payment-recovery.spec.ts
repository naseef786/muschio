import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Prisma } from "@prisma/client";
import { PaymentService } from "../src/services/payment.service";
import { OrderLifecycleService } from "../src/services/order-lifecycle.service";
import { SettingsService } from "../src/services/settings.service";
import { InventoryService } from "../src/services/inventory.service";
import { LoyaltyService } from "../src/services/loyalty.service";
import { prisma } from "../src/prisma";

describe("Abandoned Payment & Back-Button Recovery", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = {
      ...origEnv,
      NODE_ENV: "test",
      STRIPE_TEST_SECRET_KEY: "sk_test_1234567890abcdef",
      STRIPE_TEST_WEBHOOK_SECRET: "whsec_1234567890abcdef",
    };
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
  });

  it("issues a fresh Stripe session when the previous gatewayReference is expired", async () => {
    vi.spyOn(PaymentService, "assertMethodAvailableAsync").mockResolvedValue({
      stripeRequestedMode: "TEST",
      methods: ["CREDIT_CARD", "CASH_ON_DELIVERY"],
    } as any);

    const order = {
      id: "11111111-1111-4111-8111-111111111111",
      orderNumber: "MSC-2026-100001",
      status: "PAYMENT_PENDING",
      currency: "AED",
      totalAmount: new Prisma.Decimal(500),
      guestEmail: "client@example.com",
    };
    const oldPayment = {
      id: "pay-old-1",
      orderId: order.id,
      provider: "CREDIT_CARD",
      status: "REQUIRES_ACTION",
      gatewayReference: "cs_test_expired_123",
    };
    const newPayment = {
      id: "pay-new-2",
      orderId: order.id,
      provider: "CREDIT_CARD",
      status: "INITIATED",
      gatewayReference: null,
    };

    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      order: {
        findUnique: vi.fn().mockResolvedValue(order),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      inventoryReservation: {
        count: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1),
      },
      payment: {
        findFirst: vi.fn().mockResolvedValue(oldPayment),
      },
    };

    vi.spyOn(prisma, "$transaction").mockImplementation(async (fn: any) => fn(txMock));
    const paymentUpdateSpy = vi.spyOn(prisma.payment, "update").mockResolvedValue({} as any);
    const paymentCreateSpy = vi.spyOn(prisma.payment, "create").mockResolvedValue(newPayment as any);
    vi.spyOn(prisma.order, "updateMany").mockResolvedValue({ count: 0 } as any);

    globalThis.fetch = vi.fn().mockImplementation(async (url: any, init?: any) => {
      const urlStr = String(url);
      if (urlStr.includes("cs_test_expired_123") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            id: "cs_test_expired_123",
            url: null,
            status: "expired",
            payment_status: "unpaid",
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith("/checkout/sessions") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            id: "cs_test_fresh_456",
            url: "https://checkout.stripe.com/c/pay/cs_test_fresh_456",
            status: "open",
            payment_status: "unpaid",
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const res = await PaymentService.initiatePayment({
      orderId: order.id,
      amount: 500,
      currency: "AED",
      method: "CREDIT_CARD",
      returnUrl: "http://localhost:3000/en/order-confirmation/MSC-2026-100001?session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "http://localhost:3000/en/checkout?cancelled=true",
      customerEmail: "client@example.com",
    });

    expect(res.sessionId).toBe("cs_test_fresh_456");
    expect(res.redirectUrl).toBe("https://checkout.stripe.com/c/pay/cs_test_fresh_456");
    expect(paymentUpdateSpy).toHaveBeenCalledWith({
      where: { id: "pay-old-1" },
      data: { status: "CANCELLED" },
    });
    expect(paymentCreateSpy).toHaveBeenCalledTimes(1);
  });

  it("throws ORDER_ALREADY_PAID if the existing Stripe session is already paid", async () => {
    vi.spyOn(PaymentService, "assertMethodAvailableAsync").mockResolvedValue({
      stripeRequestedMode: "TEST",
      methods: ["CREDIT_CARD", "CASH_ON_DELIVERY"],
    } as any);

    const order = {
      id: "22222222-2222-4222-8222-222222222222",
      orderNumber: "MSC-2026-100002",
      status: "PAYMENT_PENDING",
      currency: "AED",
      totalAmount: new Prisma.Decimal(500),
      guestEmail: "client@example.com",
    };

    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      order: {
        findUnique: vi.fn().mockResolvedValue(order),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      inventoryReservation: {
        count: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1),
      },
      payment: {
        findFirst: vi.fn().mockResolvedValue({
          id: "pay-paid-1",
          orderId: order.id,
          provider: "CREDIT_CARD",
          status: "REQUIRES_ACTION",
          gatewayReference: "cs_test_paid_999",
        }),
      },
    };

    vi.spyOn(prisma, "$transaction").mockImplementation(async (fn: any) => fn(txMock));
    vi.spyOn(PaymentService, "verifyPaymentSession").mockResolvedValue({ paid: true } as any);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "cs_test_paid_999",
          url: null,
          status: "complete",
          payment_status: "paid",
        }),
        { status: 200 },
      ),
    ) as any;

    await expect(
      PaymentService.initiatePayment({
        orderId: order.id,
        amount: 500,
        currency: "AED",
        method: "CREDIT_CARD",
        returnUrl: "http://localhost:3000/en/order-confirmation/MSC-2026-100002",
        cancelUrl: "http://localhost:3000/en/checkout?cancelled=true",
        customerEmail: "client@example.com",
      }),
    ).rejects.toMatchObject({ code: "ORDER_ALREADY_PAID", statusCode: 409 });
  });

  it("allows an owning guest to cancel an unpaid PAYMENT_PENDING checkout even when guest post-order cancellation is disabled", async () => {
    vi.spyOn(SettingsService, "getPolicySettings").mockResolvedValue({
      allowGuestCancellationBeforeDispatch: false,
    } as any);
    vi.spyOn(InventoryService, "releaseOrderReservations").mockResolvedValue(undefined as any);
    vi.spyOn(LoyaltyService, "refundOrderRedemption").mockResolvedValue(null as any);

    const pendingOrder = {
      id: "33333333-3333-4333-8333-333333333333",
      orderNumber: "MSC-2026-100003",
      status: "PAYMENT_PENDING",
      customerId: null,
      guestEmail: "guest@example.com",
      items: [],
      shippingAddress: { fullName: "Guest Client" },
      customer: null,
      payments: [{ id: "pay-1", status: "REQUIRES_ACTION" }],
      fulfillments: [],
    };

    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      order: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: pendingOrder.id })
          .mockResolvedValueOnce(pendingOrder),
        update: vi.fn().mockResolvedValue({ ...pendingOrder, status: "CANCELLED" }),
      },
      stockLedger: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      payment: {
        update: vi.fn().mockResolvedValue({}),
      },
      businessEvent: {
        create: vi.fn().mockResolvedValue({}),
      },
    };

    vi.spyOn(prisma, "$transaction").mockImplementation(async (fn: any) => fn(txMock));

    const result = await OrderLifecycleService.customerCancelOrRequest({
      orderNumber: pendingOrder.orderNumber,
      reason: "Customer returned from payment page",
      ownershipVerifiedByGrant: true,
    });

    expect(result.mode).toBe("CANCELLED");
    expect(result.order.status).toBe("CANCELLED");
    expect(txMock.payment.update).toHaveBeenCalledWith({
      where: { id: "pay-1" },
      data: { status: "CANCELLED" },
    });
  });
});
