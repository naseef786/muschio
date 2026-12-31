import { beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "../../storefront/src/app/sitemap";
import { prisma } from "../dist/index";

beforeEach(() => {
  vi.restoreAllMocks();
  for (const model of [prisma.product, prisma.brand, prisma.note, prisma.scentProfile, prisma.blogPost]) {
    vi.spyOn(model, "findMany").mockResolvedValue([]);
  }
  vi.spyOn(prisma.product, "count").mockResolvedValue(0);
  vi.spyOn(prisma.collection, "findMany").mockResolvedValue([]);
});
describe("sitemap integrity", () => {
  it("includes non-featured profile pages and consistent language alternates", async () => {
    vi.mocked(prisma.scentProfile.findMany).mockResolvedValue([{ slug: "woody", updatedAt: new Date("2026-01-01") }] as never);
    const entries = await sitemap();
    const profile = entries.find((row) => row.url.endsWith("/en/scent-profile/woody"));
    expect(profile?.alternates?.languages?.en).toBe(profile?.url);
    expect(prisma.scentProfile.findMany).toHaveBeenCalledWith({ select: { slug: true, updatedAt: true } });
    expect(entries.some((row) => /\/(auth|checkout|account|search)(\/|$)/.test(row.url))).toBe(false);
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { isPublished: true } }));
  });
  it("fails a database outage instead of serving an incomplete sitemap as successful", async () => {
    vi.mocked(prisma.product.findMany).mockRejectedValue(new Error("database unavailable"));
    await expect(sitemap()).rejects.toThrow("database unavailable");
  });
});
