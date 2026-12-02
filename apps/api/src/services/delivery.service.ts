import { DeliveryRequest, DeliveryResponse, DeliveryRulesSchema } from "@muschio/types";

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
  static quote(input: DeliveryRequest) {
    if (process.env.DELIVERY_ENABLED !== "true" || !process.env.DELIVERY_RULES_JSON) {
      return { enabled: false, currency: "AED", services: [] };
    }

    let rules: unknown;
    try {
      rules = JSON.parse(process.env.DELIVERY_RULES_JSON);
    } catch {
      return { enabled: false, currency: "AED", services: [] };
    }

    return quoteDelivery(input, true, rules);
  }
}
