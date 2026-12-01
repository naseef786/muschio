import { prisma } from "../prisma";

export interface StoreSettingsData {
  instagramUrl: string;
  instagramHandle: string;
  whatsappPhone: string;
  whatsappNumber: string;
  whatsappDefaultMsg: string;
  tiktokUrl: string;
  tiktokHandle: string;
  twitterUrl: string;
  twitterHandle: string;
  youtubeUrl: string;
  conciergeEmail: string;
  conciergePhone: string;
  announcementBarEn: string;
  announcementBarAr: string;
  freeShippingThreshold: number;
  footerTaglineEn: string;
  footerTaglineAr: string;
  footerRegionsEn: string;
  footerRegionsAr: string;
  footerSocialTitleEn: string;
  footerSocialTitleAr: string;
  footerCollectionTitleEn: string;
  footerCollectionTitleAr: string;
  footerHousesTitleEn: string;
  footerHousesTitleAr: string;
  footerCareTitleEn: string;
  footerCareTitleAr: string;
  footerCopyrightEn: string;
  footerCopyrightAr: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettingsData = {
  instagramUrl: "https://www.instagram.com/muschio_ae",
  instagramHandle: "@muschio_ae",
  whatsappPhone: "+971 54 373 1674",
  whatsappNumber: "971543731674",
  whatsappDefaultMsg: "Hello Muschio Concierge, I would like assistance with a fragrance recommendation.",
  tiktokUrl: "https://www.tiktok.com/@muschio.ae",
  tiktokHandle: "@muschio.ae",
  twitterUrl: "",
  twitterHandle: "",
  youtubeUrl: "",
  conciergeEmail: "farzeen@muschio.ae",
  conciergePhone: "+971 54 373 1674",
  announcementBarEn: "COMPLIMENTARY WHITE-GLOVE UAE DELIVERY ON ORDERS OVER 500 AED · 100% AUTHENTIC LUXURY FRAGRANCES",
  announcementBarAr: "توصيل فاخر مجاني داخل الإمارات للطلبات فوق 500 درهم · عطور أصلية ومضمونة 100%",
  freeShippingThreshold: 500,
  footerTaglineEn: "Haute Parfumerie & Niche Fragrance Platform dedicated to connoisseurs across the United Arab Emirates. Curating rare extraits de parfum, aged attars, and crystalline olfactory creations.",
  footerTaglineAr: "دار العطور الفاخرة المكرسة لعشاق العطور الراقية في دولة الإمارات العربية المتحدة. ننتقي خلاصات العطور النادرة والزيوت المعتقة من أرقى الدور العالمية.",
  footerRegionsEn: "Dubai · Abu Dhabi · Sharjah · All UAE Emirates",
  footerRegionsAr: "دبي · أبوظبي · الشارقة · كافة إمارات الدولة",
  footerSocialTitleEn: "Social Media",
  footerSocialTitleAr: "الحسابات الرسمية",
  footerCollectionTitleEn: "Shop",
  footerCollectionTitleAr: "المجموعة",
  footerHousesTitleEn: "Brands",
  footerHousesTitleAr: "دور العطور",
  footerCareTitleEn: "Help & Contact",
  footerCareTitleAr: "خدمة العملاء والكونسيرج",
  footerCopyrightEn: "All Rights Reserved.",
  footerCopyrightAr: "جميع الحقوق محفوظة.",
};

export class SettingsService {
  /**
   * Retrieves active store settings from PostgreSQL BusinessEvents ledger,
   * falling back to default GCC luxury configuration.
   */
  static async getSettings(): Promise<StoreSettingsData> {
    try {
      const event = await prisma.businessEvent.findFirst({
        where: {
          aggregateType: "SYSTEM",
          aggregateId: "store_settings",
        },
        orderBy: { createdAt: "desc" },
      });

      if (!event || !event.payload || typeof event.payload !== "object") {
        return DEFAULT_STORE_SETTINGS;
      }

      const merged: StoreSettingsData = {
        ...DEFAULT_STORE_SETTINGS,
        ...(event.payload as any),
      };

      // Normalize legacy regional copy so UAE-only launch messaging stays consistent even with older DB settings rows
      const normalizeUaeEn = (value: string) =>
        value
          .replace(/of the Arabian Gulf/gi, "across the United Arab Emirates")
          .replace(/across the Arabian Gulf/gi, "across the United Arab Emirates")
          .replace(/\bArabian Gulf\b/gi, "United Arab Emirates")
          .replace(/\bGCC DELIVERY\b/gi, "UAE DELIVERY")
          .replace(/\bGCC\b/g, "UAE");
      const normalizeUaeAr = (value: string) =>
        value
          .replace(/لكافة دول الخليج/g, "داخل الإمارات")
          .replace(/في الخليج العربي/g, "في دولة الإمارات العربية المتحدة")
          .replace(/دول الخليج/g, "الإمارات");

      return {
        ...merged,
        announcementBarEn: normalizeUaeEn(merged.announcementBarEn),
        announcementBarAr: normalizeUaeAr(merged.announcementBarAr),
        footerTaglineEn: normalizeUaeEn(merged.footerTaglineEn),
        footerTaglineAr: normalizeUaeAr(merged.footerTaglineAr),
      };
    } catch (err) {
      console.warn("[SettingsService] Falling back to default settings:", err);
      return DEFAULT_STORE_SETTINGS;
    }
  }

  /**
   * Updates store settings and records an immutable audit ledger entry.
   */
  static async updateSettings(
    newSettings: Partial<StoreSettingsData>,
    adminUserId?: string
  ): Promise<StoreSettingsData> {
    const current = await this.getSettings();
    const updated: StoreSettingsData = {
      ...current,
      ...newSettings,
      freeShippingThreshold: Number(newSettings.freeShippingThreshold ?? current.freeShippingThreshold) || 500,
    };

    await prisma.businessEvent.create({
      data: {
        eventName: "STORE_SETTINGS_UPDATED",
        aggregateType: "SYSTEM",
        aggregateId: "store_settings",
        payload: updated as any,
      },
    });

    if (adminUserId) {
      await prisma.auditLog.create({
        data: {
          adminUserId,
          action: "STORE_SETTINGS_UPDATED",
          resourceType: "SETTINGS",
          resourceId: "store_settings",
          diff: updated as any,
        },
      }).catch((e) => console.warn("[SettingsService] AuditLog skipped:", e));
    }

    return updated;
  }
}

