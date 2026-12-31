import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const config = JSON.parse(readFileSync(resolve(root, "apps/storefront/vercel.json"), "utf8"));

test("the public Vercel deployment keeps all current routes on the storefront", () => {
  assert.equal(existsSync(resolve(root, "vercel.json")), false);
  assert.equal(config.framework, "nextjs");
  assert.equal(config.services, undefined);
  assert.equal(config.rewrites, undefined);
  assert.match(config.buildCommand, /@muschio\/api build/);
  assert.match(config.buildCommand, /@muschio\/storefront build/);

  for (const routeFile of [
    "apps/storefront/src/app/api/v1/[...route]/route.ts",
    "apps/storefront/src/app/api/products/route.ts",
    "apps/storefront/src/app/api/maintenance-status/route.ts",
    "apps/storefront/src/app/admin/page.tsx",
    "apps/storefront/src/app/[locale]/admin/page.tsx",
  ]) {
    assert.ok(existsSync(resolve(root, routeFile)), `${routeFile} must exist`);
  }
});

test("gallery-only edits use the authorized image update without saving other product fields", () => {
  const route = readFileSync(resolve(root, "apps/storefront/src/app/api/products/route.ts"), "utf8");
  const editor = readFileSync(resolve(root, "apps/admin/src/App.tsx"), "utf8");
  const galleryUpdate = route.split("export async function PATCH(req: NextRequest)")[1]?.split("\nfunction serializeVariant")[0];

  assert.ok(galleryUpdate);
  assert.match(galleryUpdate, /authorizeProductWrite\(req\)/);
  assert.match(galleryUpdate, /prisma\.product\.updateMany\(\{\s*where: \{ id, images: \{ equals: product\.images \} \},\s*data: \{ images: nextImages \}/);
  assert.match(editor, /galleryChanged && JSON\.stringify\(otherFields\) === JSON\.stringify\(initialOtherFields\)/);
  assert.match(editor, /method: "PATCH",[\s\S]*?JSON\.stringify\(\{ id: editingProductId, images, previousImages: initialImages \}\)/);
});
