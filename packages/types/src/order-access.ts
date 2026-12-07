import { z } from "zod/v3";

export const OrderAccessGrantTypeSchema = z.enum([
  "CHECKOUT_SESSION",
  "STRIPE_SESSION",
  "CUSTOMER_ACCOUNT",
  "RECOVERY_SESSION",
  "EMAIL_LINK",
  "ADMIN",
]);

export type OrderAccessGrantType = z.infer<typeof OrderAccessGrantTypeSchema>;

export const GuestRecoveryRequestSchema = z.object({
  orderNumber: z.string().trim().min(3).max(80),
  email: z.string().trim().email().max(254),
  locale: z.enum(["en", "ar"]).default("en"),
});

export type GuestRecoveryRequest = z.infer<typeof GuestRecoveryRequestSchema>;

export const GuestRecoveryVerifySchema = z.union([
  z.object({
    orderNumber: z.string().trim().min(3).max(80),
    email: z.string().trim().email().max(254),
    otp: z.string().trim().regex(/^\d{6}$/, "Verification code must be 6 digits"),
  }),
  z.object({
    token: z.string().trim().min(16).max(512),
  }),
]);

export type GuestRecoveryVerify = z.infer<typeof GuestRecoveryVerifySchema>;

export const GuestOrderLinkExchangeSchema = z.object({
  token: z.string().trim().min(16).max(2048),
  orderNumber: z.string().trim().min(3).max(80).optional(),
});

export type GuestOrderLinkExchange = z.infer<typeof GuestOrderLinkExchangeSchema>;

export const StorefrontPolicyConfigSchema = z.object({
  returnWindowDays: z.number().int().min(0).max(90).default(7),
  allowGuestCancellationBeforeDispatch: z.boolean().default(true),
  allowGuestReturnsAfterDelivery: z.boolean().default(true),
  maxReturnEvidenceImages: z.number().int().min(0).max(12).default(6),
  guestOtpExpiryMinutes: z.number().int().min(5).max(60).default(15),
  guestSessionExpiryHours: z.number().int().min(1).max(168).default(48),
  guestEmailLinkExpiryHours: z.number().int().min(1).max(720).default(168),
  companyTrn: z.string().trim().max(40).default(""),
  legalEntityNameEn: z.string().trim().min(2).max(120).default("Muschio Haute Parfumerie"),
  legalEntityNameAr: z.string().trim().min(2).max(120).default("دار موسكيو للعطور الراقية"),
  supportPhone: z.string().trim().max(40).default("+971 54 373 1674"),
  supportEmail: z.string().trim().email().default("concierge@muschio.ae"),
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().optional(),
  updatedByEmail: z.string().optional(),
});

export type StorefrontPolicyConfig = z.infer<typeof StorefrontPolicyConfigSchema>;

export const DEFAULT_STOREFRONT_POLICY: StorefrontPolicyConfig =
  StorefrontPolicyConfigSchema.parse({});
