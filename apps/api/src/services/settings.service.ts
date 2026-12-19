import { prisma } from "../prisma";
import { applicationEnvironment } from "../config/runtime-env";
import { ApiError } from "../middleware/error-handler";
import {
  CollectionOverrideEntry,
  CollectionOverrideEntrySchema,
  DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_STOREFRONT_DESIGN_CONFIG,
  DEFAULT_STOREFRONT_POLICY,
  HomepageCollectionsConfig,
  HomepageCollectionsConfigSchema,
  PaymentSettingsConfig,
  PaymentSettingsConfigSchema,
  StorefrontDesignConfig,
  StorefrontDesignConfigSchema,
  StorefrontPolicyConfig,
  StorefrontPolicyConfigSchema,
  resolveCollectionTemplate,
} from "@muschio/types";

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

  /**
   * Parses and validates partial or complete StorefrontDesignConfig payloads safely.
   */
  private static parseDesignConfig(raw: unknown): StorefrontDesignConfig {
    const obj = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
    const merged = {
      collectionTemplate: {
        ...DEFAULT_STOREFRONT_DESIGN_CONFIG.collectionTemplate,
        ...(obj.collectionTemplate || {}),
      },
      brandDirectory: {
        ...DEFAULT_STOREFRONT_DESIGN_CONFIG.brandDirectory,
        ...(obj.brandDirectory || {}),
      },
      productGallery: {
        ...DEFAULT_STOREFRONT_DESIGN_CONFIG.productGallery,
        ...(obj.productGallery || {}),
      },
      footer: {
        ...DEFAULT_STOREFRONT_DESIGN_CONFIG.footer,
        ...(obj.footer || {}),
      },
      collectionOverrides: {
        ...DEFAULT_STOREFRONT_DESIGN_CONFIG.collectionOverrides,
        ...(obj.collectionOverrides || {}),
      },
      homepageCollections: {
        ...DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG,
        ...(obj.homepageCollections || {}),
      },
    };
    const parsed = StorefrontDesignConfigSchema.safeParse(merged);
    if (!parsed.success) {
      throw new ApiError(
        400,
        "INVALID_DESIGN_CONFIG",
        parsed.error.issues[0]?.message || "Invalid storefront design configuration",
      );
    }
    return parsed.data;
  }

  private static extractConfigFromPayload(payload: unknown): StorefrontDesignConfig {
    if (!payload || typeof payload !== "object") {
      return DEFAULT_STOREFRONT_DESIGN_CONFIG;
    }
    const raw = (payload as any).config ?? payload;
    try {
      return this.parseDesignConfig(raw);
    } catch {
      return DEFAULT_STOREFRONT_DESIGN_CONFIG;
    }
  }

  /**
   * Public storefront source of truth: ONLY returns published configuration.
   */
  static async getPublishedDesignConfig(): Promise<StorefrontDesignConfig> {
    try {
      const event = await prisma.businessEvent.findFirst({
        where: {
          aggregateType: "SYSTEM",
          aggregateId: "storefront_design_config",
          eventName: { in: ["STOREFRONT_DESIGN_PUBLISHED", "STOREFRONT_DESIGN_ROLLED_BACK", "STOREFRONT_DESIGN_RESET"] },
        },
        orderBy: { createdAt: "desc" },
      });
      if (!event) return DEFAULT_STOREFRONT_DESIGN_CONFIG;
      return this.extractConfigFromPayload(event.payload);
    } catch (err) {
      console.warn("[SettingsService] Falling back to default design config:", err);
      return DEFAULT_STOREFRONT_DESIGN_CONFIG;
    }
  }

  /**
   * Admin full state: draft, published, dirty indicator, and version history.
   */
  static async getDesignConfigState() {
    const published = await this.getPublishedDesignConfig();
    const [latestDraft, historyEvents] = await Promise.all([
      prisma.businessEvent
        .findFirst({
          where: {
            aggregateType: "SYSTEM",
            aggregateId: "storefront_design_draft",
          },
          orderBy: { createdAt: "desc" },
        })
        .catch(() => null),
      prisma.businessEvent
        .findMany({
          where: {
            aggregateType: "SYSTEM",
            aggregateId: "storefront_design_config",
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
        .catch(() => []),
    ]);

    const publishedAt = historyEvents[0]?.createdAt?.getTime() || 0;
    const draftIsNewer =
      Boolean(latestDraft) && latestDraft!.createdAt.getTime() > publishedAt;
    const draft = draftIsNewer
      ? this.extractConfigFromPayload(latestDraft?.payload)
      : published;

    return {
      published,
      draft,
      hasDraftChanges: draftIsNewer && JSON.stringify(draft) !== JSON.stringify(published),
      history: historyEvents.map((ev, index) => {
        const p = (ev.payload as any) || {};
        return {
          id: ev.id,
          version: historyEvents.length - index,
          eventName: ev.eventName,
          adminUserId: p.adminUserId || null,
          adminEmail: p.adminEmail || null,
          note: p.note || null,
          createdAt: ev.createdAt,
          config: this.extractConfigFromPayload(ev.payload),
        };
      }),
    };
  }

  static async saveDesignDraft(
    input: unknown,
    admin?: { id?: string; email?: string; note?: string },
  ) {
    const validated = this.parseDesignConfig(input);
    const event = await prisma.businessEvent.create({
      data: {
        eventName: "STOREFRONT_DESIGN_DRAFT_SAVED",
        aggregateType: "SYSTEM",
        aggregateId: "storefront_design_draft",
        payload: {
          config: validated,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          note: admin?.note || "Draft saved",
        } as any,
      },
    });

    if (admin?.id) {
      await prisma.auditLog.create({
        data: {
          adminUserId: admin.id,
          action: "STOREFRONT_DESIGN_DRAFT_SAVED",
          resourceType: "DESIGN_CONFIG",
          resourceId: event.id,
          diff: validated as any,
        },
      }).catch(() => null);
    }

    return { draft: validated, eventId: event.id };
  }

  static async publishDesignConfig(
    input?: unknown,
    admin?: { id?: string; email?: string; note?: string },
  ) {
    const previous = await this.getPublishedDesignConfig();
    const state = input === undefined ? await this.getDesignConfigState() : null;
    const configToPublish = input !== undefined ? this.parseDesignConfig(input) : state!.draft;

    const event = await prisma.businessEvent.create({
      data: {
        eventName: "STOREFRONT_DESIGN_PUBLISHED",
        aggregateType: "SYSTEM",
        aggregateId: "storefront_design_config",
        payload: {
          config: configToPublish,
          previous,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          note: admin?.note || "Published configuration",
        } as any,
      },
    });

    // Sync latest draft pointer cleanly
    await prisma.businessEvent.create({
      data: {
        eventName: "STOREFRONT_DESIGN_DRAFT_SYNC",
        aggregateType: "SYSTEM",
        aggregateId: "storefront_design_draft",
        payload: { config: configToPublish } as any,
      },
    }).catch(() => null);

    if (admin?.id) {
      await prisma.auditLog.create({
        data: {
          adminUserId: admin.id,
          action: "STOREFRONT_DESIGN_PUBLISHED",
          resourceType: "DESIGN_CONFIG",
          resourceId: event.id,
          diff: { previous, published: configToPublish } as any,
        },
      }).catch(() => null);
    }

    return configToPublish;
  }

  static async resetDesignConfig(admin?: { id?: string; email?: string }) {
    const previous = await this.getPublishedDesignConfig();
    const defaults = DEFAULT_STOREFRONT_DESIGN_CONFIG;
    const event = await prisma.businessEvent.create({
      data: {
        eventName: "STOREFRONT_DESIGN_RESET",
        aggregateType: "SYSTEM",
        aggregateId: "storefront_design_config",
        payload: {
          config: defaults,
          previous,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          note: "Reset to validated defaults",
        } as any,
      },
    });

    if (admin?.id) {
      await prisma.auditLog.create({
        data: {
          adminUserId: admin.id,
          action: "STOREFRONT_DESIGN_RESET",
          resourceType: "DESIGN_CONFIG",
          resourceId: event.id,
          diff: { previous, published: defaults } as any,
        },
      }).catch(() => null);
    }

    return defaults;
  }

  static async rollbackDesignConfig(
    versionEventId: string,
    admin?: { id?: string; email?: string },
  ) {
    const target = await prisma.businessEvent.findUnique({
      where: { id: versionEventId },
    });
    if (!target || target.aggregateId !== "storefront_design_config") {
      throw new ApiError(404, "VERSION_NOT_FOUND", "Configuration version not found");
    }
    const previous = await this.getPublishedDesignConfig();
    const restored = this.extractConfigFromPayload(target.payload);

    const event = await prisma.businessEvent.create({
      data: {
        eventName: "STOREFRONT_DESIGN_ROLLED_BACK",
        aggregateType: "SYSTEM",
        aggregateId: "storefront_design_config",
        payload: {
          config: restored,
          restoredFromEventId: versionEventId,
          previous,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          note: `Rolled back to snapshot ${versionEventId.slice(0, 8)}`,
        } as any,
      },
    });

    if (admin?.id) {
      await prisma.auditLog.create({
        data: {
          adminUserId: admin.id,
          action: "STOREFRONT_DESIGN_ROLLED_BACK",
          resourceType: "DESIGN_CONFIG",
          resourceId: event.id,
          diff: { restoredFromEventId: versionEventId, previous, published: restored } as any,
        },
      }).catch(() => null);
    }

    return restored;
  }

  static async setCollectionOverride(
    collectionId: string,
    override: Partial<CollectionOverrideEntry> | null,
    admin?: { id?: string; email?: string },
  ) {
    const current = await this.getPublishedDesignConfig();
    const nextOverrides = { ...current.collectionOverrides };
    if (!override || override.overrideEnabled === false) {
      delete nextOverrides[collectionId];
    } else {
      const parsed = CollectionOverrideEntrySchema.safeParse({ ...override, overrideEnabled: true });
      if (!parsed.success) {
        throw new ApiError(
          400,
          "INVALID_COLLECTION_OVERRIDE",
          parsed.error.issues[0]?.message || "Invalid collection design override",
        );
      }
      nextOverrides[collectionId] = parsed.data;
    }

    return this.publishDesignConfig(
      { ...current, collectionOverrides: nextOverrides },
      {
        id: admin?.id,
        email: admin?.email,
        note: `Updated collection override (${collectionId.slice(0, 8)})`,
      },
    );
  }

  static async getHomepageCollectionsConfig(): Promise<HomepageCollectionsConfig> {
    const design = await this.getPublishedDesignConfig();
    return design.homepageCollections ?? DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG;
  }

  static async saveHomepageCollectionsConfig(
    input: Partial<HomepageCollectionsConfig>,
    admin?: { id?: string; email?: string },
  ): Promise<HomepageCollectionsConfig> {
    const current = await this.getPublishedDesignConfig();
    const parsed = HomepageCollectionsConfigSchema.safeParse({
      ...DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG,
      ...current.homepageCollections,
      ...input,
      isConfigured: true,
    });
    if (!parsed.success) {
      throw new ApiError(
        400,
        "INVALID_HOMEPAGE_COLLECTIONS",
        parsed.error.issues[0]?.message || "Invalid homepage collections configuration",
      );
    }

    // Deduplicate collection IDs while preserving admin-selected order
    const dedupe = (items: { collectionId: string; isVisible: boolean }[]) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        if (!item.collectionId || seen.has(item.collectionId)) return false;
        seen.add(item.collectionId);
        return true;
      });
    };

    const nextConfig: HomepageCollectionsConfig = {
      ...parsed.data,
      isConfigured: true,
      tabs: dedupe(parsed.data.tabs),
      sections: dedupe(parsed.data.sections),
    };

    await this.publishDesignConfig(
      { ...current, homepageCollections: nextConfig },
      {
        id: admin?.id,
        email: admin?.email,
        note: "Updated homepage collection display configuration",
      },
    );

    return nextConfig;
  }

  static resolveCollectionTemplateFor(
    design: StorefrontDesignConfig,
    collectionId?: string | null,
  ) {
    const override = collectionId ? design.collectionOverrides[collectionId] : undefined;
    return resolveCollectionTemplate(design.collectionTemplate, override);
  }

  /**
   * Authoritative payment settings persisted in PostgreSQL BusinessEvent ledger.
   * Controls admin-level enable/disable toggles, COD eligibility rules, ordering, and labels.
   */
  private static paymentSettingsAggregateId() {
    const environment = applicationEnvironment();
    return environment === "production" ? "payment_settings" : `payment_settings:${environment}`;
  }

  static async getPaymentSettings(): Promise<PaymentSettingsConfig> {
    try {
      const event = await prisma.businessEvent.findFirst({
        where: {
          aggregateType: "SYSTEM",
          aggregateId: this.paymentSettingsAggregateId(),
          eventName: "PAYMENT_SETTINGS_UPDATED",
        },
        orderBy: { createdAt: "desc" },
      });
      if (!event?.payload || typeof event.payload !== "object") {
        return DEFAULT_PAYMENT_SETTINGS;
      }
      const raw = (event.payload as any).config ?? event.payload;
      const parsed = PaymentSettingsConfigSchema.safeParse(raw);
      return parsed.success ? parsed.data : DEFAULT_PAYMENT_SETTINGS;
    } catch {
      return DEFAULT_PAYMENT_SETTINGS;
    }
  }

  static async updatePaymentSettings(
    rawInput: unknown,
    admin?: { id?: string; email?: string; reason?: string; expectedVersion?: number },
  ): Promise<PaymentSettingsConfig> {
    const current = await this.getPaymentSettings();

    if (
      admin?.expectedVersion !== undefined &&
      Number.isInteger(admin.expectedVersion) &&
      admin.expectedVersion !== current.version
    ) {
      throw new ApiError(
        409,
        "CONCURRENT_SETTINGS_CONFLICT",
        "Payment settings were updated by another administrator. Reload current settings and try again.",
      );
    }

    const bodyObj =
      rawInput && typeof rawInput === "object" && !Array.isArray(rawInput)
        ? (rawInput as Record<string, unknown>)
        : {};
    const mergedInput = {
      ...current,
      ...bodyObj,
      codRules: {
        ...current.codRules,
        ...((bodyObj.codRules && typeof bodyObj.codRules === "object"
          ? bodyObj.codRules
          : {}) as Record<string, unknown>),
      },
      methods: {
        CREDIT_CARD: {
          ...current.methods.CREDIT_CARD,
          ...(((bodyObj.methods as any)?.CREDIT_CARD as Record<string, unknown>) || {}),
        },
        APPLE_PAY: {
          ...current.methods.APPLE_PAY,
          ...(((bodyObj.methods as any)?.APPLE_PAY as Record<string, unknown>) || {}),
        },
        GOOGLE_PAY: {
          ...current.methods.GOOGLE_PAY,
          ...(((bodyObj.methods as any)?.GOOGLE_PAY as Record<string, unknown>) || {}),
        },
        CASH_ON_DELIVERY: {
          ...current.methods.CASH_ON_DELIVERY,
          ...(((bodyObj.methods as any)?.CASH_ON_DELIVERY as Record<string, unknown>) || {}),
        },
      },
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
      updatedByEmail: admin?.email || current.updatedByEmail,
    };

    const parsed = PaymentSettingsConfigSchema.safeParse(mergedInput);
    if (!parsed.success) {
      throw new ApiError(
        400,
        "INVALID_PAYMENT_SETTINGS",
        parsed.error.issues[0]?.message || "Invalid payment settings configuration",
      );
    }

    if (
      parsed.data.codRules.minOrderAed !== null &&
      parsed.data.codRules.maxOrderAed !== null &&
      parsed.data.codRules.minOrderAed > parsed.data.codRules.maxOrderAed
    ) {
      throw new ApiError(
        400,
        "INVALID_COD_RANGE",
        "COD minimum order value cannot exceed maximum order value",
      );
    }

    const changedMethods: string[] = [];
    if (current.stripeEnabled !== parsed.data.stripeEnabled) changedMethods.push("STRIPE_MASTER");
    if (current.stripeEnvironmentMode !== parsed.data.stripeEnvironmentMode) changedMethods.push("STRIPE_MODE");
    if (current.cardEnabled !== parsed.data.cardEnabled) changedMethods.push("CREDIT_CARD");
    if (current.applePayEnabled !== parsed.data.applePayEnabled) changedMethods.push("APPLE_PAY");
    if (current.googlePayEnabled !== parsed.data.googlePayEnabled) changedMethods.push("GOOGLE_PAY");
    if (current.codEnabled !== parsed.data.codEnabled) changedMethods.push("CASH_ON_DELIVERY");

    const event = await prisma.businessEvent.create({
      data: {
        eventName: "PAYMENT_SETTINGS_UPDATED",
        aggregateType: "SYSTEM",
        aggregateId: this.paymentSettingsAggregateId(),
        payload: {
          config: parsed.data,
          previousConfig: current,
          changedMethods,
          version: parsed.data.version,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          reason: admin?.reason || null,
        } as any,
      },
    });

    if (admin?.id) {
      await prisma.auditLog
        .create({
          data: {
            adminUserId: admin.id,
            action: "UPDATE_PAYMENT_SETTINGS",
            resourceType: "PAYMENT_SETTINGS",
            resourceId: event.id,
            diff: {
              changedMethods,
              reason: admin.reason || null,
              version: parsed.data.version,
              previous: current,
              updated: parsed.data,
            } as any,
          },
        })
        .catch(() => null);
    }

    return parsed.data;
  }

  static async getPaymentSettingsHistory(limit = 20) {
    const events = await prisma.businessEvent.findMany({
      where: {
        aggregateType: "SYSTEM",
        aggregateId: this.paymentSettingsAggregateId(),
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(50, Math.max(1, limit)),
    });
    return events.map((ev) => {
      const payload = (ev.payload as any) || {};
      return {
        id: ev.id,
        eventName: ev.eventName,
        version: payload.version ?? payload.config?.version ?? 1,
        changedMethods: Array.isArray(payload.changedMethods) ? payload.changedMethods : [],
        adminEmail: payload.adminEmail || null,
        reason: payload.reason || null,
        createdAt: ev.createdAt,
        config: payload.config || null,
      };
    });
  }

  private static policySettingsAggregateId(): string {
    return "policy_settings";
  }

  static async getPolicySettings(): Promise<StorefrontPolicyConfig> {
    try {
      const event = await prisma.businessEvent.findFirst({
        where: {
          aggregateType: "SYSTEM",
          aggregateId: this.policySettingsAggregateId(),
          eventName: "POLICY_SETTINGS_UPDATED",
        },
        orderBy: { createdAt: "desc" },
      });
      if (!event || !event.payload || typeof event.payload !== "object") {
        return DEFAULT_STOREFRONT_POLICY;
      }
      const raw = (event.payload as any).config ?? event.payload;
      const parsed = StorefrontPolicyConfigSchema.safeParse(raw);
      return parsed.success ? parsed.data : DEFAULT_STOREFRONT_POLICY;
    } catch {
      return DEFAULT_STOREFRONT_POLICY;
    }
  }

  static async updatePolicySettings(
    input: Partial<StorefrontPolicyConfig>,
    admin?: { id?: string; email?: string; reason?: string; expectedVersion?: number },
  ): Promise<StorefrontPolicyConfig> {
    const current = await this.getPolicySettings();
    if (admin?.expectedVersion !== undefined && admin.expectedVersion !== current.version) {
      throw new ApiError(
        409,
        "CONCURRENT_SETTINGS_CONFLICT",
        "Policy settings were modified by another administrator. Reload and retry.",
      );
    }

    const parsed = StorefrontPolicyConfigSchema.safeParse({
      ...current,
      ...input,
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
      updatedByEmail: admin?.email || current.updatedByEmail,
    });
    if (!parsed.success) {
      throw new ApiError(400, "INVALID_POLICY_SETTINGS", parsed.error.issues[0]?.message || "Invalid policy settings");
    }

    const event = await prisma.businessEvent.create({
      data: {
        eventName: "POLICY_SETTINGS_UPDATED",
        aggregateType: "SYSTEM",
        aggregateId: this.policySettingsAggregateId(),
        payload: {
          config: parsed.data,
          previousConfig: current,
          version: parsed.data.version,
          adminUserId: admin?.id || null,
          adminEmail: admin?.email || null,
          reason: admin?.reason || null,
        } as any,
      },
    });

    if (admin?.id) {
      await prisma.auditLog
        .create({
          data: {
            adminUserId: admin.id,
            action: "UPDATE_POLICY_SETTINGS",
            resourceType: "POLICY_SETTINGS",
            resourceId: event.id,
            diff: {
              version: parsed.data.version,
              reason: admin.reason || null,
              updated: parsed.data,
            } as any,
          },
        })
        .catch(() => null);
    }

    return parsed.data;
  }
}

