import { afterEach, describe, expect, it, vi } from "vitest";
import { applicationEnvironment, assertRuntimeEnvironment } from "../src/config/runtime-env";
import { isDatabaseConfigured } from "../src/prisma";

describe("environment boundaries", () => {
  afterEach(() => vi.unstubAllEnvs());

  function validLocal() {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost:5432/fixture");
    vi.stubEnv("JWT_SECRET", "fixture-jwt-secret-longer-than-thirty-two-characters");
    vi.stubEnv("ADMIN_JWT_SECRET", "fixture-admin-secret-longer-than-thirty-two-characters");
    vi.stubEnv("CORS_ORIGIN", "http://localhost:3000,http://localhost:5173");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
    vi.stubEnv("PAYMENTS_ENABLED", "false");
    vi.stubEnv("ENABLE_BACKGROUND_JOBS", "false");
  }

  it("never enables database-backed tests just because a shared URL is present", () => {
    expect(isDatabaseConfigured).toBe(false);
  });

  it("accepts valid local configuration and rejects a live Stripe key", () => {
    validLocal();
    expect(assertRuntimeEnvironment()).toBe("local");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture");
    expect(() => assertRuntimeEnvironment()).toThrow("Live Stripe credentials");
  });

  it("rejects missing auth secrets and malformed booleans or origins", () => {
    validLocal();
    vi.stubEnv("JWT_SECRET", "short");
    vi.stubEnv("PAYMENTS_ENABLED", "false-ish");
    vi.stubEnv("CORS_ORIGIN", "not-an-origin");
    expect(() => assertRuntimeEnvironment()).toThrow("JWT_SECRET");
    expect(() => assertRuntimeEnvironment()).toThrow("PAYMENTS_ENABLED");
    expect(() => assertRuntimeEnvironment()).toThrow("CORS_ORIGIN");
  });

  it("treats a local production-mode build as local unless deployment is explicit", () => {
    validLocal();
    vi.stubEnv("NODE_ENV", "production");
    expect(applicationEnvironment()).toBe("local");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(applicationEnvironment()).toBe("production");
  });

  it("rejects localhost CORS in an explicitly production deployment", () => {
    validLocal();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => assertRuntimeEnvironment()).toThrow("CORS_ORIGIN");
  });

  it("requires the configured Supabase host for production database traffic", () => {
    validLocal();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("CORS_ORIGIN", "https://shop.example.test");
    vi.stubEnv("SENDGRID_API_KEY", "SG.fixture");
    expect(() => assertRuntimeEnvironment()).toThrow("Production DATABASE_URL must target Supabase PostgreSQL");

    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@aws-0-eu-west-1.pooler.supabase.com:6543/postgres");
    expect(() => assertRuntimeEnvironment()).toThrow("pgbouncer=true");

    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=disable");
    expect(() => assertRuntimeEnvironment()).toThrow("sslmode=disable");

    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require");
    expect(assertRuntimeEnvironment()).toBe("production");
  });

  it("requires live payment and mail credentials when production payments are enabled", () => {
    validLocal();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("CORS_ORIGIN", "https://shop.example.test");
    vi.stubEnv("PAYMENTS_ENABLED", "true");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture");
    vi.stubEnv("SENDGRID_API_KEY", "");
    vi.stubEnv("SMTP_HOST", "");
    expect(() => assertRuntimeEnvironment()).toThrow("Production payments require a live Stripe key");
    expect(() => assertRuntimeEnvironment()).toThrow("Production email requires SendGrid");
  });

  it("supports dual STRIPE_TEST_* and STRIPE_LIVE_* env vars in production and preview", () => {
    validLocal();
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_dualkey01");
    vi.stubEnv("STRIPE_TEST_WEBHOOK_SECRET", "whsec_testdual01");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_dualkey01");
    vi.stubEnv("STRIPE_LIVE_WEBHOOK_SECRET", "whsec_livedual01");
    vi.stubEnv("PAYMENTS_ENABLED", "true");
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("APP_ENV", "preview");
    expect(assertRuntimeEnvironment()).toBe("preview");

    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true");
    vi.stubEnv("CORS_ORIGIN", "https://shop.example.test");
    vi.stubEnv("STOREFRONT_URL", "https://shop.example.test");
    vi.stubEnv("SENDGRID_API_KEY", "SG.fixture");
    expect(assertRuntimeEnvironment()).toBe("production");
  });
});
