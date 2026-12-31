import { prisma } from "../prisma";
import { BannerSlot, HomepageSectionType, type Prisma } from "@prisma/client";

import {
  BannerContentLayoutSchema,
  DiscoveryStripSectionConfigSchema,
  GlobalHeroDesignSchema,
  HeroSectionConfigSchema,
  HomepageSectionBaseConfigSchema,
  BannerAdminInputSchema,
  BannerCreateInputSchema,
  HomepageSectionReorderSchema,
  HomepageSectionUpsertSchema,
  HousesSectionConfigSchema,
  TrustSectionConfigSchema,
  type BannerContentLayout,
  type GlobalHeroDesign,
} from "@muschio/types";
import { ApiError } from "../middleware/error-handler";

function validateBannerContent(data: unknown) {
  const parsed = BannerContentLayoutSchema.partial().safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "VALIDATION_ERROR", issue?.message || "Invalid banner content layout.");
  }
}

function validateBannerInput(data: unknown, mode: "create" | "update") {
  const parsed = (mode === "create" ? BannerCreateInputSchema : BannerAdminInputSchema).safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "VALIDATION_ERROR", issue?.message || "Invalid banner input.");
  }
}

export interface BannerLayoutMeta extends BannerContentLayout {
  mobileImagePosition: "TOP" | "BOTTOM";
  desktopImagePosition: "LEFT" | "RIGHT";
  showOnMobile: boolean;
  showOnDesktop: boolean;
}

const getDefaultBannerLayout = (slot: BannerSlot): BannerLayoutMeta => ({
  mobileImagePosition: "BOTTOM",
  desktopImagePosition: slot === "CAMPAIGN_MID" ? "LEFT" : "RIGHT",
  showOnMobile: true,
  showOnDesktop: true,
  showHeadline: true,
  showEyebrow: true,
  showSubtitle: true,
  showOverlayBadge: true,
  contentLayout: "SPLIT",
  contentAlignment: "START",
  splitRatio: "40_60",
  bannerSize: slot === "CAMPAIGN_MID" ? "MEDIUM" : "LARGE",
  bannerWidth: "CONTAINED",
  imageFit: "COVER",
  desktopAspect: "AUTO",
  mobileAspect: "AUTO",
  desktopHeightPx: null,
  mobileHeightPx: null,
  bannerPadding: "BALANCED",
  showBorder: false,
  borderRadius: "NONE",
  surfaceTone: "DEFAULT",
  headlineSize: "LG",
  overlayHorizontal: "START",
  overlayVertical: "BOTTOM",
  overlayTone: "LIGHT",
  overlayBackdrop: false,
  overlayGradient: true,
  bannerLinkUrl: "",
  primaryButtonStyle: "SOLID",
  secondaryButtonStyle: "OUTLINE",
  buttonPlacement: "COPY",
});

const LAYOUT_KEYS: ReadonlyArray<keyof BannerLayoutMeta> = [
  "contentLayout",
  "contentAlignment",
  "splitRatio",
  "bannerSize",
  "bannerWidth",
  "imageFit",
  "desktopAspect",
  "mobileAspect",
  "desktopHeightPx",
  "mobileHeightPx",
  "bannerPadding",
  "showBorder",
  "borderRadius",
  "surfaceTone",
  "headlineSize",
  "showHeadline",
  "showEyebrow",
  "showSubtitle",
  "showOverlayBadge",
  "overlayHorizontal",
  "overlayVertical",
  "overlayTone",
  "overlayBackdrop",
  "overlayGradient",
  "bannerLinkUrl",
  "primaryButtonStyle",
  "secondaryButtonStyle",
  "buttonPlacement",
  "primaryButtonPlacement",
  "secondaryButtonPlacement",
  "mobileImagePosition",
  "desktopImagePosition",
  "showOnMobile",
  "showOnDesktop",
];

function pickLayoutFields(data: Record<string, any>): Partial<BannerLayoutMeta> {
  const out: Partial<BannerLayoutMeta> = {};
  for (const key of LAYOUT_KEYS) {
    if (data[key] !== undefined) {
      (out as Record<string, any>)[key] = data[key];
    }
  }
  return out;
}

