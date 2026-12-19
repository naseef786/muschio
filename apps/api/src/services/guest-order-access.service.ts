import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { OrderAccessGrantType, StorefrontPolicyConfig } from "@muschio/types";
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
    const esc = (v: unknown) => EmailService.escapeHtml(v ?? "");
    const dir = isAr ? "rtl" : "ltr";
    const currency = esc(order.currency || "AED");
    const subtotal = Number(order.subtotal ?? order.totalAmount ?? 0);
    const discountAmount = Number(order.discountAmount ?? 0);
    const shippingAmount = Number(order.shippingAmount ?? 0);
    const taxAmount = Number(order.taxAmount ?? 0);
    const totalAmount = Number(order.totalAmount ?? 0);
    const primaryPayment = order.payments?.[0] || order.paymentDetails || null;
    const paymentMethod = String(order.paymentMethod || primaryPayment?.provider || "CASH_ON_DELIVERY");
    const paymentStatus = String(order.paymentStatus || primaryPayment?.status || "INITIATED");
    const isCod = paymentMethod === "CASH_ON_DELIVERY";
    const codFeeAmount = isCod
      ? Math.max(0, Number((totalAmount - (subtotal - discountAmount + shippingAmount)).toFixed(2)))
      : 0;
    const isPaid = paymentStatus === "CAPTURED" || ["PAID", "FULFILLING", "SHIPPED", "DELIVERED"].includes(order.status);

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
      .map(
        (item: any) => `
          <tr>
            <td>${esc(isAr ? item.productNameAr || item.productNameEn : item.productNameEn)}<br><small>${esc(item.brandName || "")} · ${esc(item.sizeLabel || "")}</small></td>
            <td style="text-align:center">${Number(item.quantity || 1)}</td>
            <td style="text-align:right">${Number(item.unitPrice ?? Number(item.totalPrice || 0) / Math.max(1, Number(item.quantity || 1))).toFixed(2)} ${currency}</td>
            <td style="text-align:right">${Number(item.totalPrice || 0).toFixed(2)} ${currency}</td>
          </tr>`,
      )
      .join("");

    const trnLine = policy.companyTrn
      ? `<div><strong>${isAr ? "الرقم الضريبي:" : "VAT TRN:"}</strong> ${esc(policy.companyTrn)}</div>`
      : "";

    return `<!doctype html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(isAr ? `إيصال الطلب ${order.orderNumber}` : `Muschio Receipt — ${order.orderNumber}`)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #171717; margin: 0; padding: 32px; background: #faf9f6; }
    .card { max-width: 780px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e0d5; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e5e0d5; padding-bottom: 20px; margin-bottom: 24px; gap: 16px; flex-wrap: wrap; }
    .brand { font-family: Georgia, serif; font-size: 22px; letter-spacing: 0.14em; text-transform: uppercase; }
    .meta { font-size: 12px; color: #525252; line-height: 1.7; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 13px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid #eee; vertical-align: top; }
    th { text-align: inherit; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b6b6b; border-bottom: 2px solid #d4cfc3; }
    .summary { max-width: 340px; margin-inline-start: auto; font-size: 13px; }
    .summary-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f2efe9; }
    .summary-total { font-weight: 700; font-size: 16px; border-top: 2px solid #171717; border-bottom: 0; padding-top: 10px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; margin-top: 24px; padding-top: 20px; border-top: 1px solid #e5e0d5; font-size: 12px; line-height: 1.7; }
    .actions { text-align: center; margin-top: 24px; }
    @media print { body { background: #fff; padding: 0; } .card { border: 0; } .actions { display: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <img src="/brand/muschio-wordmark.png" alt="${esc(isAr ? policy.legalEntityNameAr : policy.legalEntityNameEn)}" style="height:36px;width:auto;display:block;margin-bottom:8px;" />
        <div class="brand" style="font-size:13px;letter-spacing:0.08em;">${esc(isAr ? policy.legalEntityNameAr : policy.legalEntityNameEn)}</div>
        <div class="meta">${isAr ? "إيصال طلب رسمي" : "Official Order Receipt"}</div>
        ${trnLine}
      </div>
      <div class="meta">
        <div><strong>${isAr ? "رقم الطلب:" : "Order Number:"}</strong> ${esc(order.orderNumber)}</div>
        <div><strong>${isAr ? "التاريخ:" : "Order Date:"}</strong> ${esc(new Date(order.createdAt || Date.now()).toLocaleString(isAr ? "ar-AE" : "en-GB", { timeZone: "Asia/Dubai" }))}</div>
        <div><strong>${isAr ? "حالة الطلب:" : "Order Status:"}</strong> ${esc(order.status)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>${isAr ? "المنتج" : "Item"}</th>
          <th style="text-align:center">${isAr ? "الكمية" : "Qty"}</th>
          <th style="text-align:right">${isAr ? "سعر الوحدة" : "Unit Price"}</th>
          <th style="text-align:right">${isAr ? "الإجمالي" : "Line Total"}</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
    </table>

    <div class="summary">
      <div class="summary-row"><span>${isAr ? "المجموع الفرعي" : "Subtotal"}</span><span>${subtotal.toFixed(2)} ${currency}</span></div>
      ${discountAmount > 0 ? `<div class="summary-row"><span>${isAr ? "الخصم / القسيمة" : "Discount / Voucher"}</span><span>-${discountAmount.toFixed(2)} ${currency}</span></div>` : ""}
      <div class="summary-row"><span>${isAr ? "الشحن" : "Shipping"}</span><span>${shippingAmount === 0 ? (isAr ? "مجاني" : "Free") : `${shippingAmount.toFixed(2)} ${currency}`}</span></div>
      ${codFeeAmount > 0 ? `<div class="summary-row"><span>${isAr ? "رسوم الدفع عند الاستلام" : "COD Service Fee"}</span><span>${codFeeAmount.toFixed(2)} ${currency}</span></div>` : ""}
      <div class="summary-row"><span>${isAr ? "ضريبة القيمة المضافة المشمولة" : "VAT Included"}</span><span>${taxAmount.toFixed(2)} ${currency}</span></div>
      <div class="summary-row summary-total"><span>${isPaid ? (isAr ? "المجموع المدفوع" : "Total Paid") : isCod ? (isAr ? "المستحق عند الاستلام" : "Amount Due on Delivery") : (isAr ? "المجموع الكلي" : "Grand Total")}</span><span>${totalAmount.toFixed(2)} ${currency}</span></div>
    </div>

    <div class="grid">
      <div>
        <strong>${isAr ? "عنوان التوصيل" : "Shipping Destination"}</strong><br />
        ${addressLines.map((line) => esc(line)).join("<br />")}
      </div>
      <div>
        <strong>${isAr ? "تفاصيل الدفع" : "Payment Details"}</strong><br />
        ${isAr ? "الوسيلة:" : "Method:"} ${esc(paymentMethod)}<br />
        ${isAr ? "الحالة:" : "Status:"} ${esc(isPaid ? "CAPTURED / PAID" : isCod ? "DUE ON DELIVERY" : paymentStatus)}<br />
        ${order.customerEmail ? `${isAr ? "البريد:" : "Email:"} ${esc(order.customerEmail)}` : ""}
      </div>
    </div>

    <div class="actions">
      <button onclick="window.print()" style="padding:10px 20px;border:1px solid #171717;background:#171717;color:#fff;cursor:pointer;font-size:12px;">${isAr ? "طباعة / حفظ كـ PDF" : "Print / Save as PDF"}</button>
    </div>
  </div>
</body>
</html>`;
  }
}
