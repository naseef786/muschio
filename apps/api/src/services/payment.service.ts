import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod/v3";
import { Prisma, PaymentStatus, OrderStatus } from "@prisma/client";
import {
  ManageablePaymentMethod,
  PaymentAvailabilityContext,
  PaymentMethodType,
  PaymentSessionRequest,
  PaymentSessionResponse,
  StripeEnvironmentMode,
  resolvePaymentAvailability,
} from "@muschio/types";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import { InventoryService } from "./inventory.service";
import { LoyaltyService } from "./loyalty.service";
import { PromotionService } from "./promotion.service";
import { SettingsService } from "./settings.service";
import { applicationEnvironment } from "../config/runtime-env";

const SessionSchema = z.object({
  id: z.string().startsWith("cs_"),
  url: z.string().url().nullable().optional(),
  status: z.string(),
  payment_status: z.string(),
});
const EventSchema = z.object({
  id: z.string().startsWith("evt_"),
  type: z.string(),
  livemode: z.boolean(),
  data: z.object({
    object: z.object({
      id: z.string().startsWith("cs_"),
      payment_status: z.string().optional(),
      payment_intent: z.string().startsWith("pi_").nullable().optional(),
      amount_total: z.number().int().nonnegative().nullable().optional(),
      currency: z.string().nullable().optional(),
      metadata: z.object({ orderId: z.string().uuid() }),
    }),
  }),
});
const RefundWebhookSchema = z.object({
  id: z.string().startsWith("evt_"),
  type: z.enum(["refund.updated", "charge.refunded"]),
  livemode: z.boolean(),
  data: z.object({
    object: z.object({
      id: z.string(),
      payment_intent: z.string().startsWith("pi_").nullable().optional(),
      amount: z.number().int().nonnegative().optional(),
      amount_refunded: z.number().int().nonnegative().optional(),
      status: z.string().optional(),
      currency: z.string().nullable().optional(),
    }),
  }),
});

/** Verify raw bytes, signed timestamp, and every v1 signature with a replay tolerance. */
export function verifyStripeSignature(
  rawBody: Buffer,
  header: string,
  secret: string,
  now = Date.now(),
) {
  const parts = header.split(",").map((part) => part.split("=", 2));
  const timestamps = parts
    .filter(([name]) => name === "t")
    .map(([, value]) => value);
  if (timestamps.length !== 1 || !/^\d+$/.test(timestamps[0] || ""))
    return false;
  const timestamp = Number(timestamps[0]);
  if (
    !Number.isSafeInteger(timestamp) ||
    Math.abs(now / 1000 - timestamp) > 300
  )
    return false;
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  return parts.some(
    ([name, value]) =>
      name === "v1" &&
      !!value &&
      /^[a-f0-9]{64}$/i.test(value) &&
      timingSafeEqual(expected, Buffer.from(value, "hex")),
  );
}

const STRIPE_PROVIDERS: PaymentMethodType[] = ["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY"];

interface StripeCredentialPair {
  mode: "TEST" | "LIVE";
  secretKey: string;
  webhookSecret: string;
  publishableKey: string;
  secretPresent: boolean;
  webhookPresent: boolean;
  publishablePresent: boolean;
  valid: boolean;
}

interface ResolvedStripeCredentials {
  requestedMode: StripeEnvironmentMode;
  activeMode: "UNCONFIGURED" | "TEST" | "LIVE";
  secretKey: string;
  webhookSecret: string;
  publishableKey: string;
  valid: boolean;
  liveBlockedOutsideProd: boolean;
}

function isNonProductionDeployment() {
  return (
    applicationEnvironment() !== "production" ||
    process.env.NODE_ENV === "development" ||
    process.env.NODE_ENV === "test"
  );
}

function isValidStripePair(
  secret: string,
  webhook: string,
  prefix: "sk_test_" | "sk_live_",
): boolean {
  return (
    new RegExp(`^${prefix}[A-Za-z0-9]+$`).test(secret) &&
    /^whsec_[A-Za-z0-9]+$/.test(webhook) &&
    !/mock|replace/i.test(secret + webhook)
  );
}

function resolveConfiguredStripePairs(): {
  nonProduction: boolean;
  legacyLiveBlocked: boolean;
  test: StripeCredentialPair;
  live: StripeCredentialPair;
} {
  const nonProduction = isNonProductionDeployment();
  const legacySecret = (process.env.STRIPE_SECRET_KEY || "").trim();
  const legacyWebhook = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  const legacyPub = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "").trim();

  const explicitTestSecret = (process.env.STRIPE_TEST_SECRET_KEY || "").trim();
  const explicitTestWebhook = (process.env.STRIPE_TEST_WEBHOOK_SECRET || "").trim();
  const explicitTestPub = (process.env.NEXT_PUBLIC_STRIPE_TEST_PUBLISHABLE_KEY || "").trim();

  const explicitLiveSecret = (process.env.STRIPE_LIVE_SECRET_KEY || "").trim();
  const explicitLiveWebhook = (process.env.STRIPE_LIVE_WEBHOOK_SECRET || "").trim();
  const explicitLivePub = (process.env.NEXT_PUBLIC_STRIPE_LIVE_PUBLISHABLE_KEY || "").trim();

  const testSecret =
    explicitTestSecret || (legacySecret.startsWith("sk_test_") ? legacySecret : "");
  const testWebhook =
    explicitTestWebhook || (!legacySecret.startsWith("sk_live_") ? legacyWebhook : "");
  const testPub =
    explicitTestPub || (legacyPub.startsWith("pk_test_") ? legacyPub : "");

  const liveSecret =
    explicitLiveSecret || (legacySecret.startsWith("sk_live_") ? legacySecret : "");
  const liveWebhook =
    explicitLiveWebhook ||
    (legacySecret.startsWith("sk_live_") || !explicitTestSecret ? legacyWebhook : "");
  const livePub =
    explicitLivePub || (legacyPub.startsWith("pk_live_") ? legacyPub : "");

  return {
    nonProduction,
    legacyLiveBlocked: legacySecret.startsWith("sk_live_") && nonProduction,
    test: {
      mode: "TEST",
      secretKey: testSecret,
      webhookSecret: testWebhook,
      publishableKey: testPub,
      secretPresent: Boolean(testSecret),
      webhookPresent: Boolean(testWebhook),
      publishablePresent: Boolean(testPub),
      valid: isValidStripePair(testSecret, testWebhook, "sk_test_"),
    },
    live: {
      mode: "LIVE",
      secretKey: liveSecret,
      webhookSecret: liveWebhook,
      publishableKey: livePub,
      secretPresent: Boolean(liveSecret),
      webhookPresent: Boolean(liveWebhook),
      publishablePresent: Boolean(livePub),
      valid: isValidStripePair(liveSecret, liveWebhook, "sk_live_"),
    },
  };
}