function pickBannerColumns(data: Record<string, any>) {
  const cols: Record<string, any> = {};
  const stringOrOptionalKeys = [
    "slot",
    "eyebrowEn",
    "eyebrowAr",
    "titleEn",
    "titleAr",
    "subtitleEn",
    "subtitleAr",
    "ctaTextEn",
    "ctaTextAr",
    "ctaUrl",
    "secondaryCtaTextEn",
    "secondaryCtaTextAr",
    "secondaryCtaUrl",
    "imageUrl",
    "mobileImageUrl",
    "overlayLabelEn",
    "overlayLabelAr",
  ] as const;

  for (const key of stringOrOptionalKeys) {
    if (data[key] !== undefined) {
      cols[key] = data[key];
    }
  }
  if (data.sortOrder !== undefined) {
    const n = Number(data.sortOrder);
    if (Number.isFinite(n)) cols.sortOrder = Math.trunc(n);
  }
  if (data.isActive !== undefined) {
    cols.isActive = Boolean(data.isActive);
  }
  if (data.startsAt !== undefined) {
    cols.startsAt = data.startsAt ? new Date(data.startsAt) : null;
  }
  if (data.endsAt !== undefined) {
    cols.endsAt = data.endsAt ? new Date(data.endsAt) : null;
  }
  return cols;
}

function completeHeroDesign(data: GlobalHeroDesign): GlobalHeroDesign {
  return GlobalHeroDesignSchema.parse({
    ...getDefaultBannerLayout("HERO_SLIDER"),
    ...data,
    primaryButtonPlacement: data.primaryButtonPlacement ?? data.buttonPlacement,
    secondaryButtonPlacement: data.secondaryButtonPlacement ?? data.buttonPlacement,
  });
}

export class BannerService {
  static readonly DEFAULT_SECTIONS: Array<{
    sectionType: HomepageSectionType;
    titleEn: string;
    titleAr: string;
    sortOrder: number;
    isVisible: boolean;
  }> = [
    { sectionType: "HERO_BANNER", titleEn: "Campaign Hero", titleAr: "الواجهة الرئيسية", sortOrder: 0, isVisible: true },
    { sectionType: "DISCOVERY_STRIP", titleEn: "Quick Category Jump", titleAr: "الاستكشاف السريع", sortOrder: 1, isVisible: true },
    { sectionType: "FEATURED_PRODUCTS", titleEn: "Curated Masterpieces", titleAr: "المختارات المميزة", sortOrder: 2, isVisible: true },
    { sectionType: "HOUSES_GRID", titleEn: "Explore the Houses", titleAr: "استكشف دور العطور", sortOrder: 3, isVisible: true },
    { sectionType: "NOTES_GRID", titleEn: "Explore by Key Notes", titleAr: "المكتبة العطرية", sortOrder: 4, isVisible: true },
    { sectionType: "CUSTOM_BANNER", titleEn: "Promotional Offer & Deal Banner", titleAr: "عروض وحملات خاصة", sortOrder: 5, isVisible: true },
    { sectionType: "DISCOVERY_SETS", titleEn: "Bespoke Discovery Sets", titleAr: "مجموعات العينات", sortOrder: 6, isVisible: true },
    { sectionType: "JOURNAL_FEATURE", titleEn: "The Muschio Journal", titleAr: "مجلة موسكيو", sortOrder: 7, isVisible: true },
    { sectionType: "TRUST_INDICATORS", titleEn: "Service Guarantees & Trust Bar", titleAr: "ضمانات الخدمة والفخامة", sortOrder: 8, isVisible: true },
  ];

  static async ensureDefaultSections() {
    // Disabled intentionally: homepage sections are owned explicitly by Admin in PostgreSQL.
    // Reading an empty or deliberately hidden table must never recreate default sections.
    return;
  }

  static async ensureDefaultBanners() {
    // Disabled intentionally: promotional banners and offers must never be auto-published.
    return;
  }

  // ─── PUBLIC STOREFRONT QUERIES ───────────────────────────

  private static async attachLayouts<T extends { id: string; slot: BannerSlot }>(
    banners: T[],
  ): Promise<Array<T & BannerLayoutMeta>> {
    if (banners.length === 0) return [];
    const events = await prisma.businessEvent.findMany({
      where: {
        OR: [
          { aggregateType: "BANNER_LAYOUT", aggregateId: { in: banners.map((b) => b.id) } },
          { aggregateType: "GLOBAL_HERO_DESIGN", aggregateId: "hero_design" },
        ],
      },
      orderBy: { createdAt: "desc" },
    });
    const layoutMap = new Map<string, Partial<BannerLayoutMeta>>();
    const globalEvent = events.find((ev) => ev.aggregateType === "GLOBAL_HERO_DESIGN");
    const globalDesign = GlobalHeroDesignSchema.safeParse(globalEvent?.payload);
    for (const ev of events) {
      if (ev.aggregateType === "GLOBAL_HERO_DESIGN") continue;
      if (!layoutMap.has(ev.aggregateId) && ev.payload && typeof ev.payload === "object") {
        layoutMap.set(ev.aggregateId, ev.payload as Partial<BannerLayoutMeta>);
      }
    }
    return banners.map((b) => ({
      ...b,
      ...getDefaultBannerLayout(b.slot),
      ...(layoutMap.get(b.id) || {}),
      ...(b.slot === "HERO_SLIDER" && globalDesign.success ? completeHeroDesign(globalDesign.data) : {}),
    }));
  }

