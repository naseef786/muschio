import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const privateKeys = new Set([
  "DATABASE_URL", "DIRECT_URL", "JWT_SECRET", "ADMIN_JWT_SECRET", "CRON_SECRET",
  "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
  "STRIPE_TEST_SECRET_KEY", "STRIPE_TEST_WEBHOOK_SECRET",
  "STRIPE_LIVE_SECRET_KEY", "STRIPE_LIVE_WEBHOOK_SECRET",
  "SMTP_PASS", "CLOUDINARY_API_SECRET",
  "SENDGRID_API_KEY", "EMAIL_WEBHOOK_SECRET", "TWILIO_AUTH_TOKEN", "WHATSAPP_ACCESS_TOKEN",
]);
const secrets = new Map();
for (const name of ["apps/api/.env", "apps/api/.env.local", "apps/storefront/.env.local", "apps/storefront/.env.production"]) {
  const file = resolve(root, name);
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (!match || !privateKeys.has(match[1])) continue;
    const value = match[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    if (value.length >= 16) secrets.set(match[1], value);
  }
}

function assets(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(folder, entry.name);
    return entry.isDirectory() ? assets(path) : /\.(js|css|html)$/.test(entry.name) ? [path] : [];
  });
}

const publicFiles = [
  ...assets(resolve(root, "apps/storefront/.next/static")),
  ...assets(resolve(root, "apps/admin/dist/assets")),
];
const failures = [];
for (const file of publicFiles) {
  const content = readFileSync(file, "utf8");
  for (const [key, value] of secrets) {
    if (content.includes(value)) failures.push(`${key} found in public asset ${file.slice(root.length + 1)}`);
  }
}
if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exitCode = 1;
} else {
  console.log(`Checked ${publicFiles.length} public assets against ${secrets.size} private variable values; no matches.`);
}
