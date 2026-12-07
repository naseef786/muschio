import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pathFor = (name) => resolve(root, name);

function entries(file) {
  const result = new Map();
  if (!existsSync(file)) return result;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (match) result.set(match[1], match[2]);
  }
  return result;
}

function writeLocal(name, values, obsoleteKeys = [], preserveExistingKeys = []) {
  const target = pathFor(name);
  const existing = entries(target);
  for (const key of obsoleteKeys) existing.delete(key);
  for (const [key, value] of values) {
    if (preserveExistingKeys.includes(key) && existing.has(key)) continue;
    existing.set(key, value);
  }
  writeFileSync(target, `# Local-only configuration. Never commit this file.\n${[...existing].map(([key, value]) => `${key}=${value}`).join("\n")}\n`, { mode: 0o600 });
  console.log(`Prepared ${name} (${existing.size} variable names; values hidden).`);
}

const apiSource = entries(pathFor("apps/api/.env"));
const storefrontSource = entries(pathFor("apps/storefront/.env.production"));
if (!apiSource.has("DATABASE_URL") || !storefrontSource.has("DATABASE_URL")) {
  throw new Error("Existing database configuration is missing; no local files were changed.");
}
if (!apiSource.get("STRIPE_SECRET_KEY")?.replaceAll('"', "").startsWith("sk_test_")) {
  throw new Error("A Stripe test secret key is required; no local files were changed.");
}

const sharedLocal = new Map([
  ["APP_ENV", "local"],
  ["NEXT_PUBLIC_APP_ENV", "local"],
  ["EMAIL_DELIVERY_MODE", "disabled"],
  ["EMAIL_TEST_RECIPIENTS", '""'],
  ["ENABLE_BACKGROUND_JOBS", "false"],
  ["CLOUDINARY_WRITES_ENABLED", "false"],
  ["PAYMENTS_ENABLED", "false"],
  ["PAYMENT_PROVIDER", "stripe"],
  ["STOREFRONT_URL", '"http://localhost:3000"'],
  ["NEXT_PUBLIC_SITE_URL", '"http://localhost:3000"'],
  ["NEXT_PUBLIC_STORE_URL", '"http://localhost:3000"'],
  ["NEXT_PUBLIC_STOREFRONT_URL", '"http://localhost:3000"'],
  ["NEXT_PUBLIC_API_URL", '"/api/v1"'],
]);
const stripe = new Map(
  ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"].filter((key) => apiSource.has(key)).map((key) => [key, apiSource.get(key)]),
);

writeLocal("apps/api/.env.local", new Map([
  ...stripe,
  ...sharedLocal,
  ["CORS_ORIGIN", '"http://localhost:3000,http://localhost:5173"'],
]), [], ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
writeLocal("apps/storefront/.env.local", new Map([
  ...storefrontSource,
  ...stripe,
  ...sharedLocal,
  ["API_URL", '"http://127.0.0.1:3000"'],
]), [], ["DATABASE_URL", "DIRECT_URL", "JWT_SECRET", "ADMIN_JWT_SECRET", "CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "ADMIN_NOTIFICATION_EMAIL", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
writeLocal("apps/admin/.env.local", new Map([
  ["VITE_APP_ENV", "local"],
]), ["VITE_API_URL", "VITE_CLOUDINARY_CLOUD_NAME", "VITE_CLOUDINARY_API_KEY"]);
