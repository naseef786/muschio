import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const homepage = fs.readFileSync("apps/storefront/src/app/[locale]/page.tsx", "utf8");
const fixture = fs.readFileSync("apps/api/prisma/seed-homepage-winter.ts", "utf8");

test("homepage renders hero slides only from the CMS banner slot", () => {
  assert.match(homepage, /BannerService\.getActiveBanners\("HERO_SLIDER"\)/);
  assert.doesNotMatch(homepage, /getCatalogHero|additionalCuratedCollections|getCuratedDirectory/);
  assert.match(homepage, /if \(!config\?\.isConfigured\) return null/);
});

test("winter fixture is explicitly local-only and Cloudinary-upload free", () => {
  assert.match(fixture, /MUSCHIO_HOMEPAGE_FIXTURE_CONFIRM/);
  assert.match(fixture, /mode === "production" \|\| mode === "preview"/);
  assert.match(fixture, /https:\/\/res\.cloudinary\.com\//);
  assert.doesNotMatch(fixture, /CloudinaryService|fetch\(/);
});
