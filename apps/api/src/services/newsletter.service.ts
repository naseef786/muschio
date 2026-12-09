import {
  NewsletterPreference,
  NewsletterSubscribeSchema,
  NEWSLETTER_PREFERENCE_KEYS,
} from "@muschio/types";
import { ApiError } from "../middleware/error-handler";
import { prisma } from "../prisma";
import { EmailService } from "./email.service";

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  locale: "en" | "ar";
  preferences: NewsletterPreference[];
  source: string;
  status: "ACTIVE" | "UNSUBSCRIBED";
  subscribedAt: string;
  updatedAt: string;
  unsubscribedAt?: string | null;
}

export interface NewsletterSubscribersSummary {
  subscribers: NewsletterSubscriberRecord[];
  stats: {
    total: number;
    active: number;
    unsubscribed: number;
    enCount: number;
    arCount: number;
    preferenceCounts: Record<NewsletterPreference, number>;
  };
}

const PREFERENCE_LABELS: Record<NewsletterPreference, { en: string; ar: string }> = {
  new_arrivals: { en: "New Arrivals", ar: "أحدث الإصدارات" },
  oud_rare: { en: "Oud & Rare Extraits", ar: "العود والنوادر" },
  sample_sets: { en: "Sample Sets", ar: "مجموعات العينات" },
  private_offers: { en: "Private UAE Offers", ar: "عروض خاصة بالإمارات" },
};

export class NewsletterService {
  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  static async subscribe(rawInput: unknown) {
    const bodyObj = rawInput && typeof rawInput === "object" ? (rawInput as Record<string, unknown>) : {};
    if (bodyObj._honeypot || bodyObj.honeypot || bodyObj.website) {
      return {
        status: "subscribed" as const,
        alreadySubscribed: false,
        botDiscarded: true,
        subscriber: null,
      };
    }

    if (typeof bodyObj._timeElapsed === "number" && bodyObj._timeElapsed < 1200) {
      throw new ApiError(400, "BOT_DETECTED", "Submission submitted too rapidly. Please retry.");
    }

    const parsed = NewsletterSubscribeSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ApiError(
        400,
        "INVALID_EMAIL",
        parsed.error.issues[0]?.message || "Please enter a valid email address.",
      );
    }

    const email = this.normalizeEmail(parsed.data.email);
    const uniquePreferences = Array.from(new Set(parsed.data.preferences));
    const locale = parsed.data.locale;
    const source = parsed.data.source || "storefront_footer";
    const nowIso = new Date().toISOString();

    const latest = await prisma.businessEvent.findFirst({
      where: {
        aggregateType: "NEWSLETTER",
        aggregateId: email,
      },
      orderBy: { createdAt: "desc" },
    });

    const latestPayload = (latest?.payload || {}) as Partial<NewsletterSubscriberRecord>;
    const wasActive = latest?.eventName === "NEWSLETTER_SUBSCRIBED" && latestPayload.status === "ACTIVE";
    const subscribedAt = latestPayload.subscribedAt || nowIso;

    const recordPayload = {
      email,
      locale,
      preferences: uniquePreferences,
      source: latestPayload.source || source,
      status: "ACTIVE" as const,
      subscribedAt,
      updatedAt: nowIso,
      unsubscribedAt: null,
    };

    const event = await prisma.businessEvent.create({
      data: {
        eventName: "NEWSLETTER_SUBSCRIBED",
        aggregateType: "NEWSLETTER",
        aggregateId: email,
        payload: recordPayload as any,
      },
    });

    const subscriber: NewsletterSubscriberRecord = {
      id: event.id,
      ...recordPayload,
    };

