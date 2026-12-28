import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../apps/storefront/src/lib/brand-directory-filters.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { matchBrandDirectory, summarizeBrandStyles } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);

const oud = { slug: "oud", nameEn: "Oud", nameAr: "عود" };
const floral = { slug: "floral", nameEn: "Floral", nameAr: "زهري" };
const atlas = { nameEn: "Atlas", nameAr: "أطلس", concentration: "EXTRAIT_DE_PARFUM", profiles: [oud, floral] };
const rain = { nameEn: "Rain", nameAr: "مطر", concentration: "EAU_DE_PARFUM", profiles: [floral] };
const brands = [{ name: "Étoile", products: [atlas, rain] }, { name: "Atelier", products: [] }];
const search = (filters) => matchBrandDirectory(brands, {
  search: "", letter: "ALL", profile: "", concentration: "", ...filters,
});

test("search matches accent-folded brands and bilingual fragrance names", () => {
  assert.equal(search({ search: "etoile" })[0].brand.name, "Étoile");
  assert.deepEqual(search({ search: "etoile atlas" })[0].matches, [atlas]);
  assert.deepEqual(search({ search: "أطلس", letter: "E" })[0].matches, [atlas]);
  assert.equal(search({ search: "atlas", letter: "A" }).length, 0);
});

test("combined filters require a single matching fragrance", () => {
  assert.deepEqual(search({ profile: "oud", concentration: "EXTRAIT_DE_PARFUM" })[0].matches, [atlas]);
  assert.equal(search({ profile: "oud", concentration: "EAU_DE_PARFUM" }).length, 0);
  assert.deepEqual(search({ search: "atelier" })[0].matches, []);
  assert.deepEqual(summarizeBrandStyles([atlas, rain]), [floral, oud]);
});
