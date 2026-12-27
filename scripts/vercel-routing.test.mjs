import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const config = JSON.parse(readFileSync(resolve(root, "vercel.json"), "utf8"));

test("the public Vercel deployment keeps all current routes on the storefront", () => {
  assert.deepEqual(Object.keys(config.services), ["storefront"]);
  assert.equal(config.services.storefront.root, "apps/storefront");
  assert.equal(config.services.storefront.framework, "nextjs");
  assert.equal(config.services.storefront.bindings, undefined);
  assert.deepEqual(config.rewrites, [
    { source: "/(.*)", destination: { service: "storefront" } },
  ]);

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
