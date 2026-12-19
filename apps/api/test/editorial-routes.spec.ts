import { afterEach, describe, expect, it, vi } from "vitest";
import { getLegacyRedirect } from "../../storefront/src/lib/seo-redirects";

vi.mock("../../storefront/src/navigation", () => ({ Link: "a" }));

afterEach(() => vi.unstubAllEnvs());

describe("Storefront crawl metadata", () => {
  it.each([
    ["en", "en_AE", "Meet Muschio", "Muschio wordmark beside two perfume bottles on light stone"],
    ["ar", "ar_AE", "تعرّف على موسكيو", "شعار موسكيو بجانب زجاجتي عطر على حجر فاتح"],
  ] as const)("publishes the branded About preview for %s", async (locale, ogLocale, title, alt) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://store.example");
    vi.resetModules();
    const { generateMetadata } = await import("../../storefront/src/app/[locale]/about/page");

    const metadata = await generateMetadata({ params: Promise.resolve({ locale }) });
    const url = "https://store.example/brand/muschio-about-social.jpg";

    expect(metadata.openGraph).toMatchObject({
      title,
      locale: ogLocale,
      url: `https://store.example/${locale}/about`,
      images: [{ url, width: 1200, height: 630, alt }],
    });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", title, images: [{ url, alt }] });
  });

  it("uses the same configured host in robots.txt and localized page metadata", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_STORE_URL", "https://store.example/");
    vi.stubEnv("STOREFRONT_URL", "https://other.example");
    vi.resetModules();

    const { default: robots } = await import("../../storefront/src/app/robots");
    const { buildLocalizedMetadata } = await import("../../storefront/src/lib/page-metadata");
    const { alternates, robots: pageRobots } = buildLocalizedMetadata({
      locale: "ar",
      path: "/contact",
      title: "Contact",
      description: "Contact Muschio",
    });

    expect(robots().sitemap).toBe("https://store.example/sitemap.xml");
    expect(alternates?.canonical).toBe("https://store.example/ar/contact");
    expect(alternates?.languages?.["x-default"]).toBe("https://store.example/en/contact");
    expect(pageRobots).toMatchObject({ index: true, follow: true });
  });
});

describe("About and Contact destinations", () => {
  it.each(["en", "ar"])("keeps canonical %s pages reachable", (locale) => {
    expect(getLegacyRedirect(`/${locale}/about`)).toBeNull();
    expect(getLegacyRedirect(`/${locale}/contact`)).toBeNull();
  });
  it.each([
    ["/about", "/en/about"],
    ["/contact", "/en/contact"],
    ["/en/about-us", "/en/about"],
    ["/ar/contact-us", "/ar/contact"],
    ["/pages/our-story", "/en/about"],
    ["/ar/pages/contact", "/ar/contact"],
    ["/concierge", "/en/contact"],
  ])("routes %s to its dedicated page", (source, destination) => {
    expect(getLegacyRedirect(source)).toBe(destination);
  });
  it("preserves locale and query parameters for old enquiry links", () => {
    expect(getLegacyRedirect("/contact-us", "?topic=gifting", "ar")).toBe(
      "/ar/contact?topic=gifting",
    );
  });
});
