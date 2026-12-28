import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

test("every bundled brand slug resolves to a local WebP logo", () => {
  const logoIndex = new URL("../apps/storefront/src/lib/brand-logo-assets.json", import.meta.url);
  const directory = new URL("../apps/storefront/public/brand/logos/", import.meta.url);
  const slugs = JSON.parse(readFileSync(logoIndex, "utf8"));
  assert.ok(slugs.length > 0);
  assert.equal(slugs.length, new Set(slugs).size);
  assert.deepEqual(readdirSync(directory).sort(), slugs.map((slug) => `${slug}.webp`).sort());
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const bytes = readFileSync(new URL(`${slug}.webp`, directory));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
});
