import { describe, expect, it, vi, beforeEach } from "vitest";
import { parseSeoMetadataInput } from "../src/services/seo-metadata";
import { getCatalogSlugRedirect, recordCatalogSlugChange, validateCatalogSlug } from "../src/services/catalog-slugs";
import { NotesService } from "../src/services/notes.service";
import { prisma } from "../src/prisma";
import { buildLocalizedMetadata, buildShopMetadata } from "../../storefront/src/lib/page-metadata";
import { generateProductJsonLd, generateArticleJsonLd, safeJsonLd } from "../../storefront/src/lib/seo";
import { getLegacyRedirect, resolveProductSlug } from "../../storefront/src/lib/seo-redirects";
import robots from "../../storefront/src/app/robots";
import { selectInitialProductVariant } from "../../storefront/src/lib/product-variant-selection";

vi.mock("../src/prisma", () => ({ prisma: {
  businessEvent: { create: vi.fn(), findFirst: vi.fn() },
  product: { findUnique: vi.fn() }, brand: { findUnique: vi.fn() },
  note: { findUnique: vi.fn(), findFirst: vi.fn() }, productNote: { findMany: vi.fn() },
} }));
beforeEach(() => vi.resetAllMocks());

describe("SEO metadata and crawl rules", () => {
  it("preserves exact titles and uses the same language URLs for canonical alternates", () => {
    const metadata = buildLocalizedMetadata({ locale: "en", path: "/product/oud", title: "Client title | Muschio", description: "Client description" });
    expect(metadata.title).toEqual({ absolute: "Client title | Muschio" });
    expect(metadata.alternates?.languages?.en).toBe(metadata.alternates?.canonical);
    expect(metadata.openGraph).toMatchObject({ title: "Client title | Muschio", description: "Client description" });
  });
  it("lets crawlers read noindex without advertising utility pages in hreflang", () => {
    const metadata = buildLocalizedMetadata({ locale: "ar", path: "/auth", title: "Sign in", description: "Sign in", index: false });
    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates?.languages).toEqual({});
    expect(robots().rules).toEqual([{ userAgent: "*", allow: "/", disallow: ["/api/"] }]);
  });
  it("gives pagination its own canonical and keeps filtered combinations out of search", () => {
    const metadata = buildShopMetadata("en", { page: "3", utm_source: "campaign" });
    expect(metadata.alternates?.canonical).toMatch(/\/en\/shop\?page=3$/);
    expect(metadata.title).toEqual({ absolute: "Shop Niche & Luxury Perfumes | Muschio — Page 3" });
    expect(buildShopMetadata("en", { page: "2", brand: "creed" }).robots).toMatchObject({ index: false });
  });
  it("does not let old aliases override real catalog URLs or guess unrelated products", () => {
    expect(getLegacyRedirect("/en/notes/vetiver")).toBeNull();
    expect(getLegacyRedirect("/ar/product/aventus")).toBeNull();
    expect(getLegacyRedirect("/en/brands/mfk")).toBeNull();
    expect(getLegacyRedirect("/ar/collections/creed.atom")).toBe("/ar/brands/creed");
    expect(getLegacyRedirect("/collections/creed.atom")).toBe("/en/brands/creed");
    expect(getLegacyRedirect("/policies/terms", "?utm_source=test")).toBe("/en/terms?utm_source=test");
    expect(resolveProductSlug("totally-unknown")).toBe("totally-unknown");
    expect(() => resolveProductSlug("bad%escape")).not.toThrow();
  });
  it("stores explicit clears, preserves punctuation and rejects non-text SEO input", () => {
    expect(parseSeoMetadataInput({ metaTitle: " Exact title! ", metaDescription: "Description, with punctuation." }))
      .toEqual({ metaTitleEn: "Exact title!", metaDescriptionEn: "Description, with punctuation." });
    expect(parseSeoMetadataInput({ metaTitleEn: null, metaTitle: "old", metaDescriptionEn: "" }))
      .toEqual({ metaTitleEn: null, metaDescriptionEn: null });
    expect(parseSeoMetadataInput({})).toEqual({});
    expect(() => parseSeoMetadataInput({ metaTitleEn: 123 })).toThrow();
  });
  it("emits absolute image URLs and safe JSON-LD without invalid ratings", () => {
    const product = generateProductJsonLd({ name: "Oud", description: "Perfume", slug: "oud", brand: "Brand", images: ["/oud.jpg"], sku: "SKU", price: 100, ratingValue: 6, reviewCount: 1 });
    expect(product.image).toEqual([expect.stringMatching(/^https?:\/\/.+\/oud.jpg$/)]);
    expect(product).not.toHaveProperty("aggregateRating");
    expect(generateArticleJsonLd({ title: "Article", description: "Story", slug: "story", imageUrl: "/story.jpg" }).image)
      .toEqual([expect.stringMatching(/^https?:\/\/.+\/story.jpg$/)]);
    expect(safeJsonLd({ text: "</script>" })).not.toContain("</script>");
  });
  it("keeps the offer price, SKU and availability tied to the size shown on load", () => {
    const variants = [
      { sku: "DEFAULT", price: 200, stockQuantity: 0, isDefault: true },
      { sku: "OTHER", price: 350, stockQuantity: 4, isDefault: false },
    ];
    const selected = selectInitialProductVariant(variants)!;
    const result = generateProductJsonLd({ name: "Oud", description: "Perfume", slug: "oud", brand: "Brand", images: [], sku: selected.sku, price: selected.price, inStock: selected.stockQuantity > 0 });
    expect(result.sku).toBe("DEFAULT");
    expect(result.offers).toMatchObject({ price: "200.00", availability: "https://schema.org/OutOfStock" });
  });
});

describe("catalog URL integrity", () => {
  it("does not turn an unknown note slug into a partial-match soft 404", async () => {
    vi.mocked(prisma.note.findFirst).mockResolvedValue(null);
    expect(await NotesService.getNoteBySlug("unknown")).toBeNull();
    expect(prisma.note.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.productNote.findMany).not.toHaveBeenCalled();
  });
  it("rejects conflicting URLs before recording a rename", async () => {
    vi.mocked(prisma.product.findUnique).mockResolvedValue({ id: "other" } as never);
    await expect(recordCatalogSlugChange(prisma as never, "product", "one", "old", "new"))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.businessEvent.create).not.toHaveBeenCalled();
    expect(() => validateCatalogSlug("../unsafe?path")).toThrow();
  });
  it("resolves old URLs directly to the current published slug", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({ payload: { id: "one" } } as never);
    vi.mocked(prisma.product.findUnique).mockResolvedValue({ slug: "third-name", isPublished: true } as never);
    expect(await getCatalogSlugRedirect("product", "first-name")).toBe("third-name");
    vi.mocked(prisma.product.findUnique).mockResolvedValue({ slug: "third-name", isPublished: false } as never);
    expect(await getCatalogSlugRedirect("product", "first-name")).toBeNull();
  });
});
