import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveBannerButtonPlacement } from "@muschio/types";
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
});