  static async getGlobalHeroDesign(): Promise<GlobalHeroDesign> {
    const event = await prisma.businessEvent.findFirst({
      where: { aggregateType: "GLOBAL_HERO_DESIGN", aggregateId: "hero_design" },
      orderBy: { createdAt: "desc" },
    });
    const saved = GlobalHeroDesignSchema.safeParse(event?.payload);
    if (saved.success) return completeHeroDesign(saved.data);
    // Seed the editor from the first hero without changing existing campaigns on read.
    const heroes = await this.getAllBanners();
    return completeHeroDesign(GlobalHeroDesignSchema.parse(heroes.find((b) => b.slot === "HERO_SLIDER") || getDefaultBannerLayout("HERO_SLIDER")));
  }

  static async updateGlobalHeroDesign(data: unknown): Promise<GlobalHeroDesign> {
    const parsed = GlobalHeroDesignSchema.safeParse(data);
    if (!parsed.success) throw new ApiError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid hero design.");
    const design = completeHeroDesign(parsed.data);
    await prisma.businessEvent.create({
      data: {
        eventName: "GLOBAL_HERO_DESIGN_UPDATED",
        aggregateType: "GLOBAL_HERO_DESIGN",
        aggregateId: "hero_design",
        payload: design,
      },
    });
    return design;
  }

  private static async saveLayout(tx: Prisma.TransactionClient, bannerId: string, slot: BannerSlot, data: Partial<BannerLayoutMeta>) {
    const existing = await tx.businessEvent.findFirst({
      where: { aggregateType: "BANNER_LAYOUT", aggregateId: bannerId },
      orderBy: { createdAt: "desc" },
    });
    const prev = (existing?.payload && typeof existing.payload === "object")
      ? (existing.payload as Partial<BannerLayoutMeta>)
      : {};
    const merged: BannerLayoutMeta = {
      ...getDefaultBannerLayout(slot),
      ...prev,
      ...pickLayoutFields(data),
      ...(data.mobileImagePosition === "TOP" || data.mobileImagePosition === "BOTTOM"
        ? { mobileImagePosition: data.mobileImagePosition }
        : {}),
      ...(data.desktopImagePosition === "LEFT" || data.desktopImagePosition === "RIGHT"
        ? { desktopImagePosition: data.desktopImagePosition }
        : {}),
      ...(data.showOnMobile !== undefined ? { showOnMobile: Boolean(data.showOnMobile) } : {}),
      ...(data.showOnDesktop !== undefined ? { showOnDesktop: Boolean(data.showOnDesktop) } : {}),
    };
    await tx.businessEvent.create({
      data: {
        eventName: "BANNER_LAYOUT_UPDATED",
        aggregateType: "BANNER_LAYOUT",
        aggregateId: bannerId,
        payload: merged as any,
      },
    });
    return merged;
  }