function resolveStripeCredentials(
  requestedMode: StripeEnvironmentMode = "AUTO",
): ResolvedStripeCredentials {
  const pairs = resolveConfiguredStripePairs();
  const hasExplicitTestSecret = Boolean((process.env.STRIPE_TEST_SECRET_KEY || "").trim());

  if (requestedMode === "TEST") {
    return {
      requestedMode,
      activeMode: pairs.test.valid ? "TEST" : "UNCONFIGURED",
      secretKey: pairs.test.valid ? pairs.test.secretKey : "",
      webhookSecret: pairs.test.valid ? pairs.test.webhookSecret : "",
      publishableKey: pairs.test.valid ? pairs.test.publishableKey : "",
      valid: pairs.test.valid,
      liveBlockedOutsideProd: pairs.nonProduction && pairs.live.secretPresent,
    };
  }

  if (requestedMode === "LIVE") {
    if (pairs.nonProduction) {
      return {
        requestedMode,
        activeMode: "UNCONFIGURED",
        secretKey: "",
        webhookSecret: "",
        publishableKey: "",
        valid: false,
        liveBlockedOutsideProd: true,
      };
    }
    return {
      requestedMode,
      activeMode: pairs.live.valid ? "LIVE" : "UNCONFIGURED",
      secretKey: pairs.live.valid ? pairs.live.secretKey : "",
      webhookSecret: pairs.live.valid ? pairs.live.webhookSecret : "",
      publishableKey: pairs.live.valid ? pairs.live.publishableKey : "",
      valid: pairs.live.valid,
      liveBlockedOutsideProd: false,
    };
  }

  if (pairs.nonProduction) {
    if (pairs.legacyLiveBlocked && !hasExplicitTestSecret) {
      return {
        requestedMode,
        activeMode: "UNCONFIGURED",
        secretKey: "",
        webhookSecret: "",
        publishableKey: "",
        valid: false,
        liveBlockedOutsideProd: true,
      };
    }
    return {
      requestedMode,
      activeMode: pairs.test.valid ? "TEST" : "UNCONFIGURED",
      secretKey: pairs.test.valid ? pairs.test.secretKey : "",
      webhookSecret: pairs.test.valid ? pairs.test.webhookSecret : "",
      publishableKey: pairs.test.valid ? pairs.test.publishableKey : "",
      valid: pairs.test.valid,
      liveBlockedOutsideProd: pairs.legacyLiveBlocked,
    };
  }

  const chosen = pairs.live.valid
    ? pairs.live
    : pairs.test.valid
      ? pairs.test
      : null;

  return {
    requestedMode,
    activeMode: chosen ? chosen.mode : "UNCONFIGURED",
    secretKey: chosen ? chosen.secretKey : "",
    webhookSecret: chosen ? chosen.webhookSecret : "",
    publishableKey: chosen ? chosen.publishableKey : "",
    valid: Boolean(chosen),
    liveBlockedOutsideProd: false,
  };
}

function stripeCredentialsValid(requestedMode: StripeEnvironmentMode = "AUTO") {
  return resolveStripeCredentials(requestedMode).valid;
}

function getStripeMode(
  requestedMode: StripeEnvironmentMode = "AUTO",
): "UNCONFIGURED" | "TEST" | "LIVE" {
  return resolveStripeCredentials(requestedMode).activeMode;
}

