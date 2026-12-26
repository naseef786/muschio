import { describe, expect, it } from "vitest";
import { bypassMaintenance, failClosedInProduction } from "../../storefront/src/lib/maintenance-gate";
import { maintenancePage } from "../../storefront/src/lib/maintenance-page";

describe("storefront maintenance gate", () => {
  it("keeps admin operations and signed callbacks reachable", () => {
    expect(bypassMaintenance("/api/maintenance-status")).toBe(true);
    expect(bypassMaintenance("/admin")).toBe(true);
    expect(bypassMaintenance("/en/admin")).toBe(true);
    expect(bypassMaintenance("/api/v1/admin/maintenance")).toBe(true);
    expect(bypassMaintenance("/api/v1/webhooks/stripe")).toBe(true);
    expect(bypassMaintenance("/api/v1/payments/stripe-webhook")).toBe(true);
    expect(bypassMaintenance("/api/v1/products")).toBe(false);
    expect(bypassMaintenance("/en/shop")).toBe(false);
  });

  it("fails closed only for production deployments", () => {
    expect(failClosedInProduction({ app: "production" })).toBe(true);
    expect(failClosedInProduction({ vercel: "production" })).toBe(true);
    expect(failClosedInProduction({ app: "local" })).toBe(false);
  });

  it("renders the branded maintenance page in English and Arabic", () => {
    const english = maintenancePage("/en/shop");
    const arabic = maintenancePage("/ar/shop");

    expect(english).toContain('lang="en" dir="ltr"');
    expect(english).toContain('src="/brand/muschio-wordmark.png" alt="Muschio"');
    expect(english).toContain("We're updating the shop");
    expect(english).toContain('href="mailto:farzeen@muschio.ae"');
    expect(arabic).toContain('lang="ar" dir="rtl"');
    expect(arabic).toContain("نعمل على تحديث المتجر");
    expect(arabic).toContain("تواصل معنا");
  });
});
