import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { SearchService } from "../src/services/search.service";
import { prisma } from "../src/prisma";
import { pushRecentSearch, readRecentSearches, deleteRecentSearch, purgeRecentSearches, subscribeRecentSearches } from "../../storefront/src/lib/recent-searches";

vi.mock("../src/prisma", () => ({ prisma: {
  product: { findFirst: vi.fn() }, businessEvent: { create: vi.fn(), groupBy: vi.fn() },
} }));

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("search discovery statistics", () => {
  it("counts recognized completed terms without storing customer identifiers", async () => {
    vi.mocked(prisma.product.findFirst).mockResolvedValue({ id: "published" } as never);
    await SearchService.recordSearch("  Creed  ");
    expect(prisma.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ isPublished: true }) }));
    expect(prisma.businessEvent.create).toHaveBeenCalledWith({ data: {
      eventName: "SEARCH_COMPLETED", aggregateType: "SEARCH_TERM", aggregateId: "creed", payload: {},
    } });
  });
  it("does not publish arbitrary input or invalid search terms", async () => {
    vi.mocked(prisma.product.findFirst).mockResolvedValue(null);
    await SearchService.recordSearch("customer@example.test");
    expect(prisma.businessEvent.create).not.toHaveBeenCalled();
    await expect(SearchService.recordSearch("a")).rejects.toMatchObject({ statusCode: 400 });
    await expect(SearchService.recordSearch("a".repeat(101))).rejects.toMatchObject({ statusCode: 400 });
  });
  it("ranks actual searches from the last 30 days after at least three completions", async () => {
    vi.mocked(prisma.businessEvent.groupBy).mockResolvedValue([{ aggregateId: "creed" }, { aggregateId: "oud" }] as never);
    expect(await SearchService.getPopularSearches()).toEqual(["creed", "oud"]);
    expect(prisma.businessEvent.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      having: { aggregateId: { _count: { gte: 3 } } },
      orderBy: { _count: { aggregateId: "desc" } },
      take: 8,
      where: expect.objectContaining({ createdAt: { gte: expect.any(Date) } }),
    }));
  });
});

describe("recent searches on this device", () => {
  let cache: Map<string, string>;
  beforeEach(() => {
    cache = new Map();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => cache.get(key) || null,
      setItem: (key: string, value: string) => cache.set(key, value),
      removeItem: (key: string) => cache.delete(key),
    });
  });
  it("persists full terms, deduplicates and keeps the most recent eight", () => {
    pushRecentSearch(" Creed "); pushRecentSearch("Oud"); pushRecentSearch("creed");
    expect(readRecentSearches()).toEqual(["creed", "Oud"]);
    for (let i = 0; i < 10; i++) pushRecentSearch(`Perfume ${i}`);
    expect(readRecentSearches()).toHaveLength(8);
    expect(readRecentSearches()[0]).toBe("Perfume 9");
  });
  it("syncs removals and clearing across subscribed search surfaces", () => {
    const callback = vi.fn(); const unsubscribe = subscribeRecentSearches(callback);
    pushRecentSearch("Amber"); pushRecentSearch("Rose"); deleteRecentSearch("Amber");
    expect(callback).toHaveBeenLastCalledWith(["Rose"]);
    purgeRecentSearches();
    expect(readRecentSearches()).toEqual([]);
    expect(callback).toHaveBeenLastCalledWith([]);
    unsubscribe();
  });
  it("handles broken or unavailable browser storage", () => {
    cache.set("muschio_recent_searches", "invalid JSON");
    expect(readRecentSearches()).toEqual([]);
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("disabled"); }, setItem: () => { throw new Error("disabled"); } });
    expect(pushRecentSearch("Vanilla")).toEqual(["Vanilla"]);
  });
});
