import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  computeOrderItemPricing,
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
  OrderAccessGrantType,
  StorefrontPolicyConfig,
} from "@muschio/types";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import { signingSecret } from "../middleware/storefront-auth";
import { SettingsService } from "./settings.service";
import { EmailService } from "./email.service";

export const ORDER_ACCESS_COOKIE_NAME = "muschio_order_access";
export const GUEST_SESSION_COOKIE_NAME = "muschio_guest_session";

export interface OrderAccessGrant {
  orderId: string;
  orderNumber: string;
  epoch: number;
  mode: OrderAccessGrantType;
  jti: string;
  exp: number;
}

function hmacSecret(): string {
  if (process.env.VITEST && !process.env.JWT_SECRET) {
    return "vitest-local-guest-tracking-secret-32chars";
  }
  return signingSecret("JWT_SECRET");
}

function hashScoped(scope: string, raw: string): string {
  return createHmac("sha256", hmacSecret()).update(`${scope}:${raw}`).digest("hex");
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "utf8");
  const b = Buffer.from(bHex, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function normalizeEmailAddress(email: unknown): string {
  return String(email || "").trim().toLowerCase();
}

export function normalizeOrderNumber(orderNumber: unknown): string {
  return String(orderNumber || "").trim().toUpperCase();
}

export function parseCookies(cookieHeader: string | null | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function shouldUseSecureCookies(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  const site = process.env.NEXT_PUBLIC_SITE_URL || process.env.STOREFRONT_URL || "";
  return site.startsWith("https://");
}

function serializeCookie(name: string, value: string, maxAgeSeconds: number): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (shouldUseSecureCookies()) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function allowedCsrfOrigins(): string[] {
  const raw = [
    process.env.STOREFRONT_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_STOREFRONT_URL,
    process.env.CORS_ORIGIN,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "https://www.muschio.ae",
    "https://muschio.ae",
    "https://muschio.vercel.app",
  ]
    .filter(Boolean)
    .flatMap((entry) => String(entry).split(","));

  const origins = new Set<string>();
  for (const item of raw) {
    try {
      const parsed = new URL(item.trim());
      origins.add(parsed.origin.toLowerCase());
    } catch {
      // ignore invalid
    }
  }
  return Array.from(origins);
}

export function isTrustedMutationOrigin(params: {
  origin?: string | null;
  referer?: string | null;
  host?: string | null;
}): boolean {
  const allowed = allowedCsrfOrigins();
  if (params.host) {
    allowed.push(`http://${params.host.toLowerCase()}`, `https://${params.host.toLowerCase()}`);
  }
  const check = (candidate?: string | null) => {
    if (!candidate) return null;
    try {
      return allowed.includes(new URL(candidate).origin.toLowerCase());
    } catch {
      return false;
    }
  };
  if (params.origin) return Boolean(check(params.origin));
  if (params.referer) return Boolean(check(params.referer));
  // Direct non-browser server/test callers without Origin or Referer
  return true;
}

export class GuestOrderAccessService {
  static parseOrderAccessCookie(cookieValue?: string | null): OrderAccessGrant[] {
    if (!cookieValue) return [];
    try {
      const decoded = jwt.verify(cookieValue, hmacSecret(), {
        algorithms: ["HS256"],
        issuer: "muschio-api",
        audience: "muschio-order-access",
      }) as any;
      if (decoded?.purpose !== "order_access_bundle" || !Array.isArray(decoded.grants)) {
        return [];
      }
      const nowSec = Math.floor(Date.now() / 1000);
      return decoded.grants.filter(
        (g: any) =>
          g &&
          typeof g.orderId === "string" &&
          typeof g.orderNumber === "string" &&
          typeof g.epoch === "number" &&
          typeof g.exp === "number" &&
          g.exp > nowSec,
      );
    } catch {
      return [];
    }
  }

  static signSingleOrderAccessToken(
    grant: Omit<OrderAccessGrant, "jti" | "exp">,
    ttlHours = 48,
  ): { token: string; grant: OrderAccessGrant } {
    const exp = Math.floor(Date.now() / 1000) + Math.max(1, ttlHours) * 3600;
    const fullGrant: OrderAccessGrant = {
      ...grant,
      jti: randomUUID(),
      exp,
    };
    const token = jwt.sign(
      { purpose: "order_access_token", ...fullGrant },
      hmacSecret(),
      {
        algorithm: "HS256",
        issuer: "muschio-api",
        audience: "muschio-order-access",
      },
    );
    return { token, grant: fullGrant };
  }

  static verifySingleOrderAccessToken(token?: string | null): OrderAccessGrant | null {
    if (!token) return null;
    try {
      const decoded = jwt.verify(token, hmacSecret(), {
        algorithms: ["HS256"],
        issuer: "muschio-api",
        audience: "muschio-order-access",
      }) as any;
      if (decoded?.purpose !== "order_access_token" || typeof decoded.orderId !== "string") {
        return null;
      }
      return {
        orderId: decoded.orderId,
        orderNumber: String(decoded.orderNumber || ""),
        epoch: Number(decoded.epoch || 1),
        mode: decoded.mode || "RECOVERY_SESSION",
        jti: String(decoded.jti || ""),
        exp: Number(decoded.exp || 0),
      };
    } catch {
      return null;
    }
  }

  static buildOrderAccessSetCookie(
    existingCookieHeader: string | null | undefined,
    newGrant: Omit<OrderAccessGrant, "jti" | "exp">,
    ttlHours = 48,
  ): { cookieHeader: string; orderAccessToken: string; grant: OrderAccessGrant } {
    const cookies = parseCookies(existingCookieHeader);
    const existing = this.parseOrderAccessCookie(cookies[ORDER_ACCESS_COOKIE_NAME]);
    const { token, grant } = this.signSingleOrderAccessToken(newGrant, ttlHours);
    const merged = [
      grant,
      ...existing.filter((g) => g.orderId !== grant.orderId),
    ].slice(0, 10);
    const maxExp = Math.max(...merged.map((g) => g.exp));
    const maxAgeSec = Math.max(3600, maxExp - Math.floor(Date.now() / 1000));
    const bundleJwt = jwt.sign(
      { purpose: "order_access_bundle", grants: merged },
      hmacSecret(),
      {
        algorithm: "HS256",
        issuer: "muschio-api",
        audience: "muschio-order-access",
        expiresIn: maxAgeSec,
      },
    );
    return {
      cookieHeader: serializeCookie(ORDER_ACCESS_COOKIE_NAME, bundleJwt, maxAgeSec),
      orderAccessToken: token,
      grant,
    };
  }

  static buildGuestSessionSetCookie(guestSessionJwt: string): string {
    return serializeCookie(GUEST_SESSION_COOKIE_NAME, guestSessionJwt, 30 * 24 * 3600);
  }

  static clearGuestSessionCookie(): string {
    return serializeCookie(GUEST_SESSION_COOKIE_NAME, "", 0);
  }

  static signEmailOrderLinkToken(params: {
    orderId: string;
    orderNumber: string;
    email: string;
    epoch?: number;
    grantType?: "EMAIL_LINK" | "ADMIN";
    expiresInHours?: number;
  }): string {
    const ttlHours = Math.max(1, params.expiresInHours ?? 168);
    return jwt.sign(
      {
        purpose: "order_link",
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        emailHash: hashScoped("email", normalizeEmailAddress(params.email)),
        epoch: Number(params.epoch ?? 1),
        grantType: params.grantType || "EMAIL_LINK",
        jti: randomUUID(),
      },
      hmacSecret(),
      {
        algorithm: "HS256",
        issuer: "muschio-api",
        audience: "muschio-order-link",
        expiresIn: `${ttlHours}h`,
      },
    );
  }

  static inspectOrderLinkToken(
    token: string | null | undefined,
    order: {
      id: string;
      orderNumber: string;
      guestEmail?: string | null;
      guestAccessEpoch?: number | null;
      customer?: { email?: string | null } | null;
    },
  ): {
    valid: boolean;
    reason?: "EXPIRED" | "REVOKED" | "INVALID";
    grantType?: "EMAIL_LINK" | "ADMIN";
  } {
    if (!token || typeof token !== "string") {
      return { valid: false, reason: "INVALID" };
    }
    const trimmed = token.trim();
    const orderEmail = normalizeEmailAddress(order.guestEmail || order.customer?.email);
    const currentEpoch = Number(order.guestAccessEpoch ?? 1);

    if (trimmed.startsWith("v2.")) {
      const parts = trimmed.split(".");
      if (parts.length !== 4 || !orderEmail) {
        return { valid: false, reason: "INVALID" };
      }
      const tokEpoch = Number(parts[1]);
      const tokExp = Number(parts[2]);
      const tokSig = parts[3] || "";
      if (!Number.isSafeInteger(tokEpoch) || !Number.isSafeInteger(tokExp)) {
        return { valid: false, reason: "INVALID" };
      }
      const payload = `v2:${order.id}:${order.orderNumber}:${orderEmail}:${tokEpoch}:${tokExp}`;
      const expectedSig = createHmac("sha256", hmacSecret()).update(payload).digest("hex");
      if (!timingSafeHexEqual(tokSig, expectedSig)) {
        return { valid: false, reason: "INVALID" };
      }
      if (tokEpoch !== currentEpoch) {
        return { valid: false, reason: "REVOKED" };
      }
      if (tokExp < Math.floor(Date.now() / 1000)) {
        return { valid: false, reason: "EXPIRED" };
      }
      return { valid: true, grantType: "EMAIL_LINK" };
    }

    try {
      const claims = jwt.verify(trimmed, hmacSecret(), {
        algorithms: ["HS256"],
        issuer: "muschio-api",
        audience: "muschio-order-link",
      }) as any;

      if (claims?.purpose !== "order_link" || claims.orderId !== order.id) {
        return { valid: false, reason: "INVALID" };
      }
      if (Number(claims.epoch ?? 1) !== currentEpoch) {
        return { valid: false, reason: "REVOKED" };
      }
      const expectedEmailHash = hashScoped("email", orderEmail);
      if (!orderEmail || !timingSafeHexEqual(String(claims.emailHash || ""), expectedEmailHash)) {
        return { valid: false, reason: "INVALID" };
      }
      return {
        valid: true,
        grantType: claims.grantType === "ADMIN" ? "ADMIN" : "EMAIL_LINK",
      };
    } catch (err: any) {
      if (err?.name === "TokenExpiredError") {
        return { valid: false, reason: "EXPIRED" };
      }
      return { valid: false, reason: "INVALID" };
    }
  }

  static async revokeOrderAccess(orderId: string, adminUserId?: string) {
    const updated = await prisma.$transaction(async (tx) => {
      const ord = await tx.order.update({
        where: { id: orderId },
        data: { guestAccessEpoch: { increment: 1 } },
        select: { id: true, orderNumber: true, guestAccessEpoch: true },
      });
      await tx.guestOrderRecoveryChallenge.updateMany({
        where: { orderId: ord.id, revokedAt: null, consumedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.businessEvent.create({
        data: {
          eventName: "ORDER_ACCESS_REVOKED",
          aggregateType: "ORDER",
          aggregateId: ord.id,
          payload: {
            orderNumber: ord.orderNumber,
            newEpoch: ord.guestAccessEpoch,
            adminUserId: adminUserId || null,
          },
        },
      });
      if (adminUserId) {
        await tx.auditLog.create({
          data: {
            adminUserId,
            action: "ORDER_ACCESS_REVOKED",
            resourceType: "ORDER",
            resourceId: ord.id,
            diff: { newEpoch: ord.guestAccessEpoch } as any,
          },
        });
      }
      return ord;
    });
    return updated;
  }

  static async findOrderForPublicIdentifier(identifier: string) {
    const clean = String(identifier || "").trim();
    const upper = clean.toUpperCase();
    if (!clean) return null;

    return prisma.order.findFirst({
      where: {
        OR: [{ orderNumber: clean }, { orderNumber: upper }],
      },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  select: {
                    slug: true,
                    images: true,
                    brand: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        payments: { include: { events: true }, orderBy: { createdAt: "desc" } },
        shippingAddress: true,
        fulfillments: { include: { shipments: true } },
        customer: true,
        returnRequests: {
          include: {
            items: {
              include: {
                orderItem: {
                  include: {
                    variant: {
                      include: {
                        product: true,
                      },
                    },
                  },
                },
                inspection: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
  }

  static async authorizeOrderActor(params: {
    order: {
      id: string;
      orderNumber: string;
      customerId?: string | null;
      guestEmail?: string | null;
      guestAccessEpoch?: number | null;
      customer?: { email?: string | null } | null;
    };
    isAdmin?: boolean;
    customerId?: string | null;
    guestSessionId?: string | null;
    cookieHeader?: string | null;
    orderAccessHeader?: string | null;
    trackToken?: string | null;
  }): Promise<{
    authorized: boolean;
    mode?: OrderAccessGrantType;
    failureReason?: "EXPIRED" | "REVOKED" | "UNAUTHORIZED";
  }> {
    const { order } = params;
    if (params.isAdmin) {
      return { authorized: true, mode: "ADMIN" };
    }
    if (order.customerId && params.customerId && order.customerId === params.customerId) {
      return { authorized: true, mode: "CUSTOMER_ACCOUNT" };
    }

    const currentEpoch = Number(order.guestAccessEpoch ?? 1);

    // 1. Order-scoped header or HttpOnly cookie
    const headerGrant = this.verifySingleOrderAccessToken(params.orderAccessHeader);
    if (
      headerGrant &&
      headerGrant.orderId === order.id &&
      headerGrant.epoch === currentEpoch &&
      headerGrant.exp > Math.floor(Date.now() / 1000)
    ) {
      return { authorized: true, mode: headerGrant.mode };
    }

    const cookies = parseCookies(params.cookieHeader);
    const cookieGrants = this.parseOrderAccessCookie(cookies[ORDER_ACCESS_COOKIE_NAME]);
    const matchingCookieGrant = cookieGrants.find(
      (g) => g.orderId === order.id && g.epoch === currentEpoch,
    );
    if (matchingCookieGrant) {
      return { authorized: true, mode: matchingCookieGrant.mode };
    }

    // 2. Active checkout storefront session (header or HttpOnly guest cookie)
    const candidateSessions = new Set<string>();
    if (params.guestSessionId) candidateSessions.add(params.guestSessionId);
    if (cookies[GUEST_SESSION_COOKIE_NAME]) {
      try {
        const claims = jwt.verify(cookies[GUEST_SESSION_COOKIE_NAME], signingSecret("JWT_SECRET"), {
          algorithms: ["HS256"],
          issuer: "muschio-api",
          audience: "muschio-storefront",
        }) as any;
        if (claims?.purpose === "storefront" && typeof claims.sub === "string") {
          candidateSessions.add(claims.sub);
        }
      } catch {
        // ignore invalid cookie
      }
    }

    // Active checkout session fallback applies only during un-revoked epoch 1
    if (currentEpoch === 1 && candidateSessions.size > 0) {
      const reservation = await prisma.inventoryReservation.findFirst({
        where: {
          orderId: order.id,
          sessionId: { in: Array.from(candidateSessions) },
        },
        select: { id: true },
      });
      if (reservation) {
        return { authorized: true, mode: "CHECKOUT_SESSION" };
      }
    }

    // 3. Explicit signed email/admin link token
    if (params.trackToken) {
      const check = this.inspectOrderLinkToken(params.trackToken, order);
      if (check.valid) {
        return { authorized: true, mode: check.grantType || "EMAIL_LINK" };
      }
      if (check.reason === "EXPIRED") {
        return { authorized: false, failureReason: "EXPIRED" };
      }
      if (check.reason === "REVOKED") {
        return { authorized: false, failureReason: "REVOKED" };
      }
    }

    return { authorized: false, failureReason: "UNAUTHORIZED" };
  }

  static extractAuthorizedOrderIdsFromCookies(cookieHeader: string | null | undefined, orderAccessHeader?: string | null): string[] {
    const ids = new Set<string>();
    const cookies = parseCookies(cookieHeader);
    for (const grant of this.parseOrderAccessCookie(cookies[ORDER_ACCESS_COOKIE_NAME])) {
      ids.add(grant.orderId);
    }
    const headerGrant = this.verifySingleOrderAccessToken(orderAccessHeader);
    if (headerGrant) ids.add(headerGrant.orderId);
    return Array.from(ids);
  }

  static async requestRecoveryChallenge(params: {
    orderNumber: string;
    email: string;
    locale?: "en" | "ar";
    ipAddress?: string;
    dispatchEmail: (ctx: {
      orderId: string;
      orderNumber: string;
      customerId: string | null;
      recipientEmail: string;
      customerName: string;
      otpCode: string;
      magicLinkUrl: string;
      locale: "en" | "ar";
      expiryMinutes: number;
    }) => Promise<void>;
  }): Promise<{ accepted: true; cooldownActive?: boolean }> {
    const cleanOrderNum = normalizeOrderNumber(params.orderNumber);
    const cleanEmail = normalizeEmailAddress(params.email);
    const emailHash = hashScoped("email", cleanEmail);
    const locale: "en" | "ar" = params.locale === "ar" ? "ar" : "en";
    const ipHash = params.ipAddress ? hashScoped("ip", params.ipAddress) : null;

    // Rate-limit total recovery requests per emailHash within 15 minutes
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentEmailChallenges = await prisma.guestOrderRecoveryChallenge.count({
      where: { emailHash, createdAt: { gte: fifteenMinAgo } },
    });
    if (recentEmailChallenges >= 5) {
      return { accepted: true, cooldownActive: true };
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ orderNumber: cleanOrderNum }, { orderNumber: params.orderNumber.trim() }],
      },
      include: { shippingAddress: true, customer: true },
    });

    if (!order) {
      return { accepted: true };
    }

    const ownerEmail = normalizeEmailAddress(order.guestEmail || order.customer?.email);
    if (!ownerEmail || !timingSafeHexEqual(hashScoped("email", ownerEmail), emailHash)) {
      return { accepted: true };
    }

    // Cooldown of 45 seconds between resends for the same order
    const cooldownSince = new Date(Date.now() - 45 * 1000);
    const veryRecent = await prisma.guestOrderRecoveryChallenge.findFirst({
      where: {
        orderId: order.id,
        emailHash,
        createdAt: { gte: cooldownSince },
        revokedAt: null,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });
    if (veryRecent) {
      return { accepted: true, cooldownActive: true };
    }

    const policy = await SettingsService.getPolicySettings().catch(() => null);
    const expiryMinutes = policy?.guestOtpExpiryMinutes ?? 15;
    const otpCode = String(randomInt(100000, 1000000));
    const rawMagicToken = randomBytes(32).toString("base64url");
    const otpHash = hashScoped(`otp:${order.id}:${emailHash}`, otpCode);
    const magicTokenHash = hashScoped("magic", rawMagicToken);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.guestOrderRecoveryChallenge.updateMany({
        where: { orderId: order.id, consumedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.guestOrderRecoveryChallenge.create({
        data: {
          orderId: order.id,
          emailHash,
          otpHash,
          magicTokenHash,
          maxAttempts: 5,
          expiresAt,
          ipAddressHash: ipHash,
        },
      });
      await tx.businessEvent.create({
        data: {
          eventName: "GUEST_RECOVERY_CHALLENGE_CREATED",
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            locale,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
    });

    const baseUrl = (
      process.env.NEXT_PUBLIC_STOREFRONT_URL ||
      process.env.STOREFRONT_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://www.muschio.ae"
    ).replace(/\/+$/, "");

    const magicLinkUrl = `${baseUrl}/${locale}/track?order=${encodeURIComponent(order.orderNumber)}&recovery=${encodeURIComponent(rawMagicToken)}`;

    await params.dispatchEmail({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      recipientEmail: ownerEmail,
      customerName:
        order.shippingAddress?.fullName ||
        order.customer?.firstName ||
        (locale === "ar" ? "عميلنا العزيز" : "Valued Client"),
      otpCode,
      magicLinkUrl,
      locale,
      expiryMinutes,
    });

    return { accepted: true };
  }

  static async verifyRecoveryOtp(params: {
    orderNumber: string;
    email: string;
    otp: string;
  }) {
    const cleanOrderNum = normalizeOrderNumber(params.orderNumber);
    const cleanEmail = normalizeEmailAddress(params.email);
    const emailHash = hashScoped("email", cleanEmail);

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ orderNumber: cleanOrderNum }, { orderNumber: params.orderNumber.trim() }],
      },
      include: { customer: true },
    });

    if (!order) {
      throw new ApiError(401, "INVALID_VERIFICATION_CODE", "We could not verify that order number, email, or code.");
    }

    const challenge = await prisma.guestOrderRecoveryChallenge.findFirst({
      where: {
        orderId: order.id,
        emailHash,
        consumedAt: null,
        revokedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      throw new ApiError(401, "INVALID_VERIFICATION_CODE", "We could not verify that order number, email, or code.");
    }

    if (challenge.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(401, "OTP_EXPIRED", "Your verification code has expired. Request a new code to continue.");
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new ApiError(429, "OTP_ATTEMPTS_EXCEEDED", "Too many failed attempts. Please request a new verification code.");
    }

    const providedHash = hashScoped(`otp:${order.id}:${emailHash}`, params.otp.trim());
    const matches = timingSafeHexEqual(providedHash, challenge.otpHash);

    if (!matches) {
      const nextAttempts = challenge.attempts + 1;
      const exhausted = nextAttempts >= challenge.maxAttempts;
      await prisma.guestOrderRecoveryChallenge.update({
        where: { id: challenge.id },
        data: {
          attempts: { increment: 1 },
          ...(exhausted ? { revokedAt: new Date() } : {}),
        },
      });
      if (exhausted) {
        throw new ApiError(429, "OTP_ATTEMPTS_EXCEEDED", "Too many failed verification attempts. Please request a new verification code.");
      }
      throw new ApiError(401, "INVALID_VERIFICATION_CODE", "Verification code is incorrect. Please check your email and try again.");
    }

    const consumed = await prisma.guestOrderRecoveryChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, revokedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count === 0) {
      throw new ApiError(401, "INVALID_VERIFICATION_CODE", "This verification code has already been used.");
    }

    await prisma.businessEvent.create({
      data: {
        eventName: "GUEST_RECOVERY_VERIFIED",
        aggregateType: "ORDER",
        aggregateId: order.id,
        payload: { orderNumber: order.orderNumber, method: "OTP" },
      },
    }).catch(() => null);

    return { orderId: order.id, orderNumber: order.orderNumber, epoch: order.guestAccessEpoch, mode: "RECOVERY_SESSION" as const };
  }

  static async exchangeAccessOrMagicToken(params: {
    token: string;
    orderNumber?: string;
  }) {
    const raw = String(params.token || "").trim();
    if (!raw) {
      throw new ApiError(400, "TOKEN_REQUIRED", "Access token is required");
    }

    // 1. Check single-use magic token hash first
    const magicHash = hashScoped("magic", raw);
    const challenge = await prisma.guestOrderRecoveryChallenge.findUnique({
      where: { magicTokenHash: magicHash },
      include: { order: { select: { id: true, orderNumber: true, guestAccessEpoch: true } } },
    });

    if (challenge) {
      if (challenge.revokedAt) {
        throw new ApiError(401, "ORDER_LINK_REVOKED", "This verification link is no longer active. Request a new code below.");
      }
      if (challenge.consumedAt) {
        throw new ApiError(401, "ORDER_LINK_USED", "This one-time verification link has already been used. Request a new code below.");
      }
      if (challenge.expiresAt.getTime() <= Date.now()) {
        throw new ApiError(401, "ORDER_LINK_EXPIRED", "This verification link has expired. Verify your order number and email below.");
      }
      if (params.orderNumber && normalizeOrderNumber(params.orderNumber) !== normalizeOrderNumber(challenge.order.orderNumber)) {
        throw new ApiError(401, "INVALID_ACCESS_LINK", "This verification link does not match the requested order.");
      }
      const consumed = await prisma.guestOrderRecoveryChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null, revokedAt: null },
        data: { consumedAt: new Date() },
      });
      if (consumed.count === 0) {
        throw new ApiError(401, "ORDER_LINK_USED", "This verification link has already been used.");
      }
      await prisma.businessEvent.create({
        data: {
          eventName: "GUEST_RECOVERY_VERIFIED",
          aggregateType: "ORDER",
          aggregateId: challenge.order.id,
          payload: { orderNumber: challenge.order.orderNumber, method: "MAGIC_LINK" },
        },
      }).catch(() => null);

      return {
        orderId: challenge.order.id,
        orderNumber: challenge.order.orderNumber,
        epoch: challenge.order.guestAccessEpoch,
        mode: "RECOVERY_SESSION" as const,
      };
    }

    // 2. Otherwise verify signed JWT email/admin order link
    let decodedUnverified: any = null;
    try {
      decodedUnverified = jwt.decode(raw);
    } catch {
      decodedUnverified = null;
    }

    const candidateOrderNum = params.orderNumber || decodedUnverified?.orderNumber;
    const candidateOrderId = decodedUnverified?.orderId;
    if (!candidateOrderNum && !candidateOrderId) {
      throw new ApiError(401, "INVALID_ACCESS_LINK", "Order access link could not be verified.");
    }

    const order = await prisma.order.findFirst({
      where: candidateOrderId
        ? { id: String(candidateOrderId) }
        : { orderNumber: String(candidateOrderNum) },
      select: {
        id: true,
        orderNumber: true,
        guestEmail: true,
        guestAccessEpoch: true,
        customer: { select: { email: true } },
      },
    });

    if (!order) {
      throw new ApiError(401, "INVALID_ACCESS_LINK", "Order access link is invalid.");
    }
    if (params.orderNumber && normalizeOrderNumber(params.orderNumber) !== normalizeOrderNumber(order.orderNumber)) {
      throw new ApiError(401, "INVALID_ACCESS_LINK", "This link does not match the requested order.");
    }

    const inspected = this.inspectOrderLinkToken(raw, order);
    if (!inspected.valid) {
      if (inspected.reason === "EXPIRED") {
        throw new ApiError(401, "ORDER_LINK_EXPIRED", "This secure order link has expired. Verify your order number and email below to continue.");
      }
      if (inspected.reason === "REVOKED") {
        throw new ApiError(401, "ORDER_LINK_REVOKED", "This order link is no longer active. Verify your order number and email below to regain access.");
      }
      throw new ApiError(401, "INVALID_ACCESS_LINK", "We could not verify this order link.");
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      epoch: order.guestAccessEpoch,
      mode: inspected.grantType === "ADMIN" ? ("ADMIN" as const) : ("EMAIL_LINK" as const),
    };
  }

  static renderReceiptHtml(params: {
    order: any;
    policy: StorefrontPolicyConfig;
    locale?: "en" | "ar";
  }): string {
    const { order, policy } = params;
    const isAr = params.locale === "ar";
    const loc: "en" | "ar" = isAr ? "ar" : "en";
    const esc = (v: unknown) => EmailService.escapeHtml(v ?? "");
    const dir = isAr ? "rtl" : "ltr";
    const primaryPayment = order.payments?.[0] || order.paymentDetails || null;
    const paymentMethod = String(order.paymentMethod || primaryPayment?.provider || "CASH_ON_DELIVERY");
    const paymentStatus = String(order.paymentStatus || primaryPayment?.status || "INITIATED");
    const pricing = computeOrderPricingSummary({
      ...order,
      paymentMethod,
      paymentStatus,
    });
    const isCod = pricing.isCod;
    const isPaid = pricing.isPaid;

    const addr = order.shippingAddress || {};
    const addressLines = [
      addr.fullName || order.customerName,
      addr.streetAddress || addr.addressLine1,
      addr.apartment,
      [addr.city, addr.emirateState || addr.stateOrEmirate].filter(Boolean).join(", "),
      addr.countryCode || addr.country || "AE",
      addr.phone || order.customerPhone,
    ].filter(Boolean);

    const itemsRows = (order.items || [])
      .map((item: any) => {
        const ip = computeOrderItemPricing(item);
        const itemTitle = esc(isAr ? item.productNameAr || item.productNameEn : item.productNameEn);
        const itemMeta = [item.brandName, item.sizeLabel].filter(Boolean).map((v) => esc(v)).join(" · ");
        const unitPriceCell = ip.isDiscounted && ip.originalUnitPrice
          ? `<span class="price-orig">${esc(formatOrderMoney(ip.originalUnitPrice, pricing.currency))}</span><span class="price-now">${esc(formatOrderMoney(ip.unitPrice, pricing.currency))}</span>`
          : `<span class="price-now">${esc(formatOrderMoney(ip.unitPrice, pricing.currency))}</span>`;
        const totalPriceCell = ip.isDiscounted && ip.originalTotalPrice
          ? `<span class="price-orig">${esc(formatOrderMoney(ip.originalTotalPrice, pricing.currency))}</span><strong class="price-now">${esc(formatOrderMoney(ip.totalPrice, pricing.currency))}</strong>`
          : `<strong class="price-now">${esc(formatOrderMoney(ip.totalPrice, pricing.currency))}</strong>`;
        return `
          <tr class="item-row">
            <td class="cell-item">
              <div class="item-title">${itemTitle}</div>
              ${itemMeta ? `<div class="item-meta">${itemMeta}</div>` : ""}
            </td>
            <td class="cell-qty" data-label="${esc(isAr ? "الكمية" : "Qty")}">${ip.quantity}</td>
            <td class="cell-unit" data-label="${esc(isAr ? "سعر الوحدة" : "Unit Price")}">${unitPriceCell}</td>
            <td class="cell-total" data-label="${esc(isAr ? "الإجمالي" : "Line Total")}">${totalPriceCell}</td>
          </tr>`;
      })
      .join("");

    const trnLine = policy.companyTrn
      ? `<div><strong>${isAr ? "الرقم الضريبي:" : "VAT TRN:"}</strong> ${esc(policy.companyTrn)}</div>`
      : "";
    const docHeading = isPaid
      ? isAr
        ? "إيصال دفع رسمي"
        : "Official Payment Receipt"
      : isCod
        ? isAr
          ? "ملخص / فاتورة طلب — الدفع عند الاستلام"
          : "Order Summary / Invoice — Due on Delivery"
        : isAr
          ? "ملخص الطلب — بانتظار تأكيد الدفع"
          : "Order Summary — Awaiting Payment";
    const statusBadgeHtml = isPaid
      ? `<span class="status-badge status-paid">${isAr ? "مدفوع" : "PAID"}</span>`
      : isCod
        ? `<span class="status-badge status-unpaid">${isAr ? "غير مدفوع · عند الاستلام" : "UNPAID / COD"}</span>`
        : `<span class="status-badge status-unpaid">${isAr ? "بانتظار الدفع" : "UNPAID"}</span>`;

    return `<!doctype html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(isAr ? `${docHeading} ${order.orderNumber}` : `Muschio ${docHeading} — ${order.orderNumber}`)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #171717;
      margin: 0;
      padding: 28px 16px;
      background: #faf9f6;
      -webkit-text-size-adjust: 100%;
    }
    .card {
      max-width: 780px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e5e0d5;
      padding: 32px;
      border-radius: 2px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid #e5e0d5;
      padding-bottom: 20px;
      margin-bottom: 24px;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand-logo { height: 34px; width: auto; display: block; margin-bottom: 10px; }
    .brand {
      font-family: Georgia, serif;
      font-size: 13px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      line-height: 1.4;
    }
    .doc-heading { font-size: 13px; color: #525252; margin-top: 4px; line-height: 1.5; }
    .status-badge {
      display: inline-block;
      margin-top: 8px;
      padding: 3px 9px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      border-radius: 2px;
    }
    .status-paid { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
    .status-unpaid { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    .meta {
      font-size: 13px;
      color: #525252;
      line-height: 1.75;
      overflow-wrap: anywhere;
    }
    .items-table { width: 100%; border-collapse: collapse; margin: 20px 0 24px; font-size: 13px; }
    .items-table th, .items-table td {
      padding: 12px 10px;
      border-bottom: 1px solid #eee;
      vertical-align: top;
    }
    .items-table th {
      text-align: start;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #6b6b6b;
      border-bottom: 2px solid #d4cfc3;
      white-space: nowrap;
    }
    .items-table th.col-qty, .cell-qty { text-align: center; white-space: nowrap; }
    .items-table th.col-unit, .cell-unit,
    .items-table th.col-total, .cell-total { text-align: end; white-space: nowrap; }
    .item-title {
      font-size: 14px;
      font-weight: 600;
      color: #171717;
      line-height: 1.45;
      overflow-wrap: break-word;
    }
    .item-meta {
      margin-top: 4px;
      font-size: 12px;
      color: #6b6b6b;
      line-height: 1.45;
    }
    .price-orig {
      display: block;
      text-decoration: line-through;
      color: #737373;
      font-size: 11px;
      font-weight: 400;
      white-space: nowrap;
    }
    .price-now { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .summary {
      width: 100%;
      max-width: 360px;
      margin-inline-start: auto;
      font-size: 13px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 16px;
      padding: 8px 0;
      border-bottom: 1px solid #f2efe9;
      line-height: 1.45;
    }
    .summary-row > span:first-child { min-width: 0; }
    .summary-row > span:last-child {
      white-space: nowrap;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
      text-align: end;
    }
    .summary-discount { color: #047857; font-weight: 500; }
    .summary-total {
      font-weight: 700;
      font-size: 16px;
      border-top: 2px solid #171717;
      border-bottom: 0;
      padding-top: 12px;
      margin-top: 4px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 20px;
      margin-top: 24px;
      padding-top: 20px;
      border-top: 1px solid #e5e0d5;
      font-size: 13px;
      line-height: 1.75;
      overflow-wrap: anywhere;
    }
    .grid-block-title {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #6b6b6b;
      margin-bottom: 6px;
    }
    .actions { text-align: center; margin-top: 28px; }
    .print-btn {
      padding: 12px 24px;
      min-height: 44px;
      border: 1px solid #171717;
      background: #171717;
      color: #fff;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      border-radius: 2px;
    }

    @media (max-width: 600px) {
      body { padding: 12px 10px 28px; }
      .card { padding: 20px 16px; }
      .header {
        flex-direction: column;
        gap: 14px;
        padding-bottom: 16px;
        margin-bottom: 18px;
      }
      .items-table { margin: 12px 0 20px; }
      .items-table thead { display: none; }
      .items-table,
      .items-table tbody,
      .items-table tr,
      .items-table td { display: block; width: 100%; }
      .items-table tr.item-row {
        padding: 14px 0;
        border-bottom: 1px solid #e5e0d5;
      }
      .items-table tr.item-row:last-child { border-bottom: 2px solid #d4cfc3; }
      .items-table td {
        border: 0;
        padding: 0;
      }
      .cell-item {
        padding-bottom: 10px;
      }
      .item-title { font-size: 15px; line-height: 1.4; }
      .item-meta { font-size: 13px; margin-top: 3px; }
      .cell-qty,
      .cell-unit,
      .cell-total {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        padding-top: 6px;
        font-size: 13px;
        text-align: end;
      }
      .cell-qty::before,
      .cell-unit::before,
      .cell-total::before {
        content: attr(data-label);
        font-size: 12px;
        color: #6b6b6b;
        font-weight: 400;
        text-align: start;
      }
      .cell-total {
        margin-top: 4px;
        padding-top: 8px;
        border-top: 1px dashed #ece7dd;
        font-size: 14px;
      }
      .cell-unit .price-orig,
      .cell-total .price-orig {
        display: inline;
        margin-inline-end: 6px;
      }
      .summary { max-width: 100%; font-size: 14px; }
      .summary-total { font-size: 15px; }
      .grid { grid-template-columns: 1fr; gap: 16px; }
      .print-btn { width: 100%; }
    }

    @media print {
      body { background: #fff; padding: 0; }
      .card { border: 0; padding: 0; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <img src="/brand/muschio-wordmark.png" alt="${esc(isAr ? policy.legalEntityNameAr : policy.legalEntityNameEn)}" class="brand-logo" />
        <div class="brand">${esc(isAr ? policy.legalEntityNameAr : policy.legalEntityNameEn)}</div>
        <div class="doc-heading">${esc(docHeading)}</div>
        ${statusBadgeHtml}
        ${trnLine ? `<div class="meta" style="margin-top:6px;">${trnLine}</div>` : ""}
      </div>
      <div class="meta">
        <div><strong>${isAr ? "رقم الطلب:" : "Order Number:"}</strong> ${esc(order.orderNumber)}</div>
        <div><strong>${isAr ? "التاريخ:" : "Order Date:"}</strong> ${esc(new Date(order.createdAt || Date.now()).toLocaleString(isAr ? "ar-AE" : "en-GB", { timeZone: "Asia/Dubai" }))}</div>
        <div><strong>${isAr ? "حالة الطلب:" : "Order Status:"}</strong> ${esc(order.status)}</div>
      </div>
    </div>

    <table class="items-table">
      <thead>
        <tr>
          <th>${isAr ? "المنتج" : "Item"}</th>
          <th class="col-qty">${isAr ? "الكمية" : "Qty"}</th>
          <th class="col-unit">${isAr ? "سعر الوحدة" : "Unit Price"}</th>
          <th class="col-total">${isAr ? "الإجمالي" : "Line Total"}</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
    </table>

    <div class="summary">
      <div class="summary-row"><span>${isAr ? "المجموع الفرعي" : "Subtotal"}</span><span>${esc(formatOrderMoney(pricing.subtotal, pricing.currency))}</span></div>
      ${
        pricing.hasDiscount
          ? pricing.discounts.length > 1
            ? pricing.discounts
                .filter((d) => d.amountMinor > 0)
                .map(
                  (d) =>
                    `<div class="summary-row summary-discount"><span>${esc(
                      formatOrderDiscountLabel(
                        {
                          discountCode: d.code,
                          discountLabelEn: d.labelEn,
                          discountLabelAr: d.labelAr,
                          discountType: d.type,
                        },
                        loc,
                      ),
                    )}</span><span>${esc(formatOrderMoney(d.amount, pricing.currency, { negative: true }))}</span></div>`,
                )
                .join("")
            : `<div class="summary-row summary-discount"><span>${esc(formatOrderDiscountLabel(pricing, loc))}</span><span>${esc(formatOrderMoney(pricing.discount, pricing.currency, { negative: true }))}</span></div>`
          : ""
      }
      <div class="summary-row"><span>${isAr ? "الشحن" : "Shipping"}</span><span>${pricing.isFreeShipping ? (isAr ? "مجاني" : "Free") : esc(formatOrderMoney(pricing.shipping, pricing.currency))}</span></div>
      ${pricing.hasCodFee ? `<div class="summary-row"><span>${isAr ? "رسوم الدفع عند الاستلام" : "COD Service Fee"}</span><span>${esc(formatOrderMoney(pricing.codFee, pricing.currency))}</span></div>` : ""}
      <div class="summary-row"><span>${esc(formatOrderVatLabel(pricing, loc))}</span><span>${esc(formatOrderMoney(pricing.tax, pricing.currency))}</span></div>
      <div class="summary-row summary-total"><span>${isPaid ? (isAr ? "المجموع المدفوع" : "Total Paid") : isCod ? (isAr ? "المستحق عند الاستلام" : "Amount Due on Delivery") : (isAr ? "المجموع الكلي" : "Grand Total")}</span><span>${esc(formatOrderMoney(pricing.total, pricing.currency))}</span></div>
    </div>

    <div class="grid">
      <div>
        <strong class="grid-block-title">${isAr ? "عنوان التوصيل" : "Shipping Destination"}</strong>
        ${addressLines.map((line) => esc(line)).join("<br />")}
      </div>
      <div>
        <strong class="grid-block-title">${isAr ? "تفاصيل الدفع" : "Payment Details"}</strong>
        ${isAr ? "الوسيلة:" : "Method:"} ${esc(paymentMethod)}<br />
        ${isAr ? "الحالة:" : "Status:"} ${esc(isPaid ? "CAPTURED / PAID" : isCod ? "UNPAID / DUE ON DELIVERY" : paymentStatus)}<br />
        ${order.customerEmail ? `${isAr ? "البريد:" : "Email:"} ${esc(order.customerEmail)}` : ""}
      </div>
    </div>

    <div class="actions">
      <button type="button" class="print-btn" onclick="window.print()">${isAr ? "طباعة / حفظ كـ PDF" : "Print / Save as PDF"}</button>
    </div>
  </div>
</body>
</html>`;
  }
}
