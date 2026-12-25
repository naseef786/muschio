export type ApplicationEnvironment = "local" | "preview" | "production";

export function applicationEnvironment(): ApplicationEnvironment {
  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") return "local";
  if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") return "production";
  if (process.env.APP_ENV === "preview" || process.env.VERCEL_ENV === "preview") return "preview";
  return "local";
}

export function assertRuntimeEnvironment(options: { requireCors?: boolean } = {}) {
  const mode = applicationEnvironment();
  const errors: string[] = [];
  if (!process.env.DATABASE_URL) errors.push("DATABASE_URL is required");
  else {
    try {
      const databaseUrl = new URL(process.env.DATABASE_URL);
      if (!/^postgres(ql)?:$/.test(databaseUrl.protocol)) throw new Error();
      if (mode === "production" && !/(^|\.)supabase\.(co|com)$/i.test(databaseUrl.hostname)) {
        errors.push("Production DATABASE_URL must target Supabase PostgreSQL");
      }
      if (mode === "production" && /(^|\.)supabase\.(co|com)$/i.test(databaseUrl.hostname)) {
        if (databaseUrl.port === "6543" && databaseUrl.searchParams.get("pgbouncer") !== "true") {
          errors.push("Production Supabase transaction pooler URL (port 6543) must include pgbouncer=true");
        }
        if (databaseUrl.searchParams.get("sslmode") === "disable") {
          errors.push("Production Supabase DATABASE_URL cannot set sslmode=disable");
        }
      }
    } catch { errors.push("DATABASE_URL must be a PostgreSQL URL"); }
  }
  if (process.env.APP_ENV && !["local", "preview", "production"].includes(process.env.APP_ENV)) errors.push("APP_ENV must be local, preview, or production");
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) errors.push("JWT_SECRET must be at least 32 characters");
  if (!process.env.ADMIN_JWT_SECRET || process.env.ADMIN_JWT_SECRET.length < 32) errors.push("ADMIN_JWT_SECRET must be at least 32 characters");
  if (process.env.PORT && (!/^\d+$/.test(process.env.PORT) || Number(process.env.PORT) < 1 || Number(process.env.PORT) > 65535)) {
    errors.push("PORT must be between 1 and 65535");
  }
  for (const key of ["PAYMENTS_ENABLED", "ENABLE_BACKGROUND_JOBS", "CLOUDINARY_WRITES_ENABLED"]) {
    if (process.env[key] && !["true", "false"].includes(process.env[key]!)) errors.push(`${key} must be true or false`);
  }
  if (process.env.SMTP_SECURE && !["true", "false"].includes(process.env.SMTP_SECURE)) errors.push("SMTP_SECURE must be true or false");
  if (process.env.SMTP_PORT && (!/^\d+$/.test(process.env.SMTP_PORT) || Number(process.env.SMTP_PORT) < 1 || Number(process.env.SMTP_PORT) > 65535)) errors.push("SMTP_PORT must be between 1 and 65535");
  if (process.env.EMAIL_DELIVERY_MODE && !["disabled", "allowlist", "live"].includes(process.env.EMAIL_DELIVERY_MODE)) errors.push("EMAIL_DELIVERY_MODE must be disabled, allowlist, or live");
  if (mode !== "production" && process.env.EMAIL_DELIVERY_MODE === "live") errors.push("Live email delivery is not permitted outside production");
  if (options.requireCors && mode === "production" && !process.env.CORS_ORIGIN) errors.push("CORS_ORIGIN is required in production");
  if (process.env.PAYMENTS_ENABLED === "true" && process.env.PAYMENT_PROVIDER === "stripe") {
    const legacySecret = (process.env.STRIPE_SECRET_KEY || "").trim();
    const legacyWebhook = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
    const testSecret = (
      process.env.STRIPE_TEST_SECRET_KEY ||
      (legacySecret.startsWith("sk_test_") ? legacySecret : "")
    ).trim();
    const testWebhook = (
      process.env.STRIPE_TEST_WEBHOOK_SECRET ||
      (!legacySecret.startsWith("sk_live_") ? legacyWebhook : "")
    ).trim();
    const liveSecret = (
      process.env.STRIPE_LIVE_SECRET_KEY ||
      (legacySecret.startsWith("sk_live_") ? legacySecret : "")
    ).trim();
    const liveWebhook = (
      process.env.STRIPE_LIVE_WEBHOOK_SECRET ||
      (legacySecret.startsWith("sk_live_") || !process.env.STRIPE_TEST_SECRET_KEY
        ? legacyWebhook
        : "")
    ).trim();

    const hasTestSecret = /^sk_test_/.test(testSecret);
    const hasTestWebhook = /^whsec_/.test(testWebhook);
    const hasLiveSecret = /^sk_live_/.test(liveSecret);
    const hasLiveWebhook = /^whsec_/.test(liveWebhook);

    if (!hasTestSecret && !hasLiveSecret) errors.push("Stripe key is required when payments are enabled");
    if (!hasTestWebhook && !hasLiveWebhook) errors.push("Stripe webhook secret is required when payments are enabled");
    if (mode === "production") {
      if (!hasLiveSecret) errors.push("Production payments require a live Stripe key");
      else if (!hasLiveWebhook) errors.push("Production Stripe webhook secret is required when payments are enabled");
    }
  }
  if (mode === "production" && !process.env.SENDGRID_API_KEY && !(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)) {
    errors.push("Production email requires SendGrid or complete SMTP credentials");
  }
  if (process.env.CORS_ORIGIN) {
    for (const origin of process.env.CORS_ORIGIN.split(",")) {
      try {
        const parsed = new URL(origin.trim());
        if (!/^https?:$/.test(parsed.protocol) || parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error();
        if (mode === "production" && ["localhost", "127.0.0.1"].includes(parsed.hostname)) throw new Error();
      } catch { errors.push("CORS_ORIGIN must contain valid origins without paths; production cannot include localhost"); break; }
    }
  }
  if ((mode !== "production" || process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") && process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_")) {
    errors.push("Live Stripe credentials are not permitted outside production");
  }
  if (mode !== "production" && process.env.ENABLE_BACKGROUND_JOBS === "true") {
    errors.push("Background jobs are disabled outside production");
  }
  if (errors.length) throw new Error(`Environment validation failed: ${errors.join("; ")}`);
  return mode;
}
