import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { PaymentService } from "../src/services/payment.service";
import { SettingsService } from "../src/services/settings.service";
import { prisma } from "../src/prisma";

let storedSettingsEvent: {
  id: string;
  eventName: string;
  aggregateType: string;
  aggregateId: string;
  payload: any;
  createdAt: Date;
} | null = null;

vi.mock("../src/prisma", () => {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    order: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    inventoryReservation: {
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    orderItem: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    paymentEvent: {
      create: vi.fn(),
    },
    webhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
    businessEvent: {
      create: vi.fn(),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
      __tx: tx,
      businessEvent: {
        findFirst: vi.fn(async () => storedSettingsEvent),
        findMany: vi.fn(async () => (storedSettingsEvent ? [storedSettingsEvent] : [])),
        create: vi.fn(async ({ data }: any) => {
          storedSettingsEvent = {
            id: "ps-evt-1",
            eventName: data.eventName,
            aggregateType: data.aggregateType,
            aggregateId: data.aggregateId,
            payload: data.payload,
            createdAt: new Date("2026-12-09T18:00:00Z"),
          };
          return storedSettingsEvent;
        }),
      },
      auditLog: {
        create: vi.fn(async () => ({ id: "audit-1" })),
      },
      order: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      payment: {
        findFirst: vi.fn(async () => null),
        update: vi.fn(),
      },
      paymentEvent: {
        findFirst: vi.fn(async () => null),
      },
      webhookEvent: {
        findFirst: vi.fn(async () => null),
      },
    },
  };
});

function signStripePayload(body: string, secret: string) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  return `t=${ts},v1=${sig}`;
}

