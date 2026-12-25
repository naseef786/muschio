import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BannerService } from "../src/services/banner.service";
import { DEFAULT_STORE_SETTINGS, SettingsService } from "../src/services/settings.service";
import { DiscoverySetService } from "../src/services/discovery-set.service";
import { prisma } from "../src/prisma";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("no hardcoded fallbacks and fail-closed CMS/catalog behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("never auto-creates default banners or MUSCHIO20 offers when DB is empty", async () => {
    const findMany = vi.spyOn(prisma.banner, "findMany").mockResolvedValue([]);
    const createMany = vi.spyOn(prisma.banner, "createMany").mockResolvedValue({ count: 0 });
    vi.spyOn(prisma.businessEvent, "findMany").mockResolvedValue([]);

    const active = await BannerService.getActiveBanners("CAMPAIGN_MID");
    const all = await BannerService.getAllBanners();
    await BannerService.ensureDefaultBanners();

    expect(active).toEqual([]);
    expect(all).toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(createMany).not.toHaveBeenCalled();
  });

  it("never auto-creates homepage sections when DB is empty or hidden", async () => {
    vi.spyOn(prisma.homepageSection, "findMany").mockResolvedValue([]);
    const upsert = vi.spyOn(prisma.homepageSection, "upsert").mockResolvedValue({} as any);

    expect(await BannerService.getVisibleSections()).toEqual([]);
    expect(await BannerService.getAllSections()).toEqual([]);
    await BannerService.ensureDefaultSections();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("deletes homepage sections and returns 404 when absent", async () => {
    const findUnique = vi.spyOn(prisma.homepageSection, "findUnique");
    const del = vi.spyOn(prisma.homepageSection, "delete").mockResolvedValue({ sectionType: "DISCOVERY_SETS" } as any);

    findUnique.mockResolvedValueOnce(null);
    await expect(BannerService.deleteSection("DISCOVERY_SETS")).rejects.toMatchObject({
      statusCode: 404,
      code: "SECTION_NOT_FOUND",
    });

    findUnique.mockResolvedValueOnce({ id: "sec-1", sectionType: "DISCOVERY_SETS" } as any);
    await BannerService.deleteSection("DISCOVERY_SETS");
    expect(del).toHaveBeenCalledWith({ where: { sectionType: "DISCOVERY_SETS" } });
  });

  it("throws 503 instead of returning fake defaults when settings DB read fails", async () => {
    vi.spyOn(prisma.businessEvent, "findFirst").mockRejectedValue(new Error("db offline"));

    await expect(SettingsService.getSettings()).rejects.toMatchObject({
      statusCode: 503,
      code: "SETTINGS_UNAVAILABLE",
    });
    await expect(SettingsService.getPublishedDesignConfig()).rejects.toMatchObject({
      statusCode: 503,
      code: "DESIGN_CONFIG_UNAVAILABLE",
    });

    expect(DEFAULT_STORE_SETTINGS.announcementBarEn).toBe("");
    expect(DEFAULT_STORE_SETTINGS.announcementBarAr).toBe("");
    expect(DEFAULT_STORE_SETTINGS.freeShippingThreshold).toBe(0);
    expect(DEFAULT_STORE_SETTINGS.conciergeEmail).toBe("");
    expect(DEFAULT_STORE_SETTINGS.conciergePhone).toBe("");
  });

  it("returns unavailable discovery-set offer without inventing 280 AED price or voucher", async () => {
    vi.spyOn(prisma.product, "findFirst").mockResolvedValue(null);
    vi.spyOn(prisma.promotion, "findFirst").mockResolvedValue(null);
    vi.spyOn(prisma.productVariant, "count").mockResolvedValue(0);

    const offer = await DiscoverySetService.getDiscoverySetOffer();
    expect(offer.available).toBe(false);
    expect(offer.product).toBeNull();
    expect(offer.variant).toBeNull();
    expect(offer.voucher).toBeNull();
    expect(offer.sampleCount).toBe(0);

    await expect(
      DiscoverySetService.validateCustomSet(["v1", "v2", "v3", "v4", "v5"]),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "DISCOVERY_SET_UNAVAILABLE",
    });
  });

  it("returns authoritative discovery-set price and active voucher terms from DB only", async () => {
    vi.spyOn(prisma.product, "findFirst").mockResolvedValue({
      id: "prod-1",
      slug: "discovery-set-5x2ml",
      nameEn: "Discovery Box",
      nameAr: "صندوق العينات",
      descriptionEn: "Published description",
      descriptionAr: "وصف منشور",
      images: ["https://cdn.example.com/set.jpg"],
      brand: { name: "Muschio" },
      variants: [
        {
          id: "var-1",
          sku: "DS-5X2",
          price: 195,
          compareAtPrice: 240,
          isSampleVial: false,
          inventory: { sealedQuantity: 8, reservedQuantity: 2 },
        },
      ],
    } as any);
    vi.spyOn(prisma.promotion, "findFirst").mockResolvedValue({
      id: "promo-1",
      value: 150,
      descriptionEn: "150 AED credit under campaign terms",
      descriptionAr: "قسيمة بقيمة ١٥٠ درهم",
    } as any);
    vi.spyOn(prisma.productVariant, "count").mockResolvedValue(7);

    const offer = await DiscoverySetService.getDiscoverySetOffer();
    expect(offer.available).toBe(true);
    expect(offer.variant?.price).toBe(195);
    expect(offer.variant?.compareAtPrice).toBe(240);
    expect(offer.variant?.stock).toBe(6);
    expect(offer.voucher?.value).toBe(150);
  });

  it("keeps storefront display files free of static fallback profiles, banners, prices, and stock", () => {
    const repoRoot = path.resolve(__dirname, "../../..");
    const filesToCheck = [
      "apps/storefront/src/app/[locale]/page.tsx",
      "apps/storefront/src/components/discover-scent-section.tsx",
      "apps/storefront/src/components/header.tsx",
      "apps/storefront/src/app/[locale]/discover/sets/page.tsx",
      "apps/storefront/src/app/[locale]/scent-profile/[slug]/page.tsx",
      "apps/storefront/src/app/[locale]/shop/page.tsx",
      "apps/storefront/src/app/[locale]/notes/page.tsx",
      "apps/storefront/src/app/api/products/route.ts",
    ];

    for (const rel of filesToCheck) {
      const content = readFileSync(path.join(repoRoot, rel), "utf8");
      expect(content, rel).not.toContain("DEFAULT_SCENT_PROFILES");
      expect(content, rel).not.toContain("DEFAULT_OFFER_BANNER");
      expect(content, rel).not.toContain("DEFAULT_SECTIONS");
      expect(content, rel).not.toContain("MUSCHIO20");
      expect(content, rel).not.toContain("stockQuantity ?? 20");
      expect(content, rel).not.toContain("featuredProductCount ?? 1");
      expect(content, rel).not.toContain("280 AED");
      expect(content, rel).not.toContain("350 AED");
    }
  });
});
