import { z } from "zod/v3";

export const ManageablePaymentMethodSchema = z.enum([
  "CREDIT_CARD",
  "APPLE_PAY",
  "GOOGLE_PAY",
  "CASH_ON_DELIVERY",
]);

export type ManageablePaymentMethod = z.infer<typeof ManageablePaymentMethodSchema>;

export const PaymentMethodPresentationSchema = z.object({
  labelEn: z.string().trim().min(1).max(80),
  labelAr: z.string().trim().min(1).max(80),
  descriptionEn: z.string().trim().max(220).default(""),
  descriptionAr: z.string().trim().max(220).default(""),
  availabilityMessageEn: z.string().trim().max(180).default(""),
  availabilityMessageAr: z.string().trim().max(180).default(""),
  sortOrder: z.number().int().min(1).max(20).default(1),
  icon: z.enum(["card", "apple-pay", "google-pay", "cod"]).default("card"),
});

export type PaymentMethodPresentation = z.infer<typeof PaymentMethodPresentationSchema>;

export const CodRulesSchema = z.object({
  eligibleCountries: z.array(z.string().trim().min(2).max(4)).default(["AE"]),
  eligibleEmirates: z.array(z.string().trim().min(1).max(60)).default([]),
  minOrderAed: z.number().nonnegative().nullable().default(null),
  maxOrderAed: z.number().nonnegative().nullable().default(null),
  serviceChargeAed: z.number().nonnegative().max(500).default(0),
  eligibleDeliveryServiceIds: z.array(z.string().trim().min(1).max(60)).default([]),
});

export type CodRules = z.infer<typeof CodRulesSchema>;

export const DEFAULT_PAYMENT_METHOD_PRESENTATION: Record<
  ManageablePaymentMethod,
  PaymentMethodPresentation
> = {
  CREDIT_CARD: {
    labelEn: "Credit / Debit Card",
    labelAr: "البطاقة الائتمانية",
    descriptionEn: "Visa, Mastercard, American Express with 3D-Secure verification",
    descriptionAr: "فيزا، ماستركارد، أمريكان إكسبريس مع حماية مصرفية معتمدة",
    availabilityMessageEn: "Instant confirmation",
    availabilityMessageAr: "تأكيد فوري",
    sortOrder: 1,
    icon: "card",
  },
  APPLE_PAY: {
    labelEn: "Apple Pay",
    labelAr: "Apple Pay",
    descriptionEn: "Pay seamlessly using Touch ID or Face ID on Safari and Apple devices.",
    descriptionAr: "تأكيد الطلب الفوري عبر بصمة الوجه أو الإصبع على أجهزة أبل.",
    availabilityMessageEn: "Touch / Face ID",
    availabilityMessageAr: "الدفع البيومتري",
    sortOrder: 2,
    icon: "apple-pay",
  },
  GOOGLE_PAY: {
    labelEn: "Google Pay",
    labelAr: "Google Pay",
    descriptionEn: "Pay securely with cards saved in your Google Account.",
    descriptionAr: "ادفع فوراً وبأمان عبر البطاقات المحفوظة في حساب جوجل.",
    availabilityMessageEn: "Express Pay",
    availabilityMessageAr: "دفع سريع",
    sortOrder: 3,
    icon: "google-pay",
  },
  CASH_ON_DELIVERY: {
    labelEn: "Cash on Delivery",
    labelAr: "الدفع عند الاستلام",
    descriptionEn: "Pay upon courier delivery via card terminal or cash at your doorstep.",
    descriptionAr: "ادفع عند استلام طلبك عبر جهاز البطاقة أو نقداً عند التوصيل.",
    availabilityMessageEn: "Pay on delivery",
    availabilityMessageAr: "الدفع عند الاستلام",
    sortOrder: 4,
    icon: "cod",
  },
};

export const StripeEnvironmentModeSchema = z.enum(["AUTO", "TEST", "LIVE"]);
export type StripeEnvironmentMode = z.infer<typeof StripeEnvironmentModeSchema>;

