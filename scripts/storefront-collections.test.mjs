import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function loadUtility(name) {
  const source = await readFile(new URL(`../apps/storefront/src/lib/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

test("collection pagination accepts only bounded positive integers", async () => {
  const { collectionPageNumber } = await loadUtility("collection-pagination");
  assert.equal(collectionPageNumber(undefined), 1);
  assert.equal(collectionPageNumber("12"), 12);
  for (const value of ["0", "-1", "1.5", "01", "1e3", "1000000", "", ["2", "3"]]) {
    assert.equal(collectionPageNumber(value), 0);
  }
});

test("collection filters parse safely and filter/sort across all linked items", async () => {
  const { collectionPageNumber } = await loadUtility("collection-pagination");
  const filterSource = (await readFile(new URL("../apps/storefront/src/lib/collection-filters.ts", import.meta.url), "utf8"))
    .replace('from "./collection-pagination"', `from "data:text/javascript;base64,${Buffer.from(ts.transpileModule(await readFile(new URL("../apps/storefront/src/lib/collection-pagination.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText).toString("base64")}"`);
  const { outputText } = ts.transpileModule(filterSource, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const {
    parseCollectionFilters,
    buildCollectionHref,
    hasActiveCollectionFilters,
    filterAndSortCollectionProducts,
  } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

  assert.equal(collectionPageNumber("2"), 2);
  const defaults = parseCollectionFilters({});
  assert.equal(hasActiveCollectionFilters(defaults), false);
  assert.equal(buildCollectionHref("/collections/winter", defaults), "/collections/winter");

  const parsed = parseCollectionFilters({
    q: " side effect ",
    brand: "INITIO",
    brandType: "NICHE",
    availability: "in_stock",
    minPrice: "1000",
    maxPrice: "bad",
    sort: "price-asc",
    page: "1",
  });
  assert.equal(parsed.q, "side effect");
  assert.equal(parsed.brand, "initio");
  assert.equal(parsed.maxPrice, "");
  assert.equal(hasActiveCollectionFilters(parsed), true);
  assert.equal(
    buildCollectionHref("/collections/winter", parsed),
    "/collections/winter?q=side+effect&brand=initio&brandType=NICHE&availability=in_stock&minPrice=1000&sort=price-asc",
  );

  const items = [
    { card: { slug: "a" }, searchText: "angels share kilian paris edp", brandSlug: "kilian", brandName: "Kilian Paris", brandType: "NICHE", familySlug: "amber", familyNameEn: "Amber", familyNameAr: "عنبر", minPrice: 1360, inStock: true, nameSort: "angels share" },
    { card: { slug: "b" }, searchText: "althair parfums de marly edp", brandSlug: "pdm", brandName: "Parfums de Marly", brandType: "NICHE", familySlug: "vanilla", familyNameEn: "Vanilla", familyNameAr: "فانيليا", minPrice: 1350, inStock: true, nameSort: "althair" },
    { card: { slug: "c" }, searchText: "side effect initio edp", brandSlug: "initio", brandName: "INITIO", brandType: "NICHE", familySlug: "woody", familyNameEn: "Woody", familyNameAr: "خشبي", minPrice: 1400, inStock: false, nameSort: "side effect" },
  ];
  const byPrice = filterAndSortCollectionProducts(items, { ...defaults, availability: "in_stock", sort: "price-asc" }, 24);
  assert.equal(byPrice.total, 2);
  assert.deepEqual(byPrice.products.map((p) => p.slug), ["b", "a"]);
  assert.equal(byPrice.inStockCount, 2);
  assert.equal(byPrice.outOfStockCount, 1);
  assert.equal(byPrice.brands.length, 3);

  const bySearch = filterAndSortCollectionProducts(items, { ...defaults, q: "initio side" }, 24);
  assert.equal(bySearch.total, 1);
  assert.equal(bySearch.products[0].slug, "c");
});

test("collection images accept safe paths and HTTPS sources", async () => {
  const { safeImageSource, needsUnoptimizedImage } = await loadUtility("image-source");
  assert.equal(safeImageSource("/brand/cover.jpg"), "/brand/cover.jpg");
  assert.equal(safeImageSource("https://example.com/cover.jpg"), "https://example.com/cover.jpg");
  for (const value of ["//example.com/x", "/\\example.com/x", "javascript:alert(1)", "http://example.com/x", ""]) {
    assert.equal(safeImageSource(value), null);
  }
  assert.equal(needsUnoptimizedImage("https://res.cloudinary.com/demo/x.jpg"), false);
  assert.equal(needsUnoptimizedImage("https://example.com/x.jpg"), true);
  assert.equal(needsUnoptimizedImage("/brand/cover.jpg"), false);
});

test("localized collection routes remain available to the App Router", async () => {
  const { getLegacyRedirect } = await loadUtility("seo-redirects");
  for (const path of ["/en/collections", "/ar/collections/new-arrivals",
    "/en/collections/browse/niche-perfumes", "/en/collections/oud-collection"]) {
    assert.equal(getLegacyRedirect(path), null);
  }
  assert.equal(getLegacyRedirect("/collections", "", "ar"), "/ar/collections");
  assert.equal(getLegacyRedirect("/products/example"), "/en/product/example");
});