describe("Stripe dual-key mode switching & enable/disable controls", () => {
  const TEST_SECRET = "sk_test_dualswitch01";
  const TEST_WEBHOOK = "whsec_testdualswitch01";
  const LIVE_SECRET = "sk_live_dualswitch02";
  const LIVE_WEBHOOK = "whsec_livedualswitch02";
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    storedSettingsEvent = null;
    vi.clearAllMocks();
    vi.stubEnv("PAYMENTS_ENABLED", "true");
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", TEST_SECRET);
    vi.stubEnv("STRIPE_TEST_WEBHOOK_SECRET", TEST_WEBHOOK);
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", LIVE_SECRET);
    vi.stubEnv("STRIPE_LIVE_WEBHOOK_SECRET", LIVE_WEBHOOK);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.muschio.ae");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
  });

  it("forces TEST mode in preview deployments and blocks LIVE selection outside production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("APP_ENV", "preview");

    const previewAuto = await PaymentService.getEffectiveAvailability();
    expect(previewAuto.stripeRequestedMode).toBe("AUTO");
    expect(previewAuto.stripeMode).toBe("TEST");
    expect(previewAuto.stripeOperational).toBe(true);

    await SettingsService.updatePaymentSettings(
      { stripeEnvironmentMode: "LIVE" },
      { id: "admin-1", email: "ops@muschio.ae" },
    );

    const previewForcedLive = await PaymentService.getEffectiveAvailability();
    expect(previewForcedLive.stripeRequestedMode).toBe("LIVE");
    expect(previewForcedLive.stripeMode).toBe("UNCONFIGURED");
    expect(previewForcedLive.stripeOperational).toBe(false);

    const health = await PaymentService.getHealthSnapshot();
    expect(health.liveBlockedOutsideProduction).toBe(true);
    expect(health.testCredentialsConfigured).toBe(true);
    expect(JSON.stringify(health)).not.toContain(TEST_SECRET);
    expect(JSON.stringify(health)).not.toContain(LIVE_SECRET);
    expect(JSON.stringify(health)).not.toContain(TEST_WEBHOOK);
    expect(JSON.stringify(health)).not.toContain(LIVE_WEBHOOK);
  });

  it("switches between LIVE and TEST keys from Admin settings in production and disables checkout when stripeEnabled is false", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("APP_ENV", "production");

    const prodAuto = await PaymentService.getEffectiveAvailability();
    expect(prodAuto.stripeMode).toBe("LIVE");
    expect(prodAuto.stripeOperational).toBe(true);

    // Admin switches to TEST mode in production without redeploying
    const updatedToTest = await SettingsService.updatePaymentSettings(
      { stripeEnvironmentMode: "TEST", reason: "Run live production smoke order safely" },
      { id: "admin-1", email: "ops@muschio.ae" },
    );
    expect(updatedToTest.stripeEnvironmentMode).toBe("TEST");
    expect((prisma.auditLog.create as any).mock.calls[0][0].data.diff.changedMethods).toContain("STRIPE_MODE");

    const prodTest = await PaymentService.getEffectiveAvailability();
    expect(prodTest.stripeMode).toBe("TEST");
    expect(prodTest.stripeOperational).toBe(true);

    // Mock initiatePayment to confirm TEST secret key is sent in Authorization header
    const tx = (prisma as any).__tx;
    tx.order.findUnique.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      orderNumber: "MSC-1001",
      status: "PENDING",
      currency: "AED",
      totalAmount: new Prisma.Decimal(500),
      guestEmail: "buyer@muschio.ae",
      paymentMethod: "CREDIT_CARD",
      shippingAddress: { country: "United Arab Emirates", state: "Dubai" },
      payments: [],
    });
    tx.payment.findFirst.mockResolvedValue(null);
    tx.payment.create.mockResolvedValue({ id: "pay-1" });
    (prisma.payment.update as any).mockResolvedValue({ id: "pay-1" });
    (prisma.order.updateMany as any).mockResolvedValue({ count: 1 });

    const authHeaders: string[] = [];
    globalThis.fetch = vi.fn(async (_url, init: any) => {
      authHeaders.push(init?.headers?.Authorization || "");
      return new Response(
        JSON.stringify({
          id: "cs_test_session001",
          url: "https://checkout.stripe.com/c/pay/cs_test_session001",
          status: "open",
          payment_status: "unpaid",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    const testInit = await PaymentService.initiatePayment({
      orderId: "11111111-1111-4111-8111-111111111111",
      method: "CREDIT_CARD",
      amount: 500,
      currency: "AED",
      returnUrl: "https://www.muschio.ae/en/checkout/success",
      cancelUrl: "https://www.muschio.ae/en/checkout",
    });
    expect(testInit.sessionId).toBe("cs_test_session001");
    expect(authHeaders[0]).toBe(`Bearer ${TEST_SECRET}`);

    // Admin switches back to LIVE mode and initiates a LIVE checkout
    await SettingsService.updatePaymentSettings(
      { stripeEnvironmentMode: "LIVE" },
      { id: "admin-1", email: "ops@muschio.ae" },
    );
    const liveInit = await PaymentService.initiatePayment({
      orderId: "11111111-1111-4111-8111-111111111111",
      method: "CREDIT_CARD",
      amount: 500,
      currency: "AED",
      returnUrl: "https://www.muschio.ae/en/checkout/success",
      cancelUrl: "https://www.muschio.ae/en/checkout",
    });
    expect(authHeaders[1]).toBe(`Bearer ${LIVE_SECRET}`);
    expect(liveInit.sessionId).toBe("cs_test_session001");

    // verifyPaymentSession routes cs_test_ to TEST_SECRET even when active Admin mode is LIVE
    tx.order.findFirst.mockResolvedValue(null);
    await expect(PaymentService.verifyPaymentSession("cs_test_session001")).rejects.toThrow(
      "No order associated with this Stripe session",
    );
    expect(authHeaders[2]).toBe(`Bearer ${TEST_SECRET}`);

    // verifyPaymentSession routes cs_live_ to LIVE_SECRET even when active Admin mode is TEST
    await SettingsService.updatePaymentSettings(
      { stripeEnvironmentMode: "TEST" },
      { id: "admin-1", email: "ops@muschio.ae" },
    );
    await expect(PaymentService.verifyPaymentSession("cs_live_session002")).rejects.toThrow(
      "No order associated with this Stripe session",
    );
    expect(authHeaders[3]).toBe(`Bearer ${LIVE_SECRET}`);

    // Admin disables Stripe master switch -> Card/Wallets hidden and checkout blocked
    await SettingsService.updatePaymentSettings(
      { stripeEnabled: false },
      { id: "admin-1", email: "ops@muschio.ae" },
    );
    const disabledAvail = await PaymentService.getEffectiveAvailability();
    expect(disabledAvail.stripeOperational).toBe(false);
    expect(disabledAvail.methods).toEqual(["CASH_ON_DELIVERY"]);
    await expect(
      PaymentService.initiatePayment({
        orderId: "11111111-1111-4111-8111-111111111111",
        method: "CREDIT_CARD",
        amount: 500,
        currency: "AED",
        returnUrl: "https://www.muschio.ae/en/checkout/success",
        cancelUrl: "https://www.muschio.ae/en/checkout",
      }),
    ).rejects.toThrow();
  });

  it("verifies both TEST and LIVE Stripe webhooks cleanly and rejects mode mismatches", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("APP_ENV", "production");

    const tx = (prisma as any).__tx;
    tx.webhookEvent.findUnique.mockResolvedValue({ eventId: "evt_1", processed: true });

    const testBody = JSON.stringify({
      id: "evt_test_1",
      type: "checkout.session.expired",
      livemode: false,
      data: {
        object: {
          id: "cs_test_1",
          payment_status: "unpaid",
          metadata: { orderId: "11111111-1111-4111-8111-111111111111" },
        },
      },
    });
    const liveBody = JSON.stringify({
      id: "evt_live_1",
      type: "checkout.session.expired",
      livemode: true,
      data: {
        object: {
          id: "cs_live_1",
          payment_status: "unpaid",
          metadata: { orderId: "11111111-1111-4111-8111-111111111111" },
        },
      },
    });

    const testSig = signStripePayload(testBody, TEST_WEBHOOK);
    const liveSig = signStripePayload(liveBody, LIVE_WEBHOOK);

    await expect(
      PaymentService.handleStripeWebhook(Buffer.from(testBody), testSig),
    ).resolves.toEqual({ status: "ALREADY_PROCESSED" });

    await expect(
      PaymentService.handleStripeWebhook(Buffer.from(liveBody), liveSig),
    ).resolves.toEqual({ status: "ALREADY_PROCESSED" });

    // Signing a livemode=true event with the TEST webhook secret must still be rejected
    const mismatchedSig = signStripePayload(liveBody, TEST_WEBHOOK);
    await expect(
      PaymentService.handleStripeWebhook(Buffer.from(liveBody), mismatchedSig),
    ).rejects.toThrow("Payment mode mismatch");
  });
});