export const PaymentSettingsConfigSchema = z.object({
  stripeEnabled: z.boolean().default(true),
  stripeEnvironmentMode: StripeEnvironmentModeSchema.default("AUTO"),
  cardEnabled: z.boolean().default(true),
  applePayEnabled: z.boolean().default(true),
  googlePayEnabled: z.boolean().default(true),
  codEnabled: z.boolean().default(true),
  preferredMethod: ManageablePaymentMethodSchema.default("CREDIT_CARD"),
  suspendCheckoutReasonEn: z.string().trim().max(240).default(""),
  suspendCheckoutReasonAr: z.string().trim().max(240).default(""),
  codRules: CodRulesSchema.default({}),
  methods: z
    .object({
      CREDIT_CARD: PaymentMethodPresentationSchema.default(
        DEFAULT_PAYMENT_METHOD_PRESENTATION.CREDIT_CARD,
      ),
      APPLE_PAY: PaymentMethodPresentationSchema.default(
        DEFAULT_PAYMENT_METHOD_PRESENTATION.APPLE_PAY,
      ),
      GOOGLE_PAY: PaymentMethodPresentationSchema.default(
        DEFAULT_PAYMENT_METHOD_PRESENTATION.GOOGLE_PAY,
      ),
      CASH_ON_DELIVERY: PaymentMethodPresentationSchema.default(
        DEFAULT_PAYMENT_METHOD_PRESENTATION.CASH_ON_DELIVERY,
      ),
    })
    .default({}),
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().optional(),
  updatedByEmail: z.string().optional(),
});

export type PaymentSettingsConfig = z.infer<typeof PaymentSettingsConfigSchema>;

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettingsConfig =
  PaymentSettingsConfigSchema.parse({});

export interface PaymentAvailabilityContext {
  country?: string;
  stateOrEmirate?: string;
  subtotalAed?: number;
  deliveryServiceId?: string;
}

export interface EffectivePaymentAvailability {
  methods: ManageablePaymentMethod[];
  preferredMethod: ManageablePaymentMethod | null;
  allDisabled: boolean;
  stripeDeploymentEnabled: boolean;
  stripeCredentialsConfigured: boolean;
  stripeRequestedMode: StripeEnvironmentMode;
  stripeMode: "UNCONFIGURED" | "TEST" | "LIVE";
  stripeOperational: boolean;
  effective: Record<ManageablePaymentMethod, boolean>;
  reasons: Partial<Record<ManageablePaymentMethod, string>>;
  methodConfigs: Record<ManageablePaymentMethod, PaymentMethodPresentation>;
  codRules: CodRules;
  suspendCheckoutReasonEn: string;
  suspendCheckoutReasonAr: string;
  version: number;
}

