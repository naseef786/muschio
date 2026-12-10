import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { OrderStatus, Prisma } from "@prisma/client";
import {
  GuestOrderAccessService,
  isTrustedMutationOrigin,
  parseCookies,
} from "../src/services/guest-order-access.service";
import { NotificationService } from "../src/services/notification.service";
import { SettingsService } from "../src/services/settings.service";
import { isDatabaseConfigured, prisma } from "../src/prisma";

describe("Guest Order Access Security & Anti-Enumeration", () => {
  beforeEach(() => {
    vi.stubEnv(
      "JWT_SECRET",
      "guest-order-access-unit-test-secret-with-more-than-64-characters",
    );
  });

  it("issues multi-order HttpOnly cookies and preserves existing grants without cross-order leakage", async () => {
    const orderAId = randomUUID();
    const orderBId = randomUUID();
    const orderCId = randomUUID();

    const first = GuestOrderAccessService.buildOrderAccessSetCookie(undefined, {
      orderId: orderAId,
      orderNumber: "MSC-2026-900001",
      epoch: 1,
      mode: "CHECKOUT_SESSION",
    });
    expect(first.cookieHeader).toContain("HttpOnly");
    expect(first.cookieHeader).toContain("SameSite=Lax");

    const cookiePairA = first.cookieHeader.split(";")[0]!;
    const second = GuestOrderAccessService.buildOrderAccessSetCookie(cookiePairA, {
      orderId: orderBId,
      orderNumber: "MSC-2026-900002",
      epoch: 2,
      mode: "RECOVERY_SESSION",
    });
    const mergedCookieHeader = second.cookieHeader.split(";")[0]!;

    const authA = await GuestOrderAccessService.authorizeOrderActor({
      order: { id: orderAId, orderNumber: "MSC-2026-900001", guestAccessEpoch: 1 },
      cookieHeader: mergedCookieHeader,
    });
    const authB = await GuestOrderAccessService.authorizeOrderActor({
      order: { id: orderBId, orderNumber: "MSC-2026-900002", guestAccessEpoch: 2 },
      cookieHeader: mergedCookieHeader,
    });
    const authBWrongEpoch = await GuestOrderAccessService.authorizeOrderActor({
      order: { id: orderBId, orderNumber: "MSC-2026-900002", guestAccessEpoch: 3 },
      cookieHeader: mergedCookieHeader,
    });
    const authC = await GuestOrderAccessService.authorizeOrderActor({
      order: { id: orderCId, orderNumber: "MSC-2026-900003", guestAccessEpoch: 1 },
      cookieHeader: mergedCookieHeader,
    });

    expect(authA).toEqual({ authorized: true, mode: "CHECKOUT_SESSION" });
    expect(authB).toEqual({ authorized: true, mode: "RECOVERY_SESSION" });
    expect(authBWrongEpoch.authorized).toBe(false);
    expect(authC.authorized).toBe(false);
  });

  it("detects expired and epoch-revoked guest order tokens cleanly", () => {
    const order = {
      id: randomUUID(),
      orderNumber: "MSC-2026-910001",
      guestEmail: "naseefac786@gmail.com",
      guestAccessEpoch: 1,
    };

    const validToken = NotificationService.signGuestTrackToken(
      order.id,
      order.orderNumber,
      order.guestEmail,
      1,
      24,
    );

    expect(NotificationService.verifyGuestTrackToken(validToken, order)).toBe(true);

    const onRevokedEpoch = NotificationService.inspectGuestTrackToken(validToken, {
      ...order,
      guestAccessEpoch: 2,
    });
    expect(onRevokedEpoch.valid).toBe(false);
    expect(onRevokedEpoch.reason).toBe("REVOKED");

    const signedEmailJwt = GuestOrderAccessService.signEmailOrderLinkToken({
      orderId: order.id,
      orderNumber: order.orderNumber,
      email: order.guestEmail,
      epoch: 1,
      grantType: "EMAIL_LINK",
      expiresInHours: 1,
    });
    expect(
      GuestOrderAccessService.inspectOrderLinkToken(signedEmailJwt, order).valid,
    ).toBe(true);
    expect(
      GuestOrderAccessService.inspectOrderLinkToken(signedEmailJwt, {
        ...order,
        guestAccessEpoch: 2,
      }),
    ).toEqual({ valid: false, reason: "REVOKED" });
  });

  it("enforces same-origin CSRF checks on cookie-authenticated mutations", () => {
    expect(
      isTrustedMutationOrigin({
        origin: "http://localhost:3000",
        host: "localhost:3000",
      }),
    ).toBe(true);
    expect(
      isTrustedMutationOrigin({
        origin: "https://evil-attacker.example",
        host: "www.muschio.ae",
      }),
    ).toBe(false);
    expect(
      isTrustedMutationOrigin({
        referer: "https://evil-attacker.example/phish.html",
        host: "www.muschio.ae",
      }),
    ).toBe(false);
  });

  it("renders dynamic HTML receipts in EN and AR RTL without hardcoded fake TRN when unset", () => {
    const htmlEn = GuestOrderAccessService.renderReceiptHtml({
      order: {
        orderNumber: "MSC-2026-999111",
        status: "PAID",
        currency: "AED",
        subtotal: 500,
        discountAmount: 50,
        shippingAmount: 0,
        taxAmount: 21.43,
        totalAmount: 450,
        paymentMethod: "CREDIT_CARD",
        paymentStatus: "CAPTURED",
        customerEmail: "naseefac786@gmail.com",
        items: [
          {
            productNameEn: "Oud Royale Extrait",
            productNameAr: "عود رويال",
            brandName: "Muschio",
            sizeLabel: "100ml",
            quantity: 1,
            unitPrice: 500,
            totalPrice: 500,
          },
        ],
      },
      policy: {
        legalEntityNameEn: "Muschio Trading LLC",
        legalEntityNameAr: "شركة مسكيو للتجارة",
        companyTrn: "",
        returnWindowDays: 14,
        allowGuestCancellationBeforeDispatch: true,
        allowGuestReturnsAfterDelivery: true,
        guestSessionExpiryHours: 48,
        guestEmailLinkExpiryHours: 168,
        guestOtpExpiryMinutes: 15,
        maxReturnEvidenceImages: 6,
        supportPhone: "+971 54 373 1674",
        supportEmail: "concierge@muschio.ae",
        version: 1,
      },
      locale: "en",
    });

    expect(htmlEn).toContain("MSC-2026-999111");
    expect(htmlEn).toContain("Muschio Trading LLC");
    expect(htmlEn).not.toContain("100492817200003");
    expect(htmlEn).not.toContain("VAT TRN:");
    expect(htmlEn).not.toContain("COD Service Fee");

    const htmlAr = GuestOrderAccessService.renderReceiptHtml({
      order: {
        orderNumber: "MSC-2026-999111",
        status: "PAID",
        currency: "AED",
        totalAmount: 450,
        items: [],
      },
      policy: {
        legalEntityNameEn: "Muschio Trading LLC",
        legalEntityNameAr: "شركة مسكيو للتجارة",
        companyTrn: "100999888777666",
        returnWindowDays: 14,
        allowGuestCancellationBeforeDispatch: true,
        allowGuestReturnsAfterDelivery: true,
        guestSessionExpiryHours: 48,
        guestEmailLinkExpiryHours: 168,
        guestOtpExpiryMinutes: 15,
        maxReturnEvidenceImages: 6,
        supportPhone: "+971 54 373 1674",
        supportEmail: "concierge@muschio.ae",
        version: 1,
      },
      locale: "ar",
    });

    expect(htmlAr).toContain('dir="rtl"');
    expect(htmlAr).toContain("شركة مسكيو للتجارة");
    expect(htmlAr).toContain("100999888777666");
  });

  it("parses cookie headers safely including encoded values", () => {
    const parsed = parseCookies("foo=bar%20baz; muschio_order_access=abc.def.ghi");
    expect(parsed.foo).toBe("bar baz");
    expect(parsed.muschio_order_access).toBe("abc.def.ghi");
  });
});

