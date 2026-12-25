import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const requested = process.argv[2] || "all";
const apps = requested === "all" ? ["api", "storefront", "admin"] : [requested];
const errors = [];

function readEnvironment(app) {
  const file = resolve(root, `apps/${app}/.env.local`);
  if (!existsSync(file)) {
    errors.push(`${app}: .env.local is missing (run pnpm env:prepare).`);
    return new Map();
  }
  const values = new Map();
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (match) values.set(match[1], match[2].trim().replace(/^(["'])(.*)\1$/, "$2"));
  }
  return values;
}

for (const app of apps) {
  if (!["api", "storefront", "admin"].includes(app)) {
    errors.push(`Unknown application: ${app}`);
    continue;
  }
  const values = readEnvironment(app);
  if (!values.size) continue;
  const effective = (key) => process.env[key] ?? values.get(key);
  if (app !== "admin") {
    for (const key of ["DATABASE_URL", "JWT_SECRET", "ADMIN_JWT_SECRET"]) {
      if (!effective(key)) errors.push(`${app}: ${key} is missing.`);
    }
    try {
      const dbParsed = new URL(effective("DATABASE_URL"));
      if (!/^postgres(ql)?:$/.test(dbParsed.protocol)) throw new Error();
      if (/neon\.tech$/i.test(dbParsed.hostname)) {
        console.warn(`${app}: warning — DATABASE_URL still points to legacy Neon host; switch to Supabase.`);
      }
      if (/(^|\.)supabase\.(co|com)$/i.test(dbParsed.hostname) && dbParsed.port === "6543" && dbParsed.searchParams.get("pgbouncer") !== "true") {
        console.warn(`${app}: warning — Supabase transaction pooler URL (port 6543) should include pgbouncer=true.`);
      }
    } catch { errors.push(`${app}: DATABASE_URL must be a PostgreSQL URL.`); }
    if (effective("DIRECT_URL")) {
      try {
        const directParsed = new URL(effective("DIRECT_URL"));
        if (!/^postgres(ql)?:$/.test(directParsed.protocol)) throw new Error();
        if (/neon\.tech$/i.test(directParsed.hostname)) {
          console.warn(`${app}: warning — DIRECT_URL still points to legacy Neon host; switch to Supabase.`);
        }
      } catch { errors.push(`${app}: DIRECT_URL must be a PostgreSQL URL.`); }
    } else {
      console.warn(`${app}: warning — DIRECT_URL is not set (required for Prisma migrations against Supabase).`);
    }
    for (const key of ["JWT_SECRET", "ADMIN_JWT_SECRET"]) {
      if (effective(key) && effective(key).length < 32) errors.push(`${app}: ${key} must be at least 32 characters.`);
    }
    if (effective("APP_ENV") !== "local") errors.push(`${app}: APP_ENV must be local for development.`);
    if (app === "storefront" && effective("NEXT_PUBLIC_APP_ENV") !== "local") errors.push("storefront: NEXT_PUBLIC_APP_ENV must be local for the admin indicator.");
    if (!/^(disabled|allowlist)$/.test(effective("EMAIL_DELIVERY_MODE") || "")) {
      errors.push(`${app}: EMAIL_DELIVERY_MODE must be disabled or allowlist.`);
    }
    if (effective("EMAIL_DELIVERY_MODE") === "allowlist" && !effective("EMAIL_TEST_RECIPIENTS")) errors.push(`${app}: allowlist mode needs test recipients.`);
    if (effective("ENABLE_BACKGROUND_JOBS") !== "false") errors.push(`${app}: local background jobs must be disabled.`);
    if (effective("CLOUDINARY_WRITES_ENABLED") && !/^(true|false)$/.test(effective("CLOUDINARY_WRITES_ENABLED"))) errors.push(`${app}: CLOUDINARY_WRITES_ENABLED must be true or false.`);
    if ((effective("STRIPE_SECRET_KEY") || "").startsWith("sk_live_")) errors.push(`${app}: live Stripe secret key is not allowed locally.`);
    if (effective("PAYMENTS_ENABLED") && !/^(true|false)$/.test(effective("PAYMENTS_ENABLED"))) {
      errors.push(`${app}: PAYMENTS_ENABLED must be true or false.`);
    }
    if (effective("PAYMENTS_ENABLED") === "true" && (!(effective("STRIPE_SECRET_KEY") || "").startsWith("sk_test_") || !(effective("STRIPE_WEBHOOK_SECRET") || "").startsWith("whsec_"))) {
      errors.push(`${app}: enabled local payments need Stripe test and webhook credentials.`);
    }
    const site = effective("NEXT_PUBLIC_SITE_URL") || "";
    if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(site)) errors.push(`${app}: NEXT_PUBLIC_SITE_URL must be local.`);
    if (effective("NEXT_PUBLIC_API_URL") !== "/api/v1") errors.push(`${app}: NEXT_PUBLIC_API_URL must use the local same-origin API.`);
    if (app === "storefront" && !/^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(effective("API_URL") || "")) {
      errors.push("storefront: API_URL must target its local embedded API.");
    }
  } else if (effective("VITE_APP_ENV") !== "local") {
    errors.push("admin: VITE_APP_ENV must be local.");
  }
  for (const key of values.keys()) {
    if (/^(NEXT_PUBLIC_|VITE_)/.test(key) && /(SECRET|PASSWORD|TOKEN|DATABASE_URL|PRIVATE)/.test(key)) {
      errors.push(`${app}: ${key} looks private but has a public prefix.`);
    }
  }
  console.log(`${app}: local file found; ${values.size} variable names checked (values hidden).`);
}

if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else {
  console.log("Local environment checks passed. Shared database writes are still possible.");
}
