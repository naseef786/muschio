import { beforeEach, describe, expect, it, vi } from "vitest";
import { FooterDesignConfigSchema } from "@muschio/types";
import { NewsletterService } from "../src/services/newsletter.service";
import { prisma } from "../src/prisma";

vi.mock("../src/prisma", () => ({
  prisma: {
    businessEvent: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

describe("NewsletterService", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("keeps backward compatibility with legacy footer design configs", () => {
    const parsed = FooterDesignConfigSchema.parse({ showBrandCountry: false });
    expect(parsed.showBrandCountry).toBe(false);
    expect(parsed.showNewsletter).toBe(true);
    expect(parsed.showNewsletterPreferences).toBe(true);
    expect(parsed.newsletterButtonEn).toBe("Subscribe");
  });

  it("normalizes email, deduplicates preferences, and creates a new subscriber", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.businessEvent.create).mockResolvedValue({
      id: "evt-1",
      createdAt: new Date("2026-12-09T14:00:00Z"),
    } as never);

    const res = await NewsletterService.subscribe({
      email: "  Collector@Example.AE ",
      locale: "en",
      preferences: ["new_arrivals", "oud_rare", "new_arrivals"],
      _timeElapsed: 4200,
    });

    expect(res.status).toBe("subscribed");
    expect(res.alreadySubscribed).toBe(false);
    expect(res.botDiscarded).toBe(false);
    expect(res.subscriber).toMatchObject({
      email: "collector@example.ae",
      locale: "en",
      preferences: ["new_arrivals", "oud_rare"],
      status: "ACTIVE",
    });
    expect(prisma.businessEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventName: "NEWSLETTER_SUBSCRIBED",
        aggregateType: "NEWSLETTER",
        aggregateId: "collector@example.ae",
      }),
    });
  });

  it("updates an existing active subscriber while keeping original subscribedAt", async () => {
    vi.mocked(prisma.businessEvent.findFirst).mockResolvedValue({
      id: "evt-old",
      eventName: "NEWSLETTER_SUBSCRIBED",
      payload: {
        email: "vip@muschio.ae",
        status: "ACTIVE",
        subscribedAt: "2026-11-01T10:00:00.000Z",
        source: "storefront_footer",
      },
    } as never);
    vi.mocked(prisma.businessEvent.create).mockResolvedValue({
      id: "evt-2",
      createdAt: new Date("2026-12-09T14:05:00Z"),
    } as never);

    const res = await NewsletterService.subscribe({
      email: "vip@muschio.ae",
      locale: "ar",
      preferences: ["sample_sets"],
      _timeElapsed: 3500,
    });

    expect(res.status).toBe("updated");
    expect(res.alreadySubscribed).toBe(true);
    expect(res.subscriber?.subscribedAt).toBe("2026-11-01T10:00:00.000Z");
    expect(res.subscriber?.locale).toBe("ar");
    expect(res.subscriber?.preferences).toEqual(["sample_sets"]);
  });

  it("rejects invalid emails and too-fast bot submissions, and discards honeypots silently", async () => {
    const honeypot = await NewsletterService.subscribe({
      email: "bot@example.com",
      website: "https://spam.invalid",
    });
    expect(honeypot.botDiscarded).toBe(true);
    expect(prisma.businessEvent.create).not.toHaveBeenCalled();

    await expect(
      NewsletterService.subscribe({ email: "vip@muschio.ae", _timeElapsed: 200 }),
    ).rejects.toThrow("Submission submitted too rapidly");

    await expect(
      NewsletterService.subscribe({ email: "not-an-email", _timeElapsed: 3000 }),
    ).rejects.toThrow("Please enter a valid email address");
  });

  it("folds subscriber history by latest event and computes summary metrics", async () => {
    vi.mocked(prisma.businessEvent.findMany).mockResolvedValue([
      {
        id: "e3",
        eventName: "NEWSLETTER_UNSUBSCRIBED",
        aggregateId: "two@example.com",
        createdAt: new Date("2026-12-09T12:00:00Z"),
        payload: {
          email: "two@example.com",
          locale: "ar",
          preferences: ["oud_rare"],
          status: "UNSUBSCRIBED",
          subscribedAt: "2026-12-01T10:00:00.000Z",
          updatedAt: "2026-12-09T12:00:00.000Z",
        },
      },
      {
        id: "e2",
        eventName: "NEWSLETTER_SUBSCRIBED",
        aggregateId: "one@example.com",
        createdAt: new Date("2026-12-09T11:00:00Z"),
        payload: {
          email: "one@example.com",
          locale: "en",
          preferences: ["new_arrivals", "private_offers"],
          status: "ACTIVE",
          subscribedAt: "2026-12-09T11:00:00.000Z",
          updatedAt: "2026-12-09T11:00:00.000Z",
        },
      },
      {
        id: "e1",
        eventName: "NEWSLETTER_SUBSCRIBED",
        aggregateId: "two@example.com",
        createdAt: new Date("2026-12-01T10:00:00Z"),
        payload: {
          email: "two@example.com",
          locale: "ar",
          preferences: ["oud_rare"],
          status: "ACTIVE",
          subscribedAt: "2026-12-01T10:00:00.000Z",
          updatedAt: "2026-12-01T10:00:00.000Z",
        },
      },
    ] as never);

    const summary = await NewsletterService.listSubscribers({ status: "ACTIVE" });
    expect(summary.stats.total).toBe(2);
    expect(summary.stats.active).toBe(1);
    expect(summary.stats.unsubscribed).toBe(1);
    expect(summary.stats.preferenceCounts.new_arrivals).toBe(1);
    expect(summary.stats.preferenceCounts.private_offers).toBe(1);
    expect(summary.subscribers.map((s) => s.email)).toEqual(["one@example.com"]);
  });
});
