import { z } from "zod/v3";
export const DeliveryCountrySchema = z.enum(["AE", "SA", "QA", "KW", "BH", "OM"]);
export const DeliveryRequestSchema = z.object({
  country: DeliveryCountrySchema,
  subtotal: z.number().finite().nonnegative().max(10000000),
  currency: z.literal("AED").default("AED"),
});
export const DeliveryRuleSchema = z.object({
  id: z.string().min(1).max(60),
  country: DeliveryCountrySchema,
  name: z.string().min(1).max(100),
  nameAr: z.string().min(1).max(100),
  feeFils: z.number().int().nonnegative(),
  freeAboveFils: z.number().int().nonnegative().optional(),
  minBusinessDays: z.number().int().min(1),
  maxBusinessDays: z.number().int().min(1),
}).refine(rule => rule.maxBusinessDays >= rule.minBusinessDays, "Invalid delivery window");
export const DeliveryRulesSchema = z.array(DeliveryRuleSchema);
export const DeliverySettingsSchema = z.object({
  enabled: z.boolean(),
  rules: DeliveryRulesSchema.max(30),
}).superRefine((settings, ctx) => {
  if (settings.enabled && settings.rules.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Add at least one delivery service before enabling delivery.", path: ["rules"] });
  }
  const ids = new Set<string>();
  settings.rules.forEach((rule, index) => {
    if (rule.country !== "AE") ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Only UAE delivery is supported.", path: ["rules", index, "country"] });
    if (ids.has(rule.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Service IDs must be unique.", path: ["rules", index, "id"] });
    ids.add(rule.id);
  });
});
export type DeliverySettings = z.infer<typeof DeliverySettingsSchema>;
export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = {
  enabled: false,
  rules: [{ id: "uae-standard", country: "AE", name: "White-Glove UAE Courier", nameAr: "توصيل الإمارات السريع", feeFils: 0, freeAboveFils: 50000, minBusinessDays: 1, maxBusinessDays: 2 }],
};
export const DeliveryResponseSchema = z.object({
  enabled: z.boolean(),
  currency: z.literal("AED"),
  services: z.array(z.object({
    id: z.string(), name: z.string(), nameAr: z.string(),
    feeFils: z.number().int().nonnegative(),
    minBusinessDays: z.number().int(), maxBusinessDays: z.number().int(),
  })),
});
export type DeliveryRequest = z.infer<typeof DeliveryRequestSchema>;
export type DeliveryResponse = z.infer<typeof DeliveryResponseSchema>;
export type DeliveryRule = z.infer<typeof DeliveryRuleSchema>;

/** Courier implementations must be server-side and supply authenticated, idempotent events. */
export interface DeliveryProvider {
  createShipment(input: { fulfillmentId: string; idempotencyKey: string }): Promise<{ trackingNumber: string; trackingUrl?: string }>;
  trackShipment(trackingNumber: string): Promise<{ status: "LABEL_CREATED" | "PICKED_UP" | "IN_TRANSIT" | "OUT_FOR_DELIVERY" | "DELIVERED" | "EXCEPTION" | "FAILED"; occurredAt: string }>;
}
