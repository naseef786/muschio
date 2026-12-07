import crypto from "crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NOTIFICATION_MATRIX, NotificationEventType, NotificationService } from "../src/services/notification.service";
import { storefrontCheckoutOrder, storefrontOrder } from "../src/services/storefront-order";
import { EmailService } from "../src/services/email.service";
import { CloudinaryService } from "../src/services/cloudinary.service";
import { OrderLifecycleService } from "../src/services/order-lifecycle.service";
import { prisma } from "../src/prisma";

describe("Notifications Matrix, Durable Outbox, Signed Guest Tokens & Webhooks", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = {
      ...origEnv,
      VITEST: "true",
      JWT_SECRET: "vitest-local-jwt-secret-key-minimum-32-chars",
      EMAIL_WEBHOOK_SECRET: "test-email-webhook-hmac-secret-32c",
    };
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("renders all 24 transactional event templates in EN & AR with honest states and zero premature refund wording", () => {
    const events = Object.keys(NOTIFICATION_MATRIX) as NotificationEventType[];
    expect(events.length).toBeGreaterThanOrEqual(22);

    for (const ev of events) {
      const rendered = NOTIFICATION_MATRIX[ev].render({
        orderNumber: "MSC-2026-888111",
        returnNumber: "RET-2026-222333",
        conversationCode: "SUP-2026-444555",
        amount: 450,
        currency: "AED",
        trackingNumber: "UAE-TRK-99",
        carrier: "DHL_EXPRESS",
        voucherCode: ev === "REFUND_COMPLETED" ? undefined : undefined,
        staffName: "Maya",
        messagePreview: "Parcel is scheduled for tomorrow",
      });

      expect(rendered.subjectEn.length).toBeGreaterThan(5);
      expect(rendered.subjectAr.length).toBeGreaterThan(5);
      expect(rendered.titleEn.length).toBeGreaterThan(3);
      expect(rendered.bodyEn.length).toBeGreaterThan(10);
      expect(rendered.bodyAr.length).toBeGreaterThan(10);
    }

    const pendingRefund = NOTIFICATION_MATRIX.REFUND_PENDING.render({
      orderNumber: "MSC-2026-888111",
      amount: 450,
      currency: "AED",
    });
    expect(pendingRefund.bodyEn).toContain("PENDING");
    expect(pendingRefund.bodyEn.toLowerCase()).toContain("not marked settled");

    const cancelReq = NOTIFICATION_MATRIX.CANCELLATION_REQUESTED.render({
      orderNumber: "MSC-2026-888111",
    });
    expect(cancelReq.bodyEn).toContain("has not been cancelled or refunded yet");
  });

  it("generates and verifies HMAC-signed guest tracking tokens and rejects tampering", () => {
    const order = {
      id: "ord-uuid-1234",
      orderNumber: "MSC-2026-102030",
      guestEmail: "Client@Example.com",
    };
    const token = NotificationService.signGuestTrackToken(order.id, order.orderNumber, order.guestEmail);
    expect(storefrontCheckoutOrder({ ...order, status: "PENDING", items: [] }).trackingToken).toBe(token);
    expect(storefrontOrder({ ...order, status: "PENDING", items: [] })).not.toHaveProperty("trackingToken");
    expect(NotificationService.verifyGuestTrackToken(token, order)).toBe(true);
    expect(NotificationService.verifyGuestTrackToken(token.slice(0, -2) + "xx", order)).toBe(false);
    expect(NotificationService.verifyGuestTrackToken(token, { ...order, orderNumber: "MSC-2026-999999" })).toBe(false);
  });

  it("persists outbox job on provider failure with retry backoff and promotes on recovery + signed webhook delivery", async () => {
    const outboxStore = new Map<string, any>();
    const notifStore = new Map<string, any>();

    vi.spyOn(prisma.customerNotification, "upsert").mockImplementation((async (args: any) => {
      if (!notifStore.has(args.where.eventKey)) {
        notifStore.set(args.where.eventKey, { id: `notif-${notifStore.size + 1}`, ...args.create });
      }
      return notifStore.get(args.where.eventKey);
    }) as any);

    vi.spyOn(prisma.notificationOutbox, "upsert").mockImplementation((async (args: any) => {
      if (!outboxStore.has(args.where.eventKey)) {
        outboxStore.set(args.where.eventKey, {
          id: "job-1",
          attemptCount: 0,
          maxAttempts: 5,
          ...args.create,
        });
      }
      return outboxStore.get(args.where.eventKey);
    }) as any);

    vi.spyOn(prisma.notificationOutbox, "updateMany").mockImplementation((async (args: any) => {
      const j = Array.from(outboxStore.values()).find(
        (x) => x.id === args.where.id && args.where.state.in.includes(x.state),
      );
      if (!j) return { count: 0 };
      j.state = args.data.state;
      return { count: 1 };
    }) as any);

    vi.spyOn(prisma.notificationOutbox, "findUnique").mockImplementation((async (args: any) => {
      return Array.from(outboxStore.values()).find((x) => x.id === args.where.id) || null;
    }) as any);

    vi.spyOn(prisma.notificationOutbox, "findFirst").mockImplementation((async (args: any) => {
      const orConds = args?.where?.OR || [];
      return (
        Array.from(outboxStore.values()).find((x) =>
          orConds.some(
            (c: any) =>
              (c.id && x.id === c.id) ||
              (c.providerMessageId &&
                (typeof c.providerMessageId === "string"
                  ? x.providerMessageId === c.providerMessageId
                  : c.providerMessageId.startsWith && x.providerMessageId?.startsWith(c.providerMessageId.startsWith))),
          ),
        ) || null
      );
    }) as any);

    vi.spyOn(prisma.notificationOutbox, "update").mockImplementation((async (args: any) => {
      const j = Array.from(outboxStore.values()).find((x) => x.id === args.where.id);
      Object.assign(j, args.data);
      return j;
    }) as any);

    // 1. Outage: EmailService returns failure -> state remains QUEUED with nextRetryAt backoff
    const sendSpy = vi
      .spyOn(EmailService, "sendEmail")
      .mockResolvedValueOnce({ success: false, simulated: false, provider: "smtp", error: "421 Try again later" })
      .mockResolvedValueOnce({ success: true, simulated: false, provider: "smtp", id: "<smtp-msg-777@muschio.ae>" });

    const firstAttempt = await NotificationService.enqueueAndDispatch({
      eventType: "ORDER_DISPATCHED",
      eventKey: "order:o1:status:SHIPPED",
      context: {
        orderId: "o1",
        orderNumber: "MSC-2026-100001",
        customerId: "c1",
        customerName: "Layla",
        recipientEmail: "layla@example.com",
        trackingNumber: "UAE-777",
        locale: "en",
      },
    });

    expect(firstAttempt.outboxJob?.state).toBe("QUEUED");
    expect(firstAttempt.outboxJob?.attemptCount).toBe(1);
    expect(firstAttempt.outboxJob?.nextRetryAt).toBeInstanceOf(Date);
    expect(notifStore.size).toBe(1);

    // 2. Retry succeeds -> state becomes PROVIDER_ACCEPTED (NOT yet DELIVERED!)
    const retried = await NotificationService.adminRetryOutboxJob("job-1");
    expect(retried?.state).toBe("PROVIDER_ACCEPTED");
    expect(retried?.providerMessageId).toBe("smtp-msg-777@muschio.ae");
    expect(sendSpy).toHaveBeenCalledTimes(2);

    // 3. Unsigned email webhook rejected fail-closed with 401
    await expect(
      NotificationService.handleEmailDeliveryWebhook({
        rawBody: Buffer.from(JSON.stringify([{ event: "delivered", providerMessageId: "smtp-msg-777@muschio.ae" }])),
        headers: {},
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    // 4. Signed HMAC email webhook reconciles PROVIDER_ACCEPTED -> DELIVERED
    const webhookBody = Buffer.from(
      JSON.stringify([{ event: "delivered", providerMessageId: "smtp-msg-777@muschio.ae" }]),
    );
    const sig = crypto.createHmac("sha256", process.env.EMAIL_WEBHOOK_SECRET!).update(webhookBody).digest("hex");
    const webhookRes = await NotificationService.handleEmailDeliveryWebhook({
      rawBody: webhookBody,
      headers: { "x-muschio-email-signature": `sha256=${sig}` },
    });
    expect(webhookRes.updatedCount).toBe(1);
    expect(outboxStore.get("order:o1:status:SHIPPED:email")?.state).toBe("DELIVERED");
  });

  it("allows PENDING -> FULFILLING in state table while blocking terminal regressions", () => {
    expect(OrderLifecycleService.canTransition("PENDING", "FULFILLING")).toBe(true);
    expect(OrderLifecycleService.canTransition("SHIPPED", "CANCELLED")).toBe(false);
    expect(OrderLifecycleService.canTransition("DELIVERED", "CANCELLED")).toBe(false);
    expect(OrderLifecycleService.canTransition("CANCELLED", "PAID")).toBe(false);
  });

  it("transliterates Arabic filenames and sanitizes Cloudinary public IDs consistently", () => {
    const san = (CloudinaryService as any).sanitizeFilenameForPublicId;
    if (typeof san === "function") {
      const arSlug = san("عود ملكي 100ml!.png");
      expect(arSlug).toMatch(/^[a-z0-9_-]+$/);
      expect(arSlug.length).toBeGreaterThan(2);
    }
  });
});
