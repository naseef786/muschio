import { describe, expect, it } from "vitest";
import { readShopFilters, SHOP_PAGE_SIZE } from "./shop-catalog";

describe("shop catalog filters", () => {
  it("accepts deep links beyond the previous 100-product cap", () => {
    expect(readShopFilters({ page: "65", sort: "price-desc" })).toMatchObject({
      page: 65,
      sort: "price-desc",
    });
    expect(SHOP_PAGE_SIZE).toBe(12);
  });

  it("preserves filter aliases and exact decimal text", () => {
    expect(readShopFilters({
      scentProfile: "oud", tagSlug: "gift", minPrice: "10.05", deal: "1", availability: "out_of_stock",
    })).toMatchObject({
      profile: "oud", tag: "gift", minPrice: "10.05", deal: true, availability: "out_of_stock",
    });
  });

  it("ignores malformed filters and rejects invalid page numbers", () => {
    expect(readShopFilters({
      page: ["1", "2"], search: ["oud", "amber"], sort: "invalid", minPrice: "-1", maxPrice: "9.999",
    })).toMatchObject({
      page: 0, search: "", sort: "curated", minPrice: "", maxPrice: "",
    });
    expect(readShopFilters({ page: "0" }).page).toBe(0);
    expect(readShopFilters({}).page).toBe(1);
  });

  it("accepts only supported brand classifications", () => {
    expect(readShopFilters({ brandType: "DESIGNER" }).brandType).toBe("DESIGNER");
    expect(readShopFilters({ brandType: "NICHE" }).brandType).toBe("NICHE");
    expect(readShopFilters({ brandType: "PRIVATE_COLLECTION" }).brandType).toBe("");
  });
});