describe.skipIf(!isDatabaseConfigured)(
  "Guest Order Recovery, Lockout, Single-Use Links & Epoch Revocation (DB Integration)",
  () => {
    const createdOrderIds: string[] = [];

    afterAll(async () => {
      const orders = createdOrderIds.length > 0
        ? await prisma.order.findMany({
            where: { id: { in: createdOrderIds } },
            select: { shippingAddressId: true },
          })
        : [];
      const addrIds = orders.map((o) => o.shippingAddressId).filter(Boolean);
      if (createdOrderIds.length > 0) {
        await prisma.guestOrderRecoveryChallenge
          .deleteMany({ where: { orderId: { in: createdOrderIds } } })
          .catch(() => null);
        await prisma.businessEvent
          .deleteMany({ where: { aggregateId: { in: createdOrderIds } } })
          .catch(() => null);
        await prisma.orderItem
          .deleteMany({ where: { orderId: { in: createdOrderIds } } })
          .catch(() => null);
        await prisma.payment
          .deleteMany({ where: { orderId: { in: createdOrderIds } } })
          .catch(() => null);
        await prisma.order
          .deleteMany({ where: { id: { in: createdOrderIds } } })
          .catch(() => null);
        if (addrIds.length > 0) {
          await prisma.address.deleteMany({ where: { id: { in: addrIds } } }).catch(() => null);
        }
      }
      await prisma.$disconnect();
    });

    it("supports read-only authorization check on existing MSC-2026-351812 without mutating it", async () => {
      const existing = await prisma.order.findUnique({
        where: { orderNumber: "MSC-2026-351812" },
        select: {
          id: true,
          orderNumber: true,
          guestEmail: true,
          guestAccessEpoch: true,
        },
      });
      if (!existing) return;

      const unauth = await GuestOrderAccessService.authorizeOrderActor({
        order: existing,
      });
      expect(unauth.authorized).toBe(false);

      const policy = await SettingsService.getPolicySettings();
      expect(policy.returnWindowDays).toBeGreaterThanOrEqual(0);
    }, 25000);

    it("issues OTP + single-use magic link, blocks anti-enumeration mismatches, enforces 5-attempt lockout, and revokes epoch cleanly", async () => {
      const orderNumber = `MSC-2026-${Math.floor(700000 + Math.random() * 299999)}`;
      const order = await prisma.order.create({
        data: {
          orderNumber,
          guestEmail: "naseefac786@gmail.com",
          status: OrderStatus.PENDING,
          currency: "AED",
          subtotal: new Prisma.Decimal(450),
          discountAmount: new Prisma.Decimal(0),
          taxAmount: new Prisma.Decimal(21.43),
          shippingAmount: new Prisma.Decimal(0),
          totalAmount: new Prisma.Decimal(450),
          shippingAddress: {
            create: {
              fullName: "Test Guest Buyer",
              phone: "+971500000001",
              streetAddress: "Downtown Dubai",
              city: "Dubai",
              emirateState: "Dubai",
              countryCode: "AE",
              postalCode: "00000",
            },
          },
        },
      });
      createdOrderIds.push(order.id);

      // 1. Wrong email returns identical accepted response without dispatching OTP
      let dispatchedForWrongEmail = false;
      const wrongEmailRes = await GuestOrderAccessService.requestRecoveryChallenge({
        orderNumber,
        email: "attacker@example.com",
        dispatchEmail: async () => {
          dispatchedForWrongEmail = true;
        },
      });
      expect(wrongEmailRes.accepted).toBe(true);
      expect(dispatchedForWrongEmail).toBe(false);

      // 2. Correct email issues OTP & one-time magic token
      let capturedOtp = "";
      let capturedMagicUrl = "";
      await GuestOrderAccessService.requestRecoveryChallenge({
        orderNumber,
        email: "NASEEFAC786@gmail.com",
        locale: "en",
        dispatchEmail: async (ctx) => {
          capturedOtp = ctx.otpCode;
          capturedMagicUrl = ctx.magicLinkUrl;
        },
      });
      expect(capturedOtp).toMatch(/^\d{6}$/);
      const magicToken = new URL(capturedMagicUrl).searchParams.get("recovery")!;
      expect(magicToken.length).toBeGreaterThan(20);

      // 3. Verify OTP succeeds once & prevents replay
      const verified = await GuestOrderAccessService.verifyRecoveryOtp({
        orderNumber,
        email: "naseefac786@gmail.com",
        otp: capturedOtp,
      });
      expect(verified.orderId).toBe(order.id);
      expect(verified.mode).toBe("RECOVERY_SESSION");

      await expect(
        GuestOrderAccessService.verifyRecoveryOtp({
          orderNumber,
          email: "naseefac786@gmail.com",
          otp: capturedOtp,
        }),
      ).rejects.toMatchObject({ statusCode: 401 });

      // Previous single-use magic link from the same consumed challenge cannot be replayed
      await expect(
        GuestOrderAccessService.exchangeAccessOrMagicToken({
          token: magicToken,
          orderNumber,
        }),
      ).rejects.toMatchObject({ code: "ORDER_LINK_USED" });

      // 4. Issue a fresh challenge (backdating createdAt to bypass 45s resend cooldown) & test brute-force lockout + epoch revocation
      await prisma.guestOrderRecoveryChallenge.updateMany({
        where: { orderId: order.id },
        data: { createdAt: new Date(Date.now() - 120_000) },
      });
      let secondOtp = "";
      await GuestOrderAccessService.requestRecoveryChallenge({
        orderNumber,
        email: "naseefac786@gmail.com",
        dispatchEmail: async (ctx) => {
          secondOtp = ctx.otpCode;
        },
      });

      const badOtp = secondOtp === "000000" ? "111111" : "000000";
      for (let i = 0; i < 4; i++) {
        await expect(
          GuestOrderAccessService.verifyRecoveryOtp({
            orderNumber,
            email: "naseefac786@gmail.com",
            otp: badOtp,
          }),
        ).rejects.toMatchObject({ code: "INVALID_VERIFICATION_CODE" });
      }
      // 5th wrong attempt revokes challenge & returns 429
      await expect(
        GuestOrderAccessService.verifyRecoveryOtp({
          orderNumber,
          email: "naseefac786@gmail.com",
          otp: badOtp,
        }),
      ).rejects.toMatchObject({ code: "OTP_ATTEMPTS_EXCEEDED", statusCode: 429 });

      // 5. Revoke order access epoch invalidates issued recovery cookie immediately
      const grantCookie = GuestOrderAccessService.buildOrderAccessSetCookie(undefined, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        epoch: order.guestAccessEpoch,
        mode: "RECOVERY_SESSION",
      });
      const cookieVal = grantCookie.cookieHeader.split(";")[0]!;
      const beforeRevoke = await GuestOrderAccessService.authorizeOrderActor({
        order,
        cookieHeader: cookieVal,
      });
      expect(beforeRevoke.authorized).toBe(true);

      const revokedOrder = await GuestOrderAccessService.revokeOrderAccess(order.id);
      expect(revokedOrder.guestAccessEpoch).toBeGreaterThan(order.guestAccessEpoch);

      const afterRevoke = await GuestOrderAccessService.authorizeOrderActor({
        order: { ...order, guestAccessEpoch: revokedOrder.guestAccessEpoch },
        cookieHeader: cookieVal,
      });
      expect(afterRevoke.authorized).toBe(false);
    }, 60000);
  },
);