  /**
   * Get active banners for a given slot, filtered by scheduling window
   */
  static async getActiveBanners(slot?: BannerSlot) {
    const now = new Date();
    const rows = await prisma.banner.findMany({
      where: {
        isActive: true,
        ...(slot ? { slot } : {}),
        OR: [
          { startsAt: null, endsAt: null },
          { startsAt: { lte: now }, endsAt: null },
          { startsAt: null, endsAt: { gte: now } },
          { startsAt: { lte: now }, endsAt: { gte: now } },
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return this.attachLayouts(rows);
  }

  /**
   * Get visible homepage sections with sort order
   */
  static async getVisibleSections() {
    return prisma.homepageSection.findMany({
      where: { isVisible: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  // ─── ADMIN MANAGEMENT ───────────────────────────────────

  /**
   * List all banners (including inactive) for admin
   */
  static async getAllBanners() {
    const rows = await prisma.banner.findMany({
      orderBy: [{ slot: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return this.attachLayouts(rows);
  }

  /**
   * Create a new banner
   */
  static async createBanner(data: Partial<BannerContentLayout> & {
    slot: BannerSlot;
    eyebrowEn?: string;
    eyebrowAr?: string;
    titleEn: string;
    titleAr: string;
    subtitleEn?: string;
    subtitleAr?: string;
    ctaTextEn?: string;
    ctaTextAr?: string;
    ctaUrl?: string;
    secondaryCtaTextEn?: string;
    secondaryCtaTextAr?: string;
    secondaryCtaUrl?: string;
    imageUrl: string;
    mobileImageUrl?: string;
    overlayLabelEn?: string;
    overlayLabelAr?: string;
    sortOrder?: number;
    isActive?: boolean;
    startsAt?: string | Date;
    endsAt?: string | Date;
    mobileImagePosition?: "TOP" | "BOTTOM";
    desktopImagePosition?: "LEFT" | "RIGHT";
    showOnMobile?: boolean;
    showOnDesktop?: boolean;
  }) {
    validateBannerInput(data, "create");
    const layoutFields = pickLayoutFields(data as Record<string, any>);
    validateBannerContent(layoutFields);
    return prisma.$transaction(async (tx) => {
      const created = await tx.banner.create({
        data: {
          slot: data.slot,
          eyebrowEn: data.eyebrowEn,
          eyebrowAr: data.eyebrowAr,
          titleEn: data.titleEn,
          titleAr: data.titleAr,
          subtitleEn: data.subtitleEn,
          subtitleAr: data.subtitleAr,
          ctaTextEn: data.ctaTextEn,
          ctaTextAr: data.ctaTextAr,
          ctaUrl: data.ctaUrl,
          secondaryCtaTextEn: data.secondaryCtaTextEn,
          secondaryCtaTextAr: data.secondaryCtaTextAr,
          secondaryCtaUrl: data.secondaryCtaUrl,
          imageUrl: data.imageUrl,
          mobileImageUrl: data.mobileImageUrl,
          overlayLabelEn: data.overlayLabelEn,
          overlayLabelAr: data.overlayLabelAr,
          sortOrder: data.sortOrder ?? 0,
          isActive: data.isActive ?? true,
          startsAt: data.startsAt ? new Date(data.startsAt) : null,
          endsAt: data.endsAt ? new Date(data.endsAt) : null,
        },
      });
      const layout = await this.saveLayout(tx, created.id, created.slot, layoutFields);
      return { ...created, ...layout };
    });
  }

  /**
   * Update an existing banner
   */
  static async updateBanner(
    id: string,
    data: Partial<BannerContentLayout & {
      slot: BannerSlot;
      eyebrowEn: string;
      eyebrowAr: string;
      titleEn: string;
      titleAr: string;
      subtitleEn: string;
      subtitleAr: string;
      ctaTextEn: string;
      ctaTextAr: string;
      ctaUrl: string;
      secondaryCtaTextEn: string;
      secondaryCtaTextAr: string;
      secondaryCtaUrl: string;
      imageUrl: string;
      mobileImageUrl: string;
      overlayLabelEn: string;
      overlayLabelAr: string;
      sortOrder: number;
      isActive: boolean;
      startsAt: string | Date | null;
      endsAt: string | Date | null;
      mobileImagePosition: "TOP" | "BOTTOM";
      desktopImagePosition: "LEFT" | "RIGHT";
      showOnMobile: boolean;
      showOnDesktop: boolean;
    }>,
  ) {
    validateBannerInput(data, "update");
    const layoutFields = pickLayoutFields(data as Record<string, any>);
    validateBannerContent(layoutFields);
    const updateData = pickBannerColumns(data as Record<string, any>);
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Banner" WHERE id = ${id} FOR UPDATE`;
      const updated = await tx.banner.update({
        where: { id },
        data: updateData,
      });
      const layout = await this.saveLayout(tx, updated.id, updated.slot, layoutFields);
      return { ...updated, ...layout };
    });
  }

  /**
   * Delete a banner
   */
  static async deleteBanner(id: string) {
    await prisma.businessEvent.create({
      data: {
        eventName: "DEFAULT_BANNERS_INITIALIZED",
        aggregateType: "BANNER_SEED",
        aggregateId: "DEFAULT_BANNERS",
        payload: { deletedBannerId: id },
      },
    }).catch(() => {});
    await prisma.businessEvent.deleteMany({
      where: { aggregateType: "BANNER_LAYOUT", aggregateId: id },
    });
    return prisma.banner.delete({ where: { id } });
  }

  /**
   * Toggle banner active status
   */
  static async toggleBanner(id: string) {
    const banner = await prisma.banner.findUnique({ where: { id } });
    if (!banner) throw new Error("Banner not found");
    const updated = await prisma.banner.update({
      where: { id },
      data: { isActive: !banner.isActive },
    });
    const [withLayout] = await this.attachLayouts([updated]);
    return withLayout || updated;
  }

  // ─── HOMEPAGE SECTIONS MANAGEMENT ───────────────────────

  /**
   * Get all homepage sections (admin view, including hidden)
   */
  static async getAllSections() {
    return prisma.homepageSection.findMany({
      orderBy: { sortOrder: "asc" },
    });
  }

  /**
   * Upsert a homepage section configuration
   */
  static async upsertSection(data: {
    sectionType: HomepageSectionType;
    titleEn?: string;
    titleAr?: string;
    subtitleEn?: string;
    subtitleAr?: string;
    sortOrder?: number;
    isVisible?: boolean;
    config?: any;
  }) {
    const parsedInput = HomepageSectionUpsertSchema.safeParse(data);
    if (!parsedInput.success) {
      const issue = parsedInput.error.issues[0];
      throw new ApiError(400, "VALIDATION_ERROR", issue?.message || "Invalid homepage section input.");
    }
    data = parsedInput.data as typeof data;
    if (data.config !== undefined) {
      const schema =
        data.sectionType === "HERO_BANNER"
          ? HeroSectionConfigSchema
          : data.sectionType === "HOUSES_GRID"
            ? HousesSectionConfigSchema
            : data.sectionType === "TRUST_INDICATORS"
              ? TrustSectionConfigSchema
              : data.sectionType === "DISCOVERY_STRIP"
                ? DiscoveryStripSectionConfigSchema
                : HomepageSectionBaseConfigSchema;
      const parsed = schema.safeParse(data.config);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          issue?.message || "Invalid homepage section settings.",
        );
      }
      data.config = parsed.data;
    }
    return prisma.homepageSection.upsert({
      where: { sectionType: data.sectionType },
      create: {
        sectionType: data.sectionType,
        titleEn: data.titleEn,
        titleAr: data.titleAr,
        subtitleEn: data.subtitleEn,
        subtitleAr: data.subtitleAr,
        sortOrder: data.sortOrder ?? 0,
        isVisible: data.isVisible ?? true,
        config: data.config ?? {},
      },
      update: {
        ...(data.titleEn !== undefined ? { titleEn: data.titleEn } : {}),
        ...(data.titleAr !== undefined ? { titleAr: data.titleAr } : {}),
        ...(data.subtitleEn !== undefined
          ? { subtitleEn: data.subtitleEn }
          : {}),
        ...(data.subtitleAr !== undefined
          ? { subtitleAr: data.subtitleAr }
          : {}),
        ...(data.sortOrder !== undefined
          ? { sortOrder: data.sortOrder }
          : {}),
        ...(data.isVisible !== undefined
          ? { isVisible: data.isVisible }
          : {}),
        ...(data.config !== undefined ? { config: data.config } : {}),
      },
    });
  }

  /**
   * Bulk reorder homepage sections
   */
  static async reorderSections(
    ordering: { sectionType: HomepageSectionType; sortOrder: number }[],
  ) {
    const parsed = HomepageSectionReorderSchema.safeParse({ ordering });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new ApiError(400, "VALIDATION_ERROR", issue?.message || "Invalid homepage section ordering.");
    }
    await prisma.$transaction(
      ordering.map(({ sectionType, sortOrder }) =>
        prisma.homepageSection.updateMany({
          where: { sectionType },
          data: { sortOrder },
        }),
      ),
    );
    return prisma.homepageSection.findMany({
      orderBy: { sortOrder: "asc" },
    });
  }

  /**
   * Toggle section visibility
   */
  static async toggleSection(sectionType: HomepageSectionType) {
    const section = await prisma.homepageSection.findUnique({
      where: { sectionType },
    });
    if (!section) throw new ApiError(404, "SECTION_NOT_FOUND", "Homepage section not found");
    return prisma.homepageSection.update({
      where: { sectionType },
      data: { isVisible: !section.isVisible },
    });
  }

  /**
   * Remove a homepage section record completely
   */
  static async deleteSection(sectionType: HomepageSectionType) {
    const existing = await prisma.homepageSection.findUnique({
      where: { sectionType },
    });
    if (!existing) throw new ApiError(404, "SECTION_NOT_FOUND", "Homepage section not found");
    return prisma.homepageSection.delete({
      where: { sectionType },
    });
  }
}
