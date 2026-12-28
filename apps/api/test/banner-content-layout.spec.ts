import { beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalHeroDesignSchema, resolveBannerButtonPlacement } from "@muschio/types";
import { BannerService } from "../src/services/banner.service";
import { prisma } from "../src/prisma";

vi.mock("../src/prisma", () => ({
  prisma: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    banner: { count: vi.fn(), findMany: vi.fn(), create: vi.fn(), createMany: vi.fn(), update: vi.fn(), delete: vi.fn() },
    businessEvent: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
    homepageSection: { upsert: vi.fn() },
  },
}));

const banner = {
  id: "banner-1",
  slot: "HERO_SLIDER" as const,
  titleEn: "Campaign",
  titleAr: "حملة",
  imageUrl: "https://example.test/artwork.jpg",
};

describe("banner content controls", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma.$transaction).mockImplementation((callback: any) => callback(prisma));
    vi.mocked(prisma.banner.count).mockResolvedValue(1);
    vi.mocked(prisma.banner.create).mockResolvedValue(banner as never);
    vi.mocked(prisma.banner.update).mockResolvedValue(banner as never);
    vi.mocked(prisma.banner.findMany).mockResolvedValue([banner] as never);
    vi.mocked(prisma.businessEvent.findMany).mockResolvedValue([]);
  });

  it("applies the saved design to every hero while preserving campaign content and other slots", async () => {
    const design = GlobalHeroDesignSchema.parse({
      showHeadline: false, buttonPlacement: "COPY", contentLayout: "STACKED",
      mobileImagePosition: "TOP", desktopImagePosition: "LEFT", bannerSize: "FULL",
    });
    vi.mocked(prisma.banner.findMany).mockResolvedValue([
      { ...banner, ctaUrl: "/shop/first" },
      { ...banner, id: "hero-2", titleEn: "Second campaign", imageUrl: "/second.jpg" },
      { ...banner, id: "campaign", slot: "CAMPAIGN_MID" },
    ] as never);
    vi.mocked(prisma.businessEvent.findMany).mockResolvedValue([
      { aggregateType: "GLOBAL_HERO_DESIGN", aggregateId: "hero_design", payload: design },
      { aggregateType: "BANNER_LAYOUT", aggregateId: banner.id, payload: { contentLayout: "SPLIT", bannerLinkUrl: "/campaign", showOnMobile: false } },
    ] as never);
    const [first, second, campaign] = await BannerService.getActiveBanners();
    expect(first).toMatchObject({ ...design, ctaUrl: "/shop/first", bannerLinkUrl: "/campaign", showOnMobile: false });
    expect(second).toMatchObject({ ...design, titleEn: "Second campaign", imageUrl: "/second.jpg" });
    expect(campaign).toMatchObject({ contentLayout: "SPLIT", bannerSize: "MEDIUM" });
  });

  it("stores only design settings and rejects invalid global values before writing", async () => {
    await BannerService.updateGlobalHeroDesign({
      showHeadline: true, buttonPlacement: "COPY", mobileImagePosition: "BOTTOM", desktopImagePosition: "RIGHT",
      titleEn: "Do not copy campaign text", bannerLinkUrl: "/individual", showOnMobile: false,
    });
    const call = vi.mocked(prisma.businessEvent.create).mock.calls[0]?.[0];
    expect(call?.data).toMatchObject({ aggregateType: "GLOBAL_HERO_DESIGN", aggregateId: "hero_design" });
    expect(call?.data.payload).not.toHaveProperty("titleEn");
    expect(call?.data.payload).not.toHaveProperty("bannerLinkUrl");
    expect(call?.data.payload).not.toHaveProperty("showOnMobile");
    vi.mocked(prisma.businessEvent.create).mockClear();
    await expect(BannerService.updateGlobalHeroDesign({ desktopHeightPx: 5000 })).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.businessEvent.create).not.toHaveBeenCalled();
  });

  it("loads the saved global design without reading or rewriting individual banners", async () => {
    const design = { showHeadline: true, buttonPlacement: "COPY", mobileImagePosition: "TOP", desktopImagePosition: "LEFT" };
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({ payload: design } as never);
    expect(await BannerService.getGlobalHeroDesign()).toMatchObject(design);
    expect(prisma.banner.findMany).not.toHaveBeenCalled();
    expect(prisma.businessEvent.create).not.toHaveBeenCalled();
  });

  it("uses visible headlines and buttons below the text for existing banners", async () => {
    const [published] = await BannerService.getAllBanners();
    expect(published).toMatchObject({ showHeadline: true, buttonPlacement: "COPY" });
  });

  it("persists hidden headlines and moved buttons in the layout event", async () => {
    const created = await BannerService.createBanner({
      ...banner,
      showHeadline: false,
      buttonPlacement: "ABOVE_IMAGE",
    });
    expect(created).toMatchObject({ showHeadline: false, buttonPlacement: "ABOVE_IMAGE" });
    expect(prisma.businessEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        aggregateId: banner.id,
        payload: expect.objectContaining({ showHeadline: false, buttonPlacement: "ABOVE_IMAGE" }),
      }),
    });
  });

  it("preserves other layout options when only the button placement changes", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({
      payload: { showHeadline: false, buttonPlacement: "BELOW_IMAGE", showOnMobile: false },
    } as never);
    const updated = await BannerService.updateBanner(banner.id, { buttonPlacement: "HIDDEN" });
    expect(updated).toMatchObject({ showHeadline: false, buttonPlacement: "HIDDEN", showOnMobile: false });
    expect(prisma.banner.update).toHaveBeenCalledWith({ where: { id: banner.id }, data: {} });
  });

  it("rejects invalid layouts before opening a write transaction", async () => {
    await expect(BannerService.updateBanner(banner.id, { showHeadline: "false" as never }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("saves each button's position independently and preserves its content", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({
      payload: { primaryButtonPlacement: "ABOVE_IMAGE", secondaryButtonPlacement: "COPY" },
    } as never);
    const result = await BannerService.updateBanner(banner.id, {
      ctaTextEn: "Shop samples",
      ctaUrl: "/discover/sets",
      secondaryButtonPlacement: "HIDDEN",
    });

    expect(result).toMatchObject({ primaryButtonPlacement: "ABOVE_IMAGE", secondaryButtonPlacement: "HIDDEN" });
    expect(prisma.banner.update).toHaveBeenCalledWith({
      where: { id: banner.id },
      data: { ctaTextEn: "Shop samples", ctaUrl: "/discover/sets" },
    });
    expect(prisma.businessEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        payload: expect.objectContaining({ primaryButtonPlacement: "ABOVE_IMAGE", secondaryButtonPlacement: "HIDDEN" }),
      }),
    });
  });

  it("groups visible buttons in the stacked layout and restores their split positions", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({
      payload: { primaryButtonPlacement: "BELOW_IMAGE", secondaryButtonPlacement: "HIDDEN" },
    } as never);
    const updated = await BannerService.updateBanner(banner.id, { contentLayout: "STACKED" });

    expect(resolveBannerButtonPlacement(updated, "primary")).toBe("COPY");
    expect(resolveBannerButtonPlacement(updated, "secondary")).toBe("HIDDEN");
    expect(resolveBannerButtonPlacement({ ...updated, contentLayout: "SPLIT" }, "primary")).toBe("BELOW_IMAGE");
    expect(prisma.businessEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        payload: expect.objectContaining({ contentLayout: "STACKED", primaryButtonPlacement: "BELOW_IMAGE" }),
      }),
    });
  });

  it("saves overlay positioning and rejects invalid settings", async () => {
    const updated = await BannerService.updateBanner(banner.id, {
      contentLayout: "STACKED",
      overlayHorizontal: "CENTER",
      overlayVertical: "BOTTOM",
      overlayTone: "DARK",
    });
    expect(updated).toMatchObject({ overlayHorizontal: "CENTER", overlayVertical: "BOTTOM", overlayTone: "DARK" });
    expect(prisma.banner.update).toHaveBeenCalledWith({ where: { id: banner.id }, data: {} });
    await expect(BannerService.updateBanner(banner.id, { overlayTone: "INVALID" as never }))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it("defaults banners to borderless and saves full template, size, and text-above-image controls", async () => {
    const [published] = await BannerService.getAllBanners();
    expect(published).toMatchObject({ showBorder: false, overlayBackdrop: false, contentLayout: "SPLIT" });

    const updated = await BannerService.updateBanner(banner.id, {
      contentLayout: "TEXT_ABOVE",
      bannerSize: "FULL",
      bannerWidth: "STANDARD_1200",
      imageFit: "CONTAIN",
      desktopAspect: "CINEMATIC_21_9",
      mobileAspect: "PORTRAIT_4_5",
      desktopHeightPx: 420,
      mobileHeightPx: 280,
      showBorder: false,
      borderRadius: "LG",
      surfaceTone: "TRANSPARENT",
      overlayBackdrop: false,
      overlayGradient: true,
      bannerLinkUrl: "/brands/amouage",
      primaryButtonStyle: "GLASS",
      secondaryButtonStyle: "OUTLINE",
      primaryButtonPlacement: "COPY",
      secondaryButtonPlacement: "HIDDEN",
      unknownClientField: "should-not-hit-prisma",
    } as never);

    expect(updated).toMatchObject({
      contentLayout: "TEXT_ABOVE",
      bannerSize: "FULL",
      bannerWidth: "STANDARD_1200",
      imageFit: "CONTAIN",
      desktopAspect: "CINEMATIC_21_9",
      mobileAspect: "PORTRAIT_4_5",
      desktopHeightPx: 420,
      mobileHeightPx: 280,
      showBorder: false,
      borderRadius: "LG",
      surfaceTone: "TRANSPARENT",
      overlayBackdrop: false,
      overlayGradient: true,
      bannerLinkUrl: "/brands/amouage",
      primaryButtonStyle: "GLASS",
      secondaryButtonPlacement: "HIDDEN",
    });
    expect(prisma.banner.update).toHaveBeenCalledWith({ where: { id: banner.id }, data: {} });
  });

  it("does not resurrect deleted default banners once initialized", async () => {
    vi.mocked(prisma.banner.count).mockResolvedValue(0);
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({ id: "evt-1" } as never);

    await BannerService.ensureDefaultBanners();
    expect(prisma.banner.createMany).not.toHaveBeenCalled();
  });

  it("validates hero and brand carousel settings before saving", async () => {
    await expect(BannerService.upsertSection({ sectionType: "HERO_BANNER", config: { intervalMs: 500 } }))
      .rejects.toMatchObject({ statusCode: 400 });
    await expect(BannerService.upsertSection({ sectionType: "HOUSES_GRID", config: { cardSize: "GIANT" } }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.homepageSection.upsert).not.toHaveBeenCalled();

    await BannerService.upsertSection({
      sectionType: "HOUSES_GRID",
      titleEn: "Our Houses",
      config: { autoplay: false, intervalMs: 8000, showViewAll: false, cardSize: "SPACIOUS", brandSlugs: ["amouage"] },
    });
    expect(prisma.homepageSection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        titleEn: "Our Houses",
        config: expect.objectContaining({ autoplay: false, brandSlugs: ["amouage"] }),
      }),
    }));
  });

  it("validates content, CTA, layout, and item configs for all homepage section types", async () => {
    await expect(
      BannerService.upsertSection({
        sectionType: "DISCOVERY_SETS",
        config: { splitRatio: "INVALID" },
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });

    await expect(
      BannerService.upsertSection({
        sectionType: "FEATURED_PRODUCTS",
        config: { maxItems: 99 },
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });

    await BannerService.upsertSection({
      sectionType: "DISCOVERY_SETS",
      titleEn: "Try Five Scents First",
      config: {
        eyebrowEn: "Sample Sets",
        ctaTextEn: "Build Sample Set",
        ctaUrl: "/discover/sets",
        ctaStyle: "SOLID",
        ctaIcon: "ARROW_RIGHT",
        splitRatio: "50_50",
        imagePosition: "LEFT",
        surfaceTone: "MUTED",
        borderRadius: "LG",
        showBorder: true,
        showPrice: true,
        showSampleCount: true,
        showVoucherNote: true,
      },
    });
    expect(prisma.homepageSection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        titleEn: "Try Five Scents First",
        config: expect.objectContaining({
          ctaTextEn: "Build Sample Set",
          splitRatio: "50_50",
          showPrice: true,
          showSampleCount: true,
        }),
      }),
    }));

    await BannerService.upsertSection({
      sectionType: "DISCOVERY_STRIP",
      config: {
        items: [{ labelEn: "Oud", labelAr: "عود", url: "/shop?q=oud" }],
      },
    });
    expect(prisma.homepageSection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        config: {
          items: [{ labelEn: "Oud", labelAr: "عود", url: "/shop?q=oud" }],
        },
      }),
    }));
  });
});
