import { describe, expect, it } from "vitest";
import { bypassMaintenance, failClosedInProduction } from "../../storefront/src/lib/maintenance-gate";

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
});
