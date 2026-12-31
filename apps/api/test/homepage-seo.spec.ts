import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import HomePage, { generateMetadata } from "../../storefront/src/app/[locale]/page";
import { SITE_URL } from "../../storefront/src/lib/site-url";

const requireFromStorefront = createRequire(new URL("../../storefront/package.json", import.meta.url));
const { renderToStaticMarkup } = requireFromStorefront("react-dom/server") as {
  renderToStaticMarkup: (page: unknown) => string;
};

const cms = vi.hoisted(() => ({ banners: vi.fn(), sections: vi.fn() }));

vi.mock("@muschio/api", () => ({
  BannerService: { getActiveBanners: cms.banners, getVisibleSections: cms.sections },
  CatalogService: { getBrands: async () => [], getScentProfiles: async () => [] },
  DiscoverySetService: { getDiscoverySetOffer: async () => null },
  SettingsService: { getPublishedDesignConfig: async () => null },
  prisma: { blogPost: { findFirst: async () => null } },
}));

vi.mock("../../storefront/src/lib/collections", () => ({ getCollectionDirectory: async () => [] }));
vi.mock("../../storefront/src/navigation", () => ({ Link: "a" }));

describe("homepage search metadata and headings", () => {
  it.each([
    { locale: "en", heading: "Niche & Designer Perfumes in the UAE", brand: "Muschio" },
    { locale: "ar", heading: "عطور النيش وعطور المصممين في الإمارات", brand: "موسكيو" },
  ] as const)("renders one visible $locale page heading with or without campaigns", async ({ locale, heading, brand }) => {
    const props = { params: Promise.resolve({ locale }) };
    const title = `${heading} | ${brand}`;
    const metadata = await generateMetadata(props);
    expect(metadata.title).toEqual({ absolute: title });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(`${SITE_URL}/${locale}`);
    expect(metadata.alternates?.languages).toMatchObject({ en: `${SITE_URL}/en`, ar: `${SITE_URL}/ar` });
    expect(metadata.openGraph).toMatchObject({ title, description: metadata.description });
    expect(metadata.twitter).toMatchObject({ title, description: metadata.description });

    cms.sections.mockResolvedValue([]);
    cms.banners.mockResolvedValue([]);
    const introOnly = renderToStaticMarkup(await HomePage(props));

    cms.sections.mockResolvedValue([{ id: "hero", isVisible: true, sectionType: "HERO_BANNER" }]);
    cms.banners.mockImplementation(async (slot) => slot === "HERO_SLIDER" ? [
      { id: "desktop", titleEn: "Winter Campaign", titleAr: "حملة الشتاء", eyebrowEn: "MUSCHIO UAE", eyebrowAr: "موسكيو الإمارات", showOnMobile: false },
      { id: "mobile", titleEn: "Winter Samples", titleAr: "عيّنات الشتاء", eyebrowEn: "Seasonal Edit", eyebrowAr: "مختارات الموسم", showOnDesktop: false },
    ] : []);
    const withCampaigns = renderToStaticMarkup(await HomePage(props));

    for (const html of [introOnly, withCampaigns]) {
      const headings = [...html.matchAll(/<h1\b([^>]*)>(.*?)<\/h1>/g)];
      expect(headings).toHaveLength(1);
      expect(headings[0][1]).not.toContain("sr-only");
      expect(headings[0][2].replaceAll("&amp;", "&")).toBe(heading);
      expect(html).toContain('href="/shop"');
      expect(html).toContain('href="/discover/ai"');
    }
    expect(withCampaigns.match(/<h2\b/g)).toHaveLength(2);
    expect(withCampaigns).toContain(locale === "ar" ? "مختارات الموسم" : "Seasonal Edit");
    expect(withCampaigns).not.toMatch(/MUSCHIO UAE|موسكيو الإمارات/);
  });
});