    return {
      status: wasActive ? ("updated" as const) : ("subscribed" as const),
      alreadySubscribed: wasActive,
      botDiscarded: false,
      subscriber,
    };
  }

  static async sendWelcomeEmail(subscriber: NewsletterSubscriberRecord | null) {
    if (!subscriber) return { skipped: true };
    const isAr = subscriber.locale === "ar";
    const prefsText = subscriber.preferences.length > 0
      ? subscriber.preferences.map((key) => (isAr ? PREFERENCE_LABELS[key].ar : PREFERENCE_LABELS[key].en)).join(" · ")
      : isAr
        ? "جميع الإصدارات والعروض الخاصة"
        : "All new arrivals & private UAE releases";

    const safeEmail = EmailService.escapeHtml(subscriber.email);
    const safePrefs = EmailService.escapeHtml(prefsText);
    const subject = isAr
      ? "مرحباً بك في قائمة موسكيو الخاصة للعطور"
      : "Welcome to the Muschio Private List";

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; background: #141714; color: #F5F4F0; padding: 32px 28px; border-radius: 12px;" dir="${isAr ? "rtl" : "ltr"}">
        <div style="font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #B5C4A7; margin-bottom: 10px;">
          ${isAr ? "قائمة موسكيو الخاصة" : "MUSCHIO PRIVATE LIST"}
        </div>
        <h1 style="font-size: 24px; font-weight: 500; margin: 0 0 12px; color: #FFFFFF;">
          ${isAr ? "شكراً لانضمامك إلى موسكيو" : "You're on the Muschio List"}
        </h1>
        <p style="font-size: 14px; line-height: 1.7; color: #D4D1C8; margin: 0 0 20px;">
          ${
            isAr
              ? `تم تأكيد اشتراك بريدك (${safeEmail}) للحصول على إشعارات مبكرة حول أحدث الإصدارات، نوادر العود، والعروض الحصرية داخل الإمارات.`
              : `Your email (${safeEmail}) is confirmed for early access to new fragrance arrivals, seasonal restocks, and private UAE offers.`
          }
        </p>
        <div style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 14px 16px; margin-bottom: 24px;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #B5C4A7; margin-bottom: 4px;">
            ${isAr ? "اهتماماتك المختارة" : "Selected Interests"}
          </div>
          <div style="font-size: 13px; color: #FFFFFF;">${safePrefs}</div>
        </div>
        <a href="https://www.muschio.ae/${isAr ? "ar" : "en"}/shop" style="display: inline-block; background: #46513B; color: #FFFFFF; text-decoration: none; padding: 12px 22px; border-radius: 999px; font-size: 13px; font-weight: 600;">
          ${isAr ? "تصفح العطور" : "Explore Fragrances"}
        </a>
      </div>
    `;

    return EmailService.sendEmail({
      to: subscriber.email,
      subject,
      html,
    });
  }

  static async unsubscribe(rawEmail: string) {
    const email = this.normalizeEmail(String(rawEmail || ""));
    if (!email || !email.includes("@")) {
      throw new ApiError(400, "INVALID_EMAIL", "A valid email address is required.");
    }

    const latest = await prisma.businessEvent.findFirst({
      where: {
        aggregateType: "NEWSLETTER",
        aggregateId: email,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!latest) {
      return { email, status: "UNSUBSCRIBED" as const, updated: false };
    }

    const prev = (latest.payload || {}) as Partial<NewsletterSubscriberRecord>;
    const nowIso = new Date().toISOString();
    await prisma.businessEvent.create({
      data: {
        eventName: "NEWSLETTER_UNSUBSCRIBED",
        aggregateType: "NEWSLETTER",
        aggregateId: email,
        payload: {
          ...prev,
          email,
          status: "UNSUBSCRIBED",
          unsubscribedAt: nowIso,
          updatedAt: nowIso,
        } as any,
      },
    });

    return { email, status: "UNSUBSCRIBED" as const, updated: true };
  }

  static async deleteSubscriber(rawEmail: string) {
    const email = this.normalizeEmail(String(rawEmail || ""));
    if (!email) {
      throw new ApiError(400, "INVALID_EMAIL", "Subscriber email is required.");
    }
    const deleted = await prisma.businessEvent.deleteMany({
      where: {
        aggregateType: "NEWSLETTER",
        aggregateId: email,
      },
    });
    return { email, deletedCount: deleted.count };
  }

  static async listSubscribers(options?: {
    status?: "ALL" | "ACTIVE" | "UNSUBSCRIBED";
    search?: string;
  }): Promise<NewsletterSubscribersSummary> {
    const events = await prisma.businessEvent.findMany({
      where: { aggregateType: "NEWSLETTER" },
      orderBy: { createdAt: "desc" },
      take: 2000,
    });

    const latestByEmail = new Map<string, NewsletterSubscriberRecord>();
    for (const event of events) {
      const email = this.normalizeEmail(event.aggregateId);
      if (!email || latestByEmail.has(email)) continue;
      const payload = (event.payload || {}) as Partial<NewsletterSubscriberRecord>;
      const status: "ACTIVE" | "UNSUBSCRIBED" =
        event.eventName === "NEWSLETTER_UNSUBSCRIBED" || payload.status === "UNSUBSCRIBED"
          ? "UNSUBSCRIBED"
          : "ACTIVE";

      latestByEmail.set(email, {
        id: event.id,
        email,
        locale: payload.locale === "ar" ? "ar" : "en",
        preferences: Array.isArray(payload.preferences)
          ? payload.preferences.filter((p): p is NewsletterPreference =>
              (NEWSLETTER_PREFERENCE_KEYS as readonly string[]).includes(p),
            )
          : [],
        source: typeof payload.source === "string" ? payload.source : "storefront_footer",
        status,
        subscribedAt: payload.subscribedAt || event.createdAt.toISOString(),
        updatedAt: payload.updatedAt || event.createdAt.toISOString(),
        unsubscribedAt: payload.unsubscribedAt || null,
      });
    }

    const allSubscribers = Array.from(latestByEmail.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    const preferenceCounts: Record<NewsletterPreference, number> = {
      new_arrivals: 0,
      oud_rare: 0,
      sample_sets: 0,
      private_offers: 0,
    };

    let active = 0;
    let unsubscribed = 0;
    let enCount = 0;
    let arCount = 0;

    for (const item of allSubscribers) {
      if (item.status === "ACTIVE") {
        active += 1;
        for (const pref of item.preferences) {
          preferenceCounts[pref] = (preferenceCounts[pref] || 0) + 1;
        }
      } else {
        unsubscribed += 1;
      }
      if (item.locale === "ar") arCount += 1;
      else enCount += 1;
    }

    const statusFilter = options?.status || "ALL";
    const query = (options?.search || "").trim().toLowerCase();

    const filtered = allSubscribers.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (query && !item.email.toLowerCase().includes(query)) return false;
      return true;
    });

    return {
      subscribers: filtered,
      stats: {
        total: allSubscribers.length,
        active,
        unsubscribed,
        enCount,
        arCount,
        preferenceCounts,
      },
    };
  }
}
