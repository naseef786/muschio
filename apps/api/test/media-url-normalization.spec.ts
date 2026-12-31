import { describe, expect, it } from "vitest";
import { normalizeProductImageUrls } from "@muschio/types";

describe("product media URL normalization", () => {
  it("keeps secure delivery URLs, removes duplicates, and rejects unsafe values", () => {
    expect(normalizeProductImageUrls([
      " https://res.cloudinary.com/example/image/upload/muschio/products/a.webp ",
      "https://res.cloudinary.com/example/image/upload/muschio/products/a.webp",
      "http://insecure.example/a.webp",
      "javascript:alert(1)",
      "/product-placeholder.svg",
    ])).toEqual([
      "https://res.cloudinary.com/example/image/upload/muschio/products/a.webp",
      "/product-placeholder.svg",
    ]);
  });

  it("uses the storefront placeholder when a record has no usable image", () => {
    expect(normalizeProductImageUrls(["", null, "not-a-url"])).toEqual(["/product-placeholder.svg"]);
  });
});
