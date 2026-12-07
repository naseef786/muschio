import { afterEach, describe, expect, it, vi } from "vitest";
import { PaymentService } from "../src/services/payment.service";

describe("Stripe environment safety", () => {
  afterEach(() => vi.unstubAllEnvs());

  function configureStripe(secret: string, nodeEnv: string, vercelEnv = "") {
    vi.stubEnv("STRIPE_SECRET_KEY", secret);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture123");
    vi.stubEnv("PAYMENTS_ENABLED", "true");
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL_ENV", vercelEnv);
  }

  it("allows test keys in development", () => {
    configureStripe("sk_test_fixture123", "development");
    expect(PaymentService.getStripeMode()).toBe("TEST");
    expect(PaymentService.availableMethods()).toContain("CREDIT_CARD");
  });

  it.each([
    ["development", ""],
    ["test", ""],
    ["production", "preview"],
    ["production", "development"],
    ["production", ""],
  ])("blocks live keys in NODE_ENV=%s and VERCEL_ENV=%s", (nodeEnv, vercelEnv) => {
    configureStripe("sk_live_fixture123", nodeEnv, vercelEnv);
    expect(PaymentService.stripeCredentialsValid()).toBe(false);
    expect(PaymentService.availableMethods()).not.toContain("CREDIT_CARD");
  });

  it("does not block live keys in a production environment", () => {
    configureStripe("sk_live_fixture123", "production", "production");
    expect(PaymentService.getStripeMode()).toBe("LIVE");
    expect(PaymentService.availableMethods()).toContain("CREDIT_CARD");
  });
});
