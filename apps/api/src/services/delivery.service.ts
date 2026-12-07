import { DEFAULT_DELIVERY_SETTINGS, DeliveryRequest, DeliveryResponse, DeliveryRulesSchema, DeliverySettingsSchema } from "@muschio/types";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";

export function quoteDelivery(
  input: DeliveryRequest,
  enabled: boolean,
  rules: unknown,
): DeliveryResponse {
  if (!enabled) return { enabled: false, currency: "AED", services: [] };

  const parsed = DeliveryRulesSchema.safeParse(rules);
  if (!parsed.success) {
    return { enabled: false, currency: "AED", services: [] };
  }

  const ids = new Set<string>();
  for (const rule of parsed.data) {
    if (ids.has(rule.id)) {
      return { enabled: false, currency: "AED", services: [] };
    }
    ids.add(rule.id);
  }

  const activeRules = parsed.data;

  const subtotalFils = Math.round(input.subtotal * 100);
  const matchedServices = activeRules
    .filter((rule) => rule.country === input.country)
    .map((rule) => ({
      id: rule.id,
      name: rule.name,
      nameAr: rule.nameAr,
      feeFils:
        rule.freeAboveFils !== undefined && subtotalFils >= rule.freeAboveFils
          ? 0
          : rule.feeFils,
      minBusinessDays: rule.minBusinessDays,
      maxBusinessDays: rule.maxBusinessDays,
    }));

  return {
    enabled: true,
    currency: "AED",
    services: matchedServices,
  };
}

export class DeliveryService {
  static async getSettings() {
    try {
      const event = await prisma.businessEvent.findFirst({
        where: { aggregateType: "SYSTEM", aggregateId: "delivery_settings", eventName: "DELIVERY_SETTINGS_UPDATED" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      if (!event) return DEFAULT_DELIVERY_SETTINGS;
      const parsed = DeliverySettingsSchema.safeParse(event.payload);
      return parsed.success ? parsed.data : { ...DEFAULT_DELIVERY_SETTINGS, enabled: false };
    } catch {
      return { ...DEFAULT_DELIVERY_SETTINGS, enabled: false };
    }
  }

  static async updateSettings(input: unknown, adminId?: string) {
    const parsed = DeliverySettingsSchema.safeParse(input);
    if (!parsed.success) throw new ApiError(400, "INVALID_DELIVERY_SETTINGS", parsed.error.issues[0]?.message || "Invalid delivery settings");
    await prisma.businessEvent.create({ data: { eventName: "DELIVERY_SETTINGS_UPDATED", aggregateType: "SYSTEM", aggregateId: "delivery_settings", payload: parsed.data } });
    if (adminId) {
      await prisma.auditLog.create({ data: { adminUserId: adminId, action: "DELIVERY_SETTINGS_UPDATED", resourceType: "SETTINGS", resourceId: "delivery_settings", diff: parsed.data } }).catch(() => null);
    }
    return parsed.data;
  }

  static async quote(input: DeliveryRequest) {
    const settings = await this.getSettings();
    return quoteDelivery(input, settings.enabled, settings.rules);
  }
}