function configured(requestedMode: StripeEnvironmentMode = "AUTO") {
  return (
    process.env.PAYMENTS_ENABLED === "true" &&
    process.env.PAYMENT_PROVIDER === "stripe" &&
    stripeCredentialsValid(requestedMode)
  );
}
async function stripeRequest(
  path: string,
  body?: URLSearchParams,
  idempotencyKey?: string,
  secretKey?: string,
) {
  const payload = await stripeJsonRequest(path, body, idempotencyKey, secretKey);
  return SessionSchema.parse(payload);
}
async function stripeJsonRequest(
  path: string,
  body?: URLSearchParams,
  idempotencyKey?: string,
  secretKey?: string,
) {
  let resolvedSecret = secretKey;
  if (!resolvedSecret) {
    const settings = await SettingsService.getPaymentSettings().catch(() => null);
    resolvedSecret = resolveStripeCredentials(
      settings?.stripeEnvironmentMode ?? "AUTO",
    ).secretKey;
  }
  if (!resolvedSecret) {
    throw new ApiError(
      503,
      "PAYMENTS_UNAVAILABLE",
      "Stripe secret key is not configured for the active payment mode",
    );
  }
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${resolvedSecret}`,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new ApiError(
      502,
      "PAYMENT_PROVIDER_UNAVAILABLE",
      "Payment could not be started; please retry",
    );
  return response.json() as Promise<Record<string, unknown>>;
}
function redirectFor(session: z.infer<typeof SessionSchema>) {
  if (!session.url || session.status !== "open")
    throw new ApiError(
      409,
      "PAYMENT_SESSION_CLOSED",
      "This payment session is closed. Check your order status.",
    );
  const url = new URL(session.url);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "checkout.stripe.com" ||
    url.username ||
    url.password
  )
    throw new ApiError(
      502,
      "INVALID_PAYMENT_REDIRECT",
      "Payment redirect could not be verified",
    );
  return session.url;
}
export class PaymentService {
  static stripeCredentialsValid(requestedMode: StripeEnvironmentMode = "AUTO") {
    return stripeCredentialsValid(requestedMode);
  }
  static getStripeMode(requestedMode: StripeEnvironmentMode = "AUTO") {
    return getStripeMode(requestedMode);
  }
  static availableMethods(): PaymentMethodType[] {
    return configured()
      ? ["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY", "CASH_ON_DELIVERY"]
      : ["CASH_ON_DELIVERY"];
  }
  static assertAvailable(method: PaymentMethodType) {
    if (!this.availableMethods().includes(method))
      throw new ApiError(
        503,
        "PAYMENTS_UNAVAILABLE",
        "This payment method is not configured",
      );
  }
  static async getEffectiveAvailability(context?: PaymentAvailabilityContext) {
    const settings = await SettingsService.getPaymentSettings();
    const resolved = resolveStripeCredentials(settings.stripeEnvironmentMode);
    return resolvePaymentAvailability({
      settings,
      deploymentPaymentsEnabled:
        process.env.PAYMENTS_ENABLED === "true" && process.env.PAYMENT_PROVIDER === "stripe",
      stripeCredentialsConfigured: resolved.valid,
      stripeRequestedMode: resolved.requestedMode,
      stripeMode: resolved.activeMode,
      context,
    });
  }
  static async assertMethodAvailableAsync(
    method: PaymentMethodType,
    context?: PaymentAvailabilityContext,
  ) {
    if (method === "TABBY" || method === "TAMARA") {
      throw new ApiError(503, "PAYMENTS_UNAVAILABLE", "This payment method is not configured");
    }
    const availability = await this.getEffectiveAvailability(context);
    const manageable = method as ManageablePaymentMethod;
    if (!availability.effective[manageable]) {
      const internalReason =
        availability.internalReasons?.[manageable] ||
        availability.reasons[manageable] ||
        "This payment method is currently unavailable.";
      const publicReason =
        availability.reasons[manageable] || "This payment method is currently unavailable.";
      const status =
        manageable !== "CASH_ON_DELIVERY" && !availability.stripeCredentialsConfigured
          ? 503
          : manageable !== "CASH_ON_DELIVERY" && !availability.stripeDeploymentEnabled
            ? 503
            : 400;
      const code = status === 503 ? "PAYMENTS_UNAVAILABLE" : "PAYMENT_METHOD_DISABLED";
      console.warn(
        `[PaymentService] Payment method ${manageable} unavailable (${code}): ${internalReason}`,
      );
      throw new ApiError(status, code, publicReason);
    }
    return availability;
  }
  static async initiatePayment(
    request: PaymentSessionRequest,
  ): Promise<PaymentSessionResponse> {
    const availability = await this.assertMethodAvailableAsync(request.method, {
      subtotalAed: request.amount,
    });
    const allowedOrigins = [
      process.env.STOREFRONT_URL,
      process.env.NEXT_PUBLIC_SITE_URL,
      "https://www.muschio.ae",
      "https://muschio.ae",
      "https://muschio.vercel.app",
      "http://localhost:3000",
      "http://localhost:3001",
    ]
      .filter(Boolean)
      .map((u) => {
        try {
          return new URL(u!).origin.toLowerCase();
        } catch {
          return "";
        }
      })
      .filter(Boolean);

    const returns = [new URL(request.returnUrl), new URL(request.cancelUrl)];
    if (
      returns.some(
        (url) =>
          !allowedOrigins.includes(url.origin.toLowerCase()) ||
          url.username ||
          url.password,
      )
    ) {
      throw new ApiError(
        400,
        "INVALID_RETURN_URL",
        "Payment return URL must belong to the storefront",
      );
    }
    const { order, payment } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${request.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: request.orderId },
        include: { shippingAddress: true },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const email = order.guestEmail || request.customerEmail;
      if (!email)
        throw new ApiError(
          400,
          "ORDER_EMAIL_REQUIRED",
          "Order email is missing",
        );
      if (!order.guestEmail && request.customerEmail) {
        await tx.order.update({
          where: { id: order.id },
          data: { guestEmail: request.customerEmail },
        });
        order.guestEmail = request.customerEmail;
      }

      if (
        ![OrderStatus.PENDING, OrderStatus.PAYMENT_PENDING].includes(
          order.status as "PENDING" | "PAYMENT_PENDING",
        )
      )
        throw new ApiError(
          409,
          "ORDER_NOT_PAYABLE",
          "This order cannot accept payment",
        );
      if (
        order.currency !== "AED" ||
        order.currency !== request.currency ||
        !order.totalAmount.equals(new Prisma.Decimal(request.amount))
      )
        throw new ApiError(
          400,
          "AMOUNT_MISMATCH",
          "Payment currency and amount must match the order",
        );
      const expired = await tx.inventoryReservation.count({
        where: {
          orderId: order.id,
          OR: [{ isReleased: true }, { expiresAt: { lte: new Date() } }],
        },
      });
      const held = await tx.inventoryReservation.count({
        where: { orderId: order.id, isReleased: false },
      });
      if (expired || !held) {
        // Auto-refresh / re-reserve hold for 35 minutes so client can seamlessly proceed
        const orderItems = await tx.orderItem.findMany({ where: { orderId: order.id } });
        if (orderItems.length) {
          await tx.inventoryReservation.updateMany({
            where: { orderId: order.id },
            data: { isReleased: true },
          });
          await InventoryService.reserveInventory(
            {
              items: orderItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
              orderId: order.id,
              durationMinutes: 35,
            },
            tx,
          );
        }
      }
      let payment = await tx.payment.findFirst({
        where: {
          orderId: order.id,
          provider: { in: ["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY"] },
          status: {
            in: [PaymentStatus.INITIATED, PaymentStatus.REQUIRES_ACTION],
          },
        },
        orderBy: { createdAt: "desc" },
      });
      if (!payment)
        payment = await tx.payment.create({
          data: {
            orderId: order.id,
            provider: STRIPE_PROVIDERS.includes(request.method) ? request.method : "CREDIT_CARD",
            amount: order.totalAmount,
            currency: order.currency,
            status: "INITIATED",
          },
        });
      await tx.order.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "PAYMENT_PENDING" },
      });
      return { order, payment };
    }, { maxWait: 15000, timeout: 45000 });
    const activeStripeCreds = resolveStripeCredentials(availability.stripeRequestedMode);
    if (!activeStripeCreds.valid) {
      throw new ApiError(
        503,
        "PAYMENTS_UNAVAILABLE",
        activeStripeCreds.liveBlockedOutsideProd
          ? "Live Stripe payments are blocked outside production"
          : "Stripe credentials are not configured for the selected mode",
      );
    }
    let activePayment = payment;
    let session;
    if (activePayment.gatewayReference) {
      const pairs = resolveConfiguredStripePairs();
      const sessionKey = activePayment.gatewayReference.startsWith("cs_test_") && pairs.test.valid
        ? pairs.test.secretKey
        : activePayment.gatewayReference.startsWith("cs_live_") && !pairs.nonProduction && pairs.live.valid
          ? pairs.live.secretKey
          : activeStripeCreds.secretKey;
      const existingSession = await stripeRequest(
        `checkout/sessions/${encodeURIComponent(activePayment.gatewayReference)}`,
        undefined,
        undefined,
        sessionKey,
      );

      if (existingSession.payment_status === "paid" || existingSession.status === "complete") {
        await this.verifyPaymentSession(existingSession.id).catch(() => null);
        throw new ApiError(
          409,
          "ORDER_ALREADY_PAID",
          "Payment for this order has already been completed.",
        );
      }

      if (existingSession.status === "open" && existingSession.url) {
        session = existingSession;
      } else {
        // Previous Stripe session expired or closed before completion: retire it and issue a fresh one.
        await prisma.payment.update({
          where: { id: activePayment.id },
          data: { status: "CANCELLED" },
        });
        activePayment = await prisma.payment.create({
          data: {
            orderId: order.id,
            provider: STRIPE_PROVIDERS.includes(request.method) ? request.method : "CREDIT_CARD",
            amount: order.totalAmount,
            currency: order.currency,
            status: "INITIATED",
          },
        });
      }
    }

    if (!session) {
      const body = new URLSearchParams({
        mode: "payment",
        "payment_method_types[0]": "card",
        success_url: request.returnUrl,
        cancel_url: request.cancelUrl,
        customer_email: order.guestEmail!,
        client_reference_id: order.orderNumber,
        "metadata[orderId]": order.id,
        "metadata[orderNumber]": order.orderNumber,
        "metadata[requestedMethod]": request.method,
        "metadata[stripeMode]": activeStripeCreds.activeMode,
        "payment_intent_data[metadata][orderId]": order.id,
        "payment_intent_data[metadata][orderNumber]": order.orderNumber,
        "payment_intent_data[description]": `Muschio Order #${order.orderNumber}`,
        "line_items[0][price_data][currency]": order.currency.toLowerCase(),
        "line_items[0][price_data][unit_amount]": order.totalAmount
          .times(100)
          .toFixed(0),
        "line_items[0][price_data][product_data][name]": `Muschio Order #${order.orderNumber}`,
        "line_items[0][quantity]": "1",
        expires_at: String(
          Math.floor(Date.now() / 1000) + 2100,
        ),
      });
      session = await stripeRequest(
        "checkout/sessions",
        body,
        `muschio-payment-${activePayment.id}`,
        activeStripeCreds.secretKey,
      );
      await prisma.payment.update({
        where: { id: activePayment.id },
        data: {
          provider: STRIPE_PROVIDERS.includes(request.method) ? request.method : "CREDIT_CARD",
          gatewayReference: session.id,
          status: "REQUIRES_ACTION",
        },
      });
      await prisma.order.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "PAYMENT_PENDING" },
      });
    }
    return {
      paymentId: activePayment.id,
      sessionId: session.id,
      redirectUrl: redirectFor(session),
      status: "REQUIRES_ACTION",
    };
  }

  static async verifyPaymentSession(sessionId: string) {
    if (!sessionId || typeof sessionId !== "string" || !sessionId.startsWith("cs_")) {
      throw new ApiError(400, "INVALID_SESSION_ID", "Valid Stripe session id required");
    }

    const pairs = resolveConfiguredStripePairs();
    const settings = await SettingsService.getPaymentSettings().catch(() => null);
    const activeStripeCreds = resolveStripeCredentials(settings?.stripeEnvironmentMode ?? "AUTO");
    const stripeKey =
      sessionId.startsWith("cs_test_") && pairs.test.valid
        ? pairs.test.secretKey
        : sessionId.startsWith("cs_live_") && !pairs.nonProduction && pairs.live.valid
          ? pairs.live.secretKey
          : activeStripeCreds.secretKey;
    if (!stripeKey) {
      throw new ApiError(503, "PAYMENTS_UNAVAILABLE", "Stripe secret key not configured");
    }

    const sessionRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent.payment_method`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${stripeKey}` },
      },
    );

    if (!sessionRes.ok) {
      let stripeError: { type?: string; code?: string; message?: string } | null = null;
      try {
        const errBody = await sessionRes.json();
        stripeError = errBody?.error ?? null;
      } catch {
        // Ignore non-JSON error bodies
      }
      console.error("Stripe session lookup failed:", {
        status: sessionRes.status,
        type: stripeError?.type,
        code: stripeError?.code,
        message: stripeError?.message,
        sessionPrefix: sessionId.slice(0, 8),
      });
      throw new ApiError(502, "PAYMENT_LOOKUP_FAILED", "Failed to retrieve session from Stripe");
    }

    const sessionData = await sessionRes.json();
    const orderIdentifier =
      sessionData.metadata?.orderId || sessionData.metadata?.orderNumber || sessionData.client_reference_id;

    if (!orderIdentifier) {
      throw new ApiError(404, "ORDER_NOT_FOUND", "No order associated with this Stripe session");
    }

    // Extract rich card and settlement metadata from expanded Stripe session
    const pi = typeof sessionData.payment_intent === "object" ? sessionData.payment_intent : null;
    const pm = pi && typeof pi.payment_method === "object" ? pi.payment_method : null;
    const card = pm?.card || null;
    const cardBrand = card?.brand ? String(card.brand).toUpperCase() : null;
    const cardLast4 = card?.last4 || null;
    const cardHolder = sessionData.customer_details?.name || pm?.billing_details?.name || null;
    const transactionId = pi?.id || sessionId;
    const receiptUrl = pi?.charges?.data?.[0]?.receipt_url || sessionData.url || null;

    return await prisma.$transaction(async (tx) => {
      // Serialize return-page checks with Stripe webhooks and other checks.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderIdentifier} OR "orderNumber" = ${orderIdentifier} FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: {
          OR: [
            { id: orderIdentifier },
            { orderNumber: orderIdentifier },
          ],
        },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          payments: {
            include: { events: true },
          },
        },
      });

      if (!order) {
        throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      }

      const payment = order.payments.find(
        (candidate) => candidate.gatewayReference === sessionId,
      );
      if (!payment || !STRIPE_PROVIDERS.includes(payment.provider)) {
        throw new ApiError(400, "PAYMENT_REFERENCE_MISMATCH", "This Stripe session is not associated with the order");
      }
      if (
        sessionData.currency?.toUpperCase() !== payment.currency ||
        !payment.amount.times(100).equals(new Prisma.Decimal(sessionData.amount_total ?? -1))
      ) {
        throw new ApiError(400, "AMOUNT_MISMATCH", "Captured amount does not match the order");
      }

      if (sessionData.payment_status === "paid") {
        let isNewlyPaid = false;
        if (payment.status !== "CAPTURED") {
          if (!["PENDING", "PAYMENT_PENDING", "AUTHORIZED"].includes(order.status)) {
            throw new ApiError(409, "ORDER_NOT_PAYABLE", "Order requires payment reconciliation");
          }
          isNewlyPaid = true;
          await InventoryService.commitOrderInventory(order.id, tx);
          await tx.order.update({
            where: { id: order.id },
            data: { status: "PAID" },
          });

          const paymentRecord = await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: "CAPTURED",
              // Keep the Checkout Session ID as the stable reconciliation key.
              // The PaymentIntent ID is stored in the payment event dossier.
              gatewayReference: sessionId,
              gatewayPaymentIntentId: pi?.id || undefined,
            },
          });

          // Persist granular payment event dossier
          await tx.paymentEvent.create({
            data: {
              paymentId: paymentRecord.id,
              eventType: "CHARGE_CAPTURED",
              payload: {
                gateway: "STRIPE_CHECKOUT",
                sessionId,
                transactionId,
                cardBrand,
                cardLast4,
                cardExpMonth: card?.exp_month || null,
                cardExpYear: card?.exp_year || null,
                cardHolder,
                receiptUrl,
                paidAt: new Date().toISOString(),
              },
            },
          });

          await tx.businessEvent.create({
            data: {
              eventName: "ORDER_PAID",
              aggregateType: "ORDER",
              aggregateId: order.id,
              payload: {
                orderNumber: order.orderNumber,
                gateway: "STRIPE_CHECKOUT",
                sessionId,
                transactionId,
                cardBrand,
                cardLast4,
                cardHolder,
                totalAmount: Number(order.totalAmount),
                currency: order.currency,
                paidAt: new Date().toISOString(),
              },
            },
          });
          await LoyaltyService.commitOrderRedemption(order.id, tx);
          await LoyaltyService.awardOrderPoints(order.id, tx);
        }

        const freshOrder = await tx.order.findUnique({
          where: { id: order.id },
          include: {
            items: true,
            shippingAddress: true,
            customer: true,
            payments: true,
          },
        });

        return {
          paid: true,
          isNewlyPaid,
          order: freshOrder,
        };
      }

      if (sessionData.status === "expired" && payment.status !== "CANCELLED") {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "CANCELLED" },
        });
        await tx.order.updateMany({
          where: { id: order.id, status: { in: ["PENDING", "PAYMENT_PENDING"] } },
          data: { status: "CANCELLED" },
        });
        await InventoryService.releaseOrderReservations(order.id, tx);
        await LoyaltyService.releaseOrderRedemption(order.id, tx);
        await PromotionService.releaseOrderRedemptions(order.id, tx);
      }

      return {
        paid: false,
        status: sessionData.payment_status,
        sessionStatus: sessionData.status,
        order,
      };
    }, { maxWait: 15000, timeout: 45000 });
  }
  static async handleStripeWebhook(
    rawBody?: Buffer,
    signature?: string | string[],
  ) {
    // Webhooks must keep reconciling in-flight/historical payments even when an admin pauses new checkouts.
    const pairs = resolveConfiguredStripePairs();
    const candidatePairs: StripeCredentialPair[] = [];
    if (pairs.test.valid) candidatePairs.push(pairs.test);
    if (!pairs.nonProduction && pairs.live.valid) candidatePairs.push(pairs.live);
    if (candidatePairs.length === 0)
      throw new ApiError(
        503,
        "PAYMENTS_UNAVAILABLE",
        "Stripe is not configured",
      );
    if (!rawBody || typeof signature !== "string") {
      throw new ApiError(400, "INVALID_SIGNATURE", "Invalid Stripe signature");
    }
    const matchedPair = candidatePairs.find((pair) =>
      verifyStripeSignature(rawBody, signature, pair.webhookSecret),
    );
    if (!matchedPair) {
      throw new ApiError(400, "INVALID_SIGNATURE", "Invalid Stripe signature");
    }
    const json: unknown = JSON.parse(rawBody.toString("utf8"));
    const envelope = z.object({ id: z.string(), type: z.string() }).parse(json);
    if (
      ![
        "checkout.session.completed",
        "checkout.session.expired",
        "checkout.session.async_payment_failed",
        "checkout.session.async_payment_succeeded",
        "refund.updated",
        "charge.refunded",
      ].includes(envelope.type)
    )
      return { status: "IGNORED" };

    if (envelope.type === "refund.updated" || envelope.type === "charge.refunded") {
      const refEvent = RefundWebhookSchema.parse(json);
      if (refEvent.livemode !== (matchedPair.mode === "LIVE")) {
        throw new ApiError(400, "PAYMENT_MODE_MISMATCH", "Payment mode mismatch");
      }
      return prisma.$transaction(async (tx) => {
        const existing = await tx.webhookEvent.findUnique({ where: { eventId: refEvent.id } });
        if (existing?.processed) return { status: "ALREADY_PROCESSED" };
        const obj = refEvent.data.object;
        const pi = obj.payment_intent;
        const payment = pi
          ? await tx.payment.findFirst({
              where: { gatewayPaymentIntentId: pi, provider: { in: STRIPE_PROVIDERS } },
              include: { order: true, events: true },
            })
          : null;
        if (!payment) {
          await tx.webhookEvent.upsert({
            where: { eventId: refEvent.id },
            create: { eventId: refEvent.id, provider: "CREDIT_CARD", payload: json as Prisma.InputJsonValue, processed: true },
            update: { processed: true },
          });
          return { status: "IGNORED" };
        }
        await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${payment.orderId} FOR UPDATE`;
        const refundAmountAed =
          refEvent.type === "charge.refunded"
            ? Number(((obj.amount_refunded ?? 0) / 100).toFixed(2))
            : Number(((obj.amount ?? 0) / 100).toFixed(2));
        const objStatus = (obj.status || "").toLowerCase();
        const isSuccess = refEvent.type === "charge.refunded" || objStatus === "succeeded";
        const isFailure = objStatus === "failed" || objStatus === "canceled";

        if (isSuccess) {
          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              eventType: "REFUND_SUCCEEDED",
              payload: { refundId: obj.id, amount: refundAmountAed, source: refEvent.type },
            },
          });
          const fullRefund = refundAmountAed >= Number(payment.amount) - 0.01;
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: fullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED" },
          });
          if (fullRefund) {
            await tx.order.update({ where: { id: payment.orderId }, data: { status: "REFUNDED" } });
          }
        } else if (isFailure) {
          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              eventType: "REFUND_FAILED",
              payload: { refundId: obj.id, amount: refundAmountAed, status: objStatus, source: refEvent.type },
            },
          });
        }

        await tx.webhookEvent.upsert({
          where: { eventId: refEvent.id },
          create: { eventId: refEvent.id, provider: "CREDIT_CARD", payload: json as Prisma.InputJsonValue, processed: true },
          update: { processed: true },
        });
        return { status: "PROCESSED" };
      }, { maxWait: 15000, timeout: 45000 });
    }

    const event = EventSchema.parse(json);
    if (event.livemode !== (matchedPair.mode === "LIVE"))
      throw new ApiError(400, "PAYMENT_MODE_MISMATCH", "Payment mode mismatch");
    return prisma.$transaction(async (tx) => {
      const session = event.data.object;
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${session.metadata.orderId} FOR UPDATE`;
      const existing = await tx.webhookEvent.findUnique({
        where: { eventId: event.id },
      });
      if (existing?.processed) return { status: "ALREADY_PROCESSED" };
      const payment = await tx.payment.findUnique({
        where: { gatewayReference: session.id },
        include: { order: true },
      });
      if (
        !payment ||
        payment.orderId !== session.metadata.orderId ||
        !STRIPE_PROVIDERS.includes(payment.provider)
      )
        throw new ApiError(
          400,
          "PAYMENT_REFERENCE_MISMATCH",
          "Payment reference mismatch",
        );
      if (
        event.type === "checkout.session.completed" ||
        event.type === "checkout.session.async_payment_succeeded"
      ) {
        if (session.payment_status !== "paid") return { status: "IGNORED" };
        if (
          session.currency?.toUpperCase() !== payment.currency ||
          !payment.amount
            .times(100)
            .equals(new Prisma.Decimal(session.amount_total ?? -1))
        )
          throw new ApiError(
            400,
            "AMOUNT_MISMATCH",
            "Captured amount does not match order",
          );
        if (payment.status !== "CAPTURED") {
          const isLateAfterCancelOrExpiry = ["CANCELLED", "PAYMENT_FAILED", "REFUNDED"].includes(payment.order.status);
          if (isLateAfterCancelOrExpiry) {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: "CAPTURED",
                gatewayPaymentIntentId: session.payment_intent || undefined,
              },
            });
            await tx.paymentEvent.create({
              data: {
                paymentId: payment.id,
                eventType: "LATE_PAYMENT_AFTER_CANCELLATION",
                payload: {
                  sessionId: session.id,
                  orderStatus: payment.order.status,
                  amount: Number(payment.amount),
                  requiresRefundReview: true,
                },
              },
            });
            await tx.businessEvent.create({
              data: {
                eventName: "PAYMENT_AFTER_CANCELLATION",
                aggregateType: "ORDER",
                aggregateId: payment.orderId,
                payload: {
                  orderNumber: payment.order.orderNumber,
                  orderStatus: payment.order.status,
                  amount: Number(payment.amount),
                  currency: payment.currency,
                  message: "Payment succeeded after cancellation/expiry; refund review required.",
                },
              },
            });
            await tx.webhookEvent.upsert({
              where: { eventId: event.id },
              create: {
                eventId: event.id,
                provider: "CREDIT_CARD",
                payload: json as Prisma.InputJsonValue,
                processed: true,
              },
              update: { processed: true },
            });
            return { status: "REQUIRES_REFUND_REVIEW" };
          }
          if (!["PENDING", "PAYMENT_PENDING", "AUTHORIZED"].includes(payment.order.status))
            throw new ApiError(
              409,
              "ORDER_NOT_PAYABLE",
              "Order requires payment reconciliation",
            );
          try {
            await InventoryService.commitOrderInventory(payment.orderId, tx);
          } catch (invErr: any) {
            if (invErr?.code === "RESERVATION_EXPIRED" || invErr?.code === "INSUFFICIENT_STOCK") {
              await tx.payment.update({
                where: { id: payment.id },
                data: {
                  status: "CAPTURED",
                  gatewayPaymentIntentId: session.payment_intent || undefined,
                },
              });
              await tx.businessEvent.create({
                data: {
                  eventName: "LATE_PAYMENT_STOCK_CONFLICT",
                  aggregateType: "ORDER",
                  aggregateId: payment.orderId,
                  payload: {
                    orderNumber: payment.order.orderNumber,
                    reason: invErr.message,
                    requiresRefundReview: true,
                  },
                },
              });
              await tx.webhookEvent.upsert({
                where: { eventId: event.id },
                create: {
                  eventId: event.id,
                  provider: "CREDIT_CARD",
                  payload: json as Prisma.InputJsonValue,
                  processed: true,
                },
                update: { processed: true },
              });
              return { status: "REQUIRES_REFUND_REVIEW" };
            }
            throw invErr;
          }
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: "CAPTURED",
              gatewayPaymentIntentId: session.payment_intent || undefined,
            },
          });
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: "PAID" },
          });
          await LoyaltyService.commitOrderRedemption(payment.orderId, tx);
          await LoyaltyService.awardOrderPoints(payment.orderId, tx);
        }
      } else if (payment.status !== "CAPTURED") {
        await InventoryService.releaseOrderReservations(payment.orderId, tx);
        await LoyaltyService.releaseOrderRedemption(payment.orderId, tx);
        await PromotionService.releaseOrderRedemptions(payment.orderId, tx);
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "CANCELLED" },
        });
        await tx.order.updateMany({
          where: {
            id: payment.orderId,
            status: { in: ["PENDING", "PAYMENT_PENDING"] },
          },
          data: { status: "CANCELLED" },
        });
      }
      await tx.webhookEvent.upsert({
        where: { eventId: event.id },
        create: {
          eventId: event.id,
          provider: "CREDIT_CARD",
          payload: json as Prisma.InputJsonValue,
          processed: true,
        },
        update: { processed: true },
      });
      return { status: "PROCESSED" };
    }, { maxWait: 15000, timeout: 45000 });
  }

  /** Issue a provider-backed, idempotent full or partial refund and reconcile internal state. */
  static async refundOrder(
    orderId: string,
    reason = "Order refund",
    options?: { amountAed?: number; idempotencyKey?: string; actorId?: string },
  ) {
    // Existing captured payments must remain refundable even if admin pauses new checkouts.
    if (!stripeCredentialsValid()) throw new ApiError(503, "PAYMENTS_UNAVAILABLE", "Stripe is not configured");

    const { payment, refundAmount, alreadyRefunded } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const captured = await tx.payment.findFirst({
        where: {
          orderId,
          status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] },
          gatewayPaymentIntentId: { not: null },
        },
        include: { events: true },
        orderBy: { createdAt: "desc" },
      });
      if (!captured?.gatewayPaymentIntentId) {
        throw new ApiError(409, "REFUND_REFERENCE_MISSING", "The captured payment cannot be reconciled for refund");
      }

      const prevRefunded = captured.events
        .filter((ev) => ev.eventType === "REFUND_SUCCEEDED" || ev.eventType === "REFUND_PENDING")
        .reduce((sum, ev) => {
          const amt = Number((ev.payload as any)?.amount ?? 0);
          return sum + (Number.isFinite(amt) ? amt : 0);
        }, 0);
      const capturedTotal = Number(captured.amount);
      const remaining = Number(Math.max(0, capturedTotal - prevRefunded).toFixed(2));
      if (remaining <= 0) {
        throw new ApiError(409, "ALREADY_REFUNDED", "Captured payment has already been fully refunded.");
      }
      const requested =
        options?.amountAed !== undefined && Number.isFinite(options.amountAed) && options.amountAed > 0
          ? Number(options.amountAed.toFixed(2))
          : remaining;
      if (requested > remaining + 0.01) {
        throw new ApiError(
          400,
          "REFUND_EXCEEDS_CAPTURED",
          `Requested refund (${requested} ${captured.currency}) exceeds remaining refundable balance (${remaining} ${captured.currency}).`,
        );
      }

      return {
        payment: captured,
        refundAmount: Math.min(requested, remaining),
        alreadyRefunded: prevRefunded,
      };
    }, { maxWait: 15000, timeout: 45000 });

    const amountFils = Math.round(refundAmount * 100);
    if (amountFils <= 0) {
      throw new ApiError(400, "INVALID_REFUND_AMOUNT", "Refund amount must be positive.");
    }

    const idemKey =
      options?.idempotencyKey ||
      `muschio-refund-${payment.id}-${amountFils}-${Math.round(alreadyRefunded * 100)}`;

    const pairs = resolveConfiguredStripePairs();
    const refundSecretKey =
      payment.gatewayReference?.startsWith("cs_test_") && pairs.test.valid
        ? pairs.test.secretKey
        : payment.gatewayReference?.startsWith("cs_live_") && !pairs.nonProduction && pairs.live.valid
          ? pairs.live.secretKey
          : undefined;
    let refund: any;
    try {
      refund = await stripeJsonRequest(
        "refunds",
        new URLSearchParams({
          payment_intent: payment.gatewayPaymentIntentId!,
          amount: String(amountFils),
        }),
        idemKey,
        refundSecretKey,
      );
    } catch (err: any) {
      await prisma.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: "REFUND_FAILED",
          payload: { amount: refundAmount, reason, error: err?.message || "Stripe refund failed" },
        },
      }).catch(() => null);
      throw err;
    }

    if (refund.status === "pending") {
      await prisma.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: "REFUND_PENDING",
          payload: {
            refundId: typeof refund.id === "string" ? refund.id : null,
            amount: refundAmount,
            reason,
            actorId: options?.actorId || null,
          },
        },
      });
      return {
        status: "PENDING" as const,
        refundId: refund.id,
        amount: refundAmount,
        currency: payment.currency,
        providerConfirmed: false,
      };
    }

    if (refund.status !== "succeeded") {
      await prisma.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: "REFUND_FAILED",
          payload: {
            refundId: typeof refund.id === "string" ? refund.id : null,
            amount: refundAmount,
            status: refund.status,
            reason,
          },
        },
      }).catch(() => null);
      throw new ApiError(409, "REFUND_FAILED", `Stripe refund ended with status: ${refund.status}`);
    }

    const totalAfter = Number((alreadyRefunded + refundAmount).toFixed(2));
    const isFullRefund = totalAfter >= Number(payment.amount) - 0.01;

    const result = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: { status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED" },
      });
      const updatedOrder = isFullRefund
        ? await tx.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } })
        : await tx.order.findUnique({ where: { id: orderId } });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: "REFUND_SUCCEEDED",
          payload: {
            refundId: typeof refund.id === "string" ? refund.id : null,
            amount: refundAmount,
            totalRefunded: totalAfter,
            reason,
            actorId: options?.actorId || null,
          },
        },
      });
      if (isFullRefund) {
        await LoyaltyService.refundOrderRedemption(orderId, tx);
      }
      return {
        status: "SUCCEEDED" as const,
        refundId: refund.id,
        amount: refundAmount,
        totalRefunded: totalAfter,
        currency: payment.currency,
        providerConfirmed: true,
        payment: updatedPayment,
        order: updatedOrder,
      };
    }, { maxWait: 15000, timeout: 45000 });

    if (isFullRefund) {
      await LoyaltyService.reverseOrderPoints(orderId, reason).catch((err) =>
        console.error("Failed to reverse earned loyalty points after refund:", err),
      );
    }
    return result;
  }

  /**
   * Explicitly records a manual refund confirmation for COD / offline payments.
   * Never impersonates a Stripe provider refund.
   */
  static async recordManualRefund(params: {
    orderId: string;
    amountAed?: number;
    reason: string;
    confirmationReference?: string;
    actorId?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${params.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: params.orderId },
        include: { payments: { include: { events: true }, orderBy: { createdAt: "desc" } } },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const payment = order.payments[0];
      if (!payment) throw new ApiError(409, "PAYMENT_MISSING", "No payment record on order");
      if (STRIPE_PROVIDERS.includes(payment.provider) && payment.gatewayPaymentIntentId) {
        throw new ApiError(409, "USE_STRIPE_REFUND", "Stripe card/wallet payments must be refunded through Stripe, not manual confirmation.");
      }

      const prevRefunded = payment.events
        .filter((ev) => ev.eventType === "MANUAL_REFUND_CONFIRMED" || ev.eventType === "REFUND_SUCCEEDED")
        .reduce((sum, ev) => sum + Number((ev.payload as any)?.amount ?? 0), 0);
      const maxTotal = Number(payment.amount || order.totalAmount);
      const remaining = Number(Math.max(0, maxTotal - prevRefunded).toFixed(2));
      if (remaining <= 0) {
        throw new ApiError(409, "ALREADY_REFUNDED", "Order balance has already been refunded.");
      }

      const refundAmount =
        params.amountAed !== undefined && Number.isFinite(params.amountAed) && params.amountAed > 0
          ? Number(params.amountAed.toFixed(2))
          : remaining;
      if (refundAmount > remaining + 0.01) {
        throw new ApiError(400, "REFUND_EXCEEDS_CAPTURED", `Refund exceeds remaining amount (${remaining} ${order.currency}).`);
      }

      const totalAfter = Number((prevRefunded + refundAmount).toFixed(2));
      const isFull = totalAfter >= maxTotal - 0.01;

      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: { status: isFull ? "REFUNDED" : "PARTIALLY_REFUNDED" },
      });
      const updatedOrder = isFull
        ? await tx.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } })
        : order;

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: "MANUAL_REFUND_CONFIRMED",
          payload: {
            amount: refundAmount,
            totalRefunded: totalAfter,
            reason: params.reason,
            confirmationReference: params.confirmationReference || "MANUAL_OPERATOR_CONFIRMATION",
            method: payment.provider,
            providerConfirmed: false,
            actorId: params.actorId || null,
          },
        },
      });
      if (isFull) {
        await LoyaltyService.refundOrderRedemption(order.id, tx);
      }

      return {
        status: "MANUAL_CONFIRMED" as const,
        amount: refundAmount,
        totalRefunded: totalAfter,
        currency: order.currency,
        providerConfirmed: false,
        payment: updatedPayment,
        order: updatedOrder,
      };
    }, { maxWait: 15000, timeout: 45000 }).then(async (res) => {
      if (res.payment.status === "REFUNDED") {
        await LoyaltyService.reverseOrderPoints(params.orderId, params.reason).catch(() => null);
      }
      return res;
    });
  }

  /**
   * Authoritative Cash on Delivery settlement recording (Phase 9).
   * Prevents duplicate collection and records collector identity & audit log.
   */
  static async recordCodCollection(params: {
    orderId: string;
    collectionReference?: string;
    notes?: string;
    actor?: { id?: string | null; email?: string | null };
  }) {
    const ref = (params.collectionReference || `COD-${Date.now().toString(36).toUpperCase()}`).trim();
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${params.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: params.orderId },
        include: { payments: { include: { events: true }, orderBy: { createdAt: "desc" } } },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      if (["CANCELLED", "REFUNDED"].includes(order.status)) {
        throw new ApiError(409, "ORDER_NOT_COLLECTIBLE", `Cannot collect COD on a ${order.status} order.`);
      }

      const codPayment = order.payments.find((p) => p.provider === "CASH_ON_DELIVERY") || order.payments[0];
      if (!codPayment || codPayment.provider !== "CASH_ON_DELIVERY") {
        throw new ApiError(409, "NOT_COD_ORDER", "This order does not use Cash on Delivery.");
      }
      if (codPayment.status === "CAPTURED" || codPayment.status === "REFUNDED" || codPayment.status === "PARTIALLY_REFUNDED") {
        throw new ApiError(409, "ALREADY_COLLECTED", "COD collection has already been recorded for this order.");
      }

      const updatedPayment = await tx.payment.update({
        where: { id: codPayment.id },
        data: {
          status: "CAPTURED",
          gatewayReference: ref,
        },
      });

      const updatedOrder =
        order.status === "PENDING" || order.status === "PAYMENT_PENDING"
          ? await tx.order.update({ where: { id: order.id }, data: { status: "PAID" } })
          : order;

      await tx.paymentEvent.create({
        data: {
          paymentId: codPayment.id,
          eventType: "COD_COLLECTED",
          payload: {
            amount: Number(codPayment.amount),
            currency: codPayment.currency,
            collectionReference: ref,
            notes: params.notes || null,
            collectedById: params.actor?.id || null,
            collectedByEmail: params.actor?.email || null,
            collectedAt: new Date().toISOString(),
          },
        },
      });

      await tx.businessEvent.create({
        data: {
          eventName: "COD_COLLECTED",
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            amount: Number(codPayment.amount),
            currency: codPayment.currency,
            collectionReference: ref,
            collectedByEmail: params.actor?.email || null,
          },
        },
      });

      await LoyaltyService.awardOrderPoints(order.id, tx);

      if (params.actor?.id) {
        await tx.auditLog.create({
          data: {
            adminUserId: params.actor.id,
            action: "COD_COLLECTION_RECORDED",
            resourceType: "ORDER",
            resourceId: order.id,
            diff: {
              paymentId: codPayment.id,
              amount: Number(codPayment.amount),
              collectionReference: ref,
            } as any,
          },
        });
      }

      return {
        status: "CAPTURED" as const,
        collectionReference: ref,
        amount: Number(codPayment.amount),
        currency: codPayment.currency,
        payment: updatedPayment,
        order: updatedOrder,
      };
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Masked operational payment health snapshot for Admin Panel (zero secrets exposed).
   */
  static async getHealthSnapshot() {
    const availability = await this.getEffectiveAvailability();
    const pairs = resolveConfiguredStripePairs();
    const creds = resolveStripeCredentials(availability.stripeRequestedMode);
    const activePair =
      creds.activeMode === "LIVE"
        ? pairs.live
        : creds.activeMode === "TEST"
          ? pairs.test
          : null;
    const secretKeyPresent = activePair
      ? activePair.secretPresent
      : pairs.test.secretPresent || pairs.live.secretPresent;
    const webhookSecretPresent = activePair
      ? activePair.webhookPresent
      : pairs.test.webhookPresent || pairs.live.webhookPresent;
    const publishableKeyPresent = activePair
      ? activePair.publishablePresent
      : pairs.test.publishablePresent || pairs.live.publishablePresent;
    const storefrontUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.STOREFRONT_URL || "";
    const httpsReady = storefrontUrl.startsWith("https://");

    const [latestWebhook, latestCaptured, latestFailed, latestRefund] = await Promise.all([
      prisma.webhookEvent.findFirst({
        where: { provider: { in: ["CREDIT_CARD", "STRIPE", "APPLE_PAY", "GOOGLE_PAY"] } },
        orderBy: { createdAt: "desc" },
        select: { eventId: true, processed: true, error: true, createdAt: true },
      }).catch(() => null),
      prisma.payment.findFirst({
        where: { status: "CAPTURED" },
        orderBy: { updatedAt: "desc" },
        select: { id: true, provider: true, amount: true, currency: true, updatedAt: true },
      }).catch(() => null),
      prisma.payment.findFirst({
        where: { status: "FAILED" },
        orderBy: { updatedAt: "desc" },
        select: { id: true, provider: true, amount: true, currency: true, updatedAt: true },
      }).catch(() => null),
      prisma.paymentEvent.findFirst({
        where: { eventType: { startsWith: "REFUND_" } },
        orderBy: { createdAt: "desc" },
        select: { id: true, eventType: true, createdAt: true },
      }).catch(() => null),
    ]);

    const warnings: string[] = [];
    if (creds.liveBlockedOutsideProd) {
      warnings.push("Live Stripe keys are blocked in development and preview environments. Configure Stripe test keys or switch mode to TEST/AUTO.");
    }
    if (availability.stripeRequestedMode === "TEST" && !pairs.test.valid) {
      warnings.push("Admin selected Stripe TEST mode, but STRIPE_TEST_SECRET_KEY / STRIPE_TEST_WEBHOOK_SECRET are missing or invalid.");
    } else if (availability.stripeRequestedMode === "LIVE" && !pairs.nonProduction && !pairs.live.valid) {
      warnings.push("Admin selected Stripe LIVE mode, but STRIPE_LIVE_SECRET_KEY / STRIPE_LIVE_WEBHOOK_SECRET are missing or invalid.");
    }
    if (!availability.stripeCredentialsConfigured) {
      warnings.push("Stripe secret/webhook keys are missing or invalid in server environment variables.");
    }
    if (!availability.stripeDeploymentEnabled) {
      warnings.push("Deployment safeguard PAYMENTS_ENABLED is false — online payments stay blocked at runtime.");
    }
    if (availability.allDisabled) {
      warnings.push("CRITICAL: All payment methods are currently disabled. Customers cannot place any orders.");
    }
    if (!httpsReady) {
      warnings.push("Storefront URL is not HTTPS — Apple Pay domain verification and real-device Apple Pay require HTTPS.");
    }
    warnings.push(
      "Hosted Stripe Checkout limitation: Disabling Apple Pay or Google Pay independently in Muschio removes those Express Checkout / radio options on Muschio Checkout, while Stripe's hosted checkout.stripe.com page renders wallet options per your Stripe Dashboard Payment Method settings.",
    );

    return {
      stripeConfigured: availability.stripeCredentialsConfigured,
      stripeMode: availability.stripeMode,
      stripeRequestedMode: availability.stripeRequestedMode,
      testCredentialsConfigured: pairs.test.valid,
      liveCredentialsConfigured: pairs.live.valid,
      testSecretKeyPresent: pairs.test.secretPresent,
      testWebhookSecretPresent: pairs.test.webhookPresent,
      testPublishableKeyPresent: pairs.test.publishablePresent,
      liveSecretKeyPresent: pairs.live.secretPresent,
      liveWebhookSecretPresent: pairs.live.webhookPresent,
      livePublishableKeyPresent: pairs.live.publishablePresent,
      liveBlockedOutsideProduction: creds.liveBlockedOutsideProd,
      isProductionEnvironment: !pairs.nonProduction,
      deploymentPaymentsEnabled: availability.stripeDeploymentEnabled,
      onlinePaymentsOperational: availability.stripeOperational,
      secretKeyPresent,
      webhookSecretPresent,
      publishableKeyPresent,
      webhookVerifiedOnce: Boolean(latestWebhook?.processed),
      httpsReady,
      applePayDomainNote: "Requires verified domain in Stripe Dashboard + HTTPS + compatible Safari/iOS device.",
      googlePayNote: "Requires Stripe account enablement + supported Chrome/Android browser & saved card.",
      effective: availability.effective,
      reasons: availability.reasons,
      allDisabled: availability.allDisabled,
      latestWebhook,
      latestCapturedPayment: latestCaptured
        ? { ...latestCaptured, amount: Number(latestCaptured.amount) }
        : null,
      latestFailedPayment: latestFailed
        ? { ...latestFailed, amount: Number(latestFailed.amount) }
        : null,
      latestRefundEvent: latestRefund,
      refundProcessingOperational: availability.stripeCredentialsConfigured,
      warnings,
      version: availability.version,
    };
  }
}
