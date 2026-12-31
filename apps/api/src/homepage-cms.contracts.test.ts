import { describe, expect, it } from "vitest";
import {
  BannerAdminInputSchema,
  BannerCreateInputSchema,
  HomepageSectionReorderSchema,
  HomepageSectionUpsertSchema,
} from "@muschio/types";

describe("homepage CMS contracts", () => {
  it("accepts a complete banner payload used by the admin editor", () => {
    const result = BannerCreateInputSchema.safeParse({
      slot: "HERO_SLIDER",
      titleEn: "Winter Campaign",
      titleAr: "حملة الشتاء",
      imageUrl: "https://res.cloudinary.com/example/image/upload/winter.jpg",
      ctaTextEn: "Shop the edit",
      ctaUrl: "/collections/winter-sillage-edit",
      showHeadline: true,
      buttonPlacement: "COPY",
      sortOrder: 0,
      isActive: true,
    });

    expect(result.success).toBe(true);
  });

  it("rejects malformed banner layout and invalid section input", () => {
    expect(BannerAdminInputSchema.safeParse({ buttonPlacement: "INVALID" }).success).toBe(false);
    expect(HomepageSectionUpsertSchema.safeParse({ sectionType: "NOT_A_SECTION" }).success).toBe(false);
    expect(
      HomepageSectionReorderSchema.safeParse({
        ordering: [{ sectionType: "HERO_BANNER", sortOrder: -1 }],
      }).success,
    ).toBe(false);
  });

  it("keeps section order bounded and typed", () => {
    const result = HomepageSectionReorderSchema.safeParse({
      ordering: [
        { sectionType: "HERO_BANNER", sortOrder: 0 },
        { sectionType: "FEATURED_PRODUCTS", sortOrder: 1 },
      ],
    });

    expect(result.success).toBe(true);
  });
});