export function resolvePaymentAvailability(params: {
  settings: PaymentSettingsConfig;
  deploymentPaymentsEnabled: boolean;
  stripeCredentialsConfigured: boolean;
  stripeRequestedMode?: StripeEnvironmentMode;
  stripeMode: "UNCONFIGURED" | "TEST" | "LIVE";
  context?: PaymentAvailabilityContext;
}): EffectivePaymentAvailability {
  const {
    settings,
    deploymentPaymentsEnabled,
    stripeCredentialsConfigured,
    stripeRequestedMode = settings.stripeEnvironmentMode ?? "AUTO",
    stripeMode,
    context,
  } = params;

  const stripeReady =
    deploymentPaymentsEnabled && stripeCredentialsConfigured && settings.stripeEnabled;

  const reasons: Partial<Record<ManageablePaymentMethod, string>> = {};

  if (!stripeCredentialsConfigured) {
    const reason = "Stripe credentials are not configured on the server.";
    reasons.CREDIT_CARD = reason;
    reasons.APPLE_PAY = reason;
    reasons.GOOGLE_PAY = reason;
  } else if (!deploymentPaymentsEnabled) {
    const reason = "Online payments are paused at deployment safeguard level (PAYMENTS_ENABLED=false).";
    reasons.CREDIT_CARD = reason;
    reasons.APPLE_PAY = reason;
    reasons.GOOGLE_PAY = reason;
  } else if (!settings.stripeEnabled) {
    const reason = "Stripe online payments are currently disabled by store administration.";
    reasons.CREDIT_CARD = reason;
    reasons.APPLE_PAY = reason;
    reasons.GOOGLE_PAY = reason;
  }

  const cardAvailable = stripeReady && settings.cardEnabled;
  if (stripeReady && !settings.cardEnabled) {
    reasons.CREDIT_CARD = "Credit and debit card payments are currently disabled by administration.";
  }

  const applePayAvailable = stripeReady && settings.applePayEnabled;
  if (stripeReady && !settings.applePayEnabled) {
    reasons.APPLE_PAY = "Apple Pay is currently disabled by administration.";
  }

  const googlePayAvailable = stripeReady && settings.googlePayEnabled;
  if (stripeReady && !settings.googlePayEnabled) {
    reasons.GOOGLE_PAY = "Google Pay is currently disabled by administration.";
  }

  let codAvailable = settings.codEnabled;
  if (!codAvailable) {
    reasons.CASH_ON_DELIVERY = "Cash on Delivery is currently disabled by administration.";
  } else if (context) {
    const country = context.country?.trim().toUpperCase();
    if (
      country &&
      settings.codRules.eligibleCountries.length > 0 &&
      !settings.codRules.eligibleCountries.map((c) => c.toUpperCase()).includes(country)
    ) {
      codAvailable = false;
      reasons.CASH_ON_DELIVERY = `Cash on Delivery is not available for ${country}.`;
    }

    const emirate = context.stateOrEmirate?.trim().toLowerCase();
    if (
      codAvailable &&
      emirate &&
      settings.codRules.eligibleEmirates.length > 0 &&
      !settings.codRules.eligibleEmirates.some((e) => e.trim().toLowerCase() === emirate)
    ) {
      codAvailable = false;
      reasons.CASH_ON_DELIVERY = `Cash on Delivery is unavailable for ${context.stateOrEmirate}.`;
    }

    if (
      codAvailable &&
      typeof context.subtotalAed === "number" &&
      settings.codRules.minOrderAed !== null &&
      context.subtotalAed < settings.codRules.minOrderAed
    ) {
      codAvailable = false;
      reasons.CASH_ON_DELIVERY = `Cash on Delivery requires a minimum order of AED ${settings.codRules.minOrderAed}.`;
    }

    if (
      codAvailable &&
      typeof context.subtotalAed === "number" &&
      settings.codRules.maxOrderAed !== null &&
      context.subtotalAed > settings.codRules.maxOrderAed
    ) {
      codAvailable = false;
      reasons.CASH_ON_DELIVERY = `Cash on Delivery is limited to orders up to AED ${settings.codRules.maxOrderAed}.`;
    }

    if (
      codAvailable &&
      context.deliveryServiceId &&
      settings.codRules.eligibleDeliveryServiceIds.length > 0 &&
      !settings.codRules.eligibleDeliveryServiceIds.includes(context.deliveryServiceId)
    ) {
      codAvailable = false;
      reasons.CASH_ON_DELIVERY = "Cash on Delivery is not supported for the selected delivery service.";
    }
  }

  const effective: Record<ManageablePaymentMethod, boolean> = {
    CREDIT_CARD: cardAvailable,
    APPLE_PAY: applePayAvailable,
    GOOGLE_PAY: googlePayAvailable,
    CASH_ON_DELIVERY: codAvailable,
  };

  const orderedMethods = (
    ["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY", "CASH_ON_DELIVERY"] as ManageablePaymentMethod[]
  )
    .filter((m) => effective[m])
    .sort((a, b) => (settings.methods[a]?.sortOrder ?? 99) - (settings.methods[b]?.sortOrder ?? 99));

  const preferredMethod = orderedMethods.includes(settings.preferredMethod)
    ? settings.preferredMethod
    : (orderedMethods[0] ?? null);

  return {
    methods: orderedMethods,
    preferredMethod,
    allDisabled: orderedMethods.length === 0,
    stripeDeploymentEnabled: deploymentPaymentsEnabled,
    stripeCredentialsConfigured,
    stripeRequestedMode,
    stripeMode,
    stripeOperational: stripeReady && (cardAvailable || applePayAvailable || googlePayAvailable),
    effective,
    reasons,
    methodConfigs: settings.methods,
    codRules: settings.codRules,
    suspendCheckoutReasonEn: settings.suspendCheckoutReasonEn,
    suspendCheckoutReasonAr: settings.suspendCheckoutReasonAr,
    version: settings.version,
  };
}

