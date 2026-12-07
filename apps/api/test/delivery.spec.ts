import { describe, expect, it, vi, afterEach } from "vitest";
import { DeliveryRequestSchema, DeliverySettingsSchema } from "@muschio/types";
import { DeliveryService, quoteDelivery } from "../src/services/delivery.service";
import { prisma } from "../src/prisma";
const rule = { id: "uae-standard", country: "AE", name: "Standard", nameAr: "عادي", feeFils: 3500, freeAboveFils: 50000, minBusinessDays: 2, maxBusinessDays: 4 };
describe("delivery policies", () => {
  afterEach(() => vi.restoreAllMocks());
  it("keeps unconfigured delivery inactive", () => {
    expect(quoteDelivery({ country: "AE", subtotal: 600, currency: "AED" }, false, [rule])).toEqual({ enabled: false, currency: "AED", services: [] });
  });
  it("quotes using saved admin settings and fails closed when unavailable", async () => {
    const lookup = vi.spyOn(prisma.businessEvent, "findFirst");
    lookup.mockResolvedValueOnce(null);
    expect((await DeliveryService.quote({ country: "AE", subtotal: 600, currency: "AED" })).enabled).toBe(false);
    lookup.mockResolvedValueOnce({ payload: { enabled: true, rules: [rule] } } as any);
    expect((await DeliveryService.quote({ country: "AE", subtotal: 600, currency: "AED" })).services[0]?.id).toBe(rule.id);
    lookup.mockRejectedValueOnce(new Error("unavailable"));
    expect((await DeliveryService.quote({ country: "AE", subtotal: 600, currency: "AED" })).enabled).toBe(false);
  });
  it("validates enabled settings, UAE coverage, and unique service IDs", () => {
    expect(DeliverySettingsSchema.safeParse({ enabled: true, rules: [] }).success).toBe(false);
    expect(DeliverySettingsSchema.safeParse({ enabled: true, rules: [rule, rule] }).success).toBe(false);
    expect(DeliverySettingsSchema.safeParse({ enabled: true, rules: [{ ...rule, country: "SA" }] }).success).toBe(false);
    expect(DeliverySettingsSchema.safeParse({ enabled: true, rules: [rule] }).success).toBe(true);
  });
  it("isolates country coverage", () => {
    expect(quoteDelivery({ country: "SA", subtotal: 100, currency: "AED" }, true, [rule]).services).toEqual([]);
  });
  it("uses exact fils and honors the free-delivery boundary", () => {
    expect(quoteDelivery({ country: "AE", subtotal: 499.99, currency: "AED" }, true, [rule]).services[0]?.feeFils).toBe(3500);
    expect(quoteDelivery({ country: "AE", subtotal: 500, currency: "AED" }, true, [rule]).services[0]?.feeFils).toBe(0);
  });
  it("fails closed for malformed configuration and duplicate service ids", () => {
    for (const rules of [[{ ...rule, feeFils: -1 }], [{ ...rule, maxBusinessDays: 1 }], [rule, rule]]) {
      expect(quoteDelivery({ country: "AE", subtotal: 1, currency: "AED" }, true, rules).enabled).toBe(false);
    }
  });
  it("rejects unsupported countries, currencies, and negative totals", () => {
    for (const input of [{ country: "US", subtotal: 1 }, { country: "AE", subtotal: -1 }, { country: "AE", subtotal: 1, currency: "USD" }]) expect(DeliveryRequestSchema.safeParse(input).success).toBe(false);
  });
});
