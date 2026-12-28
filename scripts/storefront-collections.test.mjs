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
