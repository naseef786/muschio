import { z } from "zod/v3";

export const SearchTermSchema = z.string().trim().min(2).max(100);

export const SeoMetadataInputSchema = z.object({
  metaTitleEn: z.string().trim().nullable().optional(),
  metaTitleAr: z.string().trim().nullable().optional(),
  metaDescriptionEn: z.string().trim().nullable().optional(),
  metaDescriptionAr: z.string().trim().nullable().optional(),
});

const BannerButtonPlacementSchema = z.enum(["COPY", "ABOVE_IMAGE", "BELOW_IMAGE", "HIDDEN"]);

export const BannerContentLayoutSchema = z.object({
  showHeadline: z.boolean(),
  showEyebrow: z.boolean().optional(),
  showSubtitle: z.boolean().optional(),
  showOverlayBadge: z.boolean().optional(),
  contentLayout: z.enum(["SPLIT", "STACKED", "TEXT_ABOVE", "TEXT_BELOW"]).optional(),
  contentAlignment: z.enum(["START", "CENTER", "END"]).optional(),
  splitRatio: z.enum(["50_50", "40_60", "33_67"]).optional(),
  bannerSize: z.enum(["COMPACT", "MEDIUM", "LARGE", "FULL"]).optional(),
  bannerWidth: z.enum(["CONTAINED", "FULL_WIDTH", "STANDARD_1200", "NARROW_960"]).optional(),
  imageFit: z.enum(["COVER", "CONTAIN"]).optional(),
  desktopAspect: z.enum(["AUTO", "CINEMATIC_21_9", "WIDE_16_9", "EDITORIAL_16_10", "LANDSCAPE_4_3"]).optional(),
  mobileAspect: z.enum(["AUTO", "WIDE_16_9", "LANDSCAPE_4_3", "SQUARE_1_1", "PORTRAIT_4_5", "STORY_9_16"]).optional(),
  desktopHeightPx: z.number().int().min(120).max(1000).nullable().optional(),
  mobileHeightPx: z.number().int().min(120).max(900).nullable().optional(),
  bannerPadding: z.enum(["NONE", "COMPACT", "BALANCED", "SPACIOUS"]).optional(),
  showBorder: z.boolean().optional(),
  borderRadius: z.enum(["NONE", "SM", "MD", "LG", "XL"]).optional(),
  surfaceTone: z.enum(["DEFAULT", "TRANSPARENT", "MUTED", "DARK", "LIGHT"]).optional(),
  headlineSize: z.enum(["SM", "MD", "LG", "XL"]).optional(),
  overlayHorizontal: z.enum(["START", "CENTER", "END"]).optional(),
  overlayVertical: z.enum(["TOP", "CENTER", "BOTTOM"]).optional(),
  overlayTone: z.enum(["LIGHT", "DARK", "TRANSPARENT"]).optional(),
  overlayBackdrop: z.boolean().optional(),
  overlayGradient: z.boolean().optional(),
  bannerLinkUrl: z.string().trim().max(500).optional(),
  primaryButtonStyle: z.enum(["SOLID", "OUTLINE", "GLASS"]).optional(),
  secondaryButtonStyle: z.enum(["SOLID", "OUTLINE", "GLASS"]).optional(),
  buttonPlacement: BannerButtonPlacementSchema,
  primaryButtonPlacement: BannerButtonPlacementSchema.optional(),
  secondaryButtonPlacement: BannerButtonPlacementSchema.optional(),
});

export type BannerContentLayout = z.infer<typeof BannerContentLayoutSchema>;

export const BannerSlotSchema = z.enum([
  "HERO_SLIDER",
  "CAMPAIGN_MID",
  "PROMO_STRIP",
  "ANNOUNCEMENT_BAR",
]);
export type BannerSlot = z.infer<typeof BannerSlotSchema>;

export const HomepageSectionTypeSchema = z.enum([
  "HERO_BANNER",
  "DISCOVERY_STRIP",
  "FEATURED_PRODUCTS",
  "HOUSES_GRID",
  "NOTES_GRID",
  "DISCOVERY_SETS",
  "JOURNAL_FEATURE",
  "TRUST_INDICATORS",
  "CUSTOM_BANNER",
]);
export type HomepageSectionType = z.infer<typeof HomepageSectionTypeSchema>;

const BannerAdminFieldsSchema = BannerContentLayoutSchema.partial().extend({
  slot: BannerSlotSchema.optional(),
  eyebrowEn: z.string().trim().max(120).optional(),
  eyebrowAr: z.string().trim().max(120).optional(),
  titleEn: z.string().trim().max(240).optional(),
  titleAr: z.string().trim().max(240).optional(),
  subtitleEn: z.string().trim().max(1000).optional(),
  subtitleAr: z.string().trim().max(1000).optional(),
  ctaTextEn: z.string().trim().max(120).optional(),
  ctaTextAr: z.string().trim().max(120).optional(),
  ctaUrl: z.string().trim().max(500).optional(),
  secondaryCtaTextEn: z.string().trim().max(120).optional(),
  secondaryCtaTextAr: z.string().trim().max(120).optional(),
  secondaryCtaUrl: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  mobileImageUrl: z.string().trim().max(1000).optional(),
  overlayLabelEn: z.string().trim().max(120).optional(),
  overlayLabelAr: z.string().trim().max(120).optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().trim().max(50).nullable().optional(),
  endsAt: z.string().trim().max(50).nullable().optional(),
  mobileImagePosition: z.enum(["TOP", "BOTTOM"]).optional(),
  desktopImagePosition: z.enum(["LEFT", "RIGHT"]).optional(),
  showOnMobile: z.boolean().optional(),
  showOnDesktop: z.boolean().optional(),
});

export const BannerAdminInputSchema = BannerAdminFieldsSchema;
export const BannerCreateInputSchema = BannerAdminFieldsSchema.extend({
  slot: BannerSlotSchema,
  titleEn: z.string().trim().min(1).max(240),
  titleAr: z.string().trim().min(1).max(240),
  imageUrl: z.string().trim().max(1000),
});

export const HomepageSectionUpsertSchema = z.object({
  sectionType: HomepageSectionTypeSchema,
  titleEn: z.string().trim().max(240).optional(),
  titleAr: z.string().trim().max(240).optional(),
  subtitleEn: z.string().trim().max(1000).optional(),
  subtitleAr: z.string().trim().max(1000).optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  isVisible: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const HomepageSectionReorderSchema = z.object({
  ordering: z.array(z.object({
    sectionType: HomepageSectionTypeSchema,
    sortOrder: z.number().int().min(0).max(1000),
  })).min(1).max(20),
});

// Campaign copy, links, scheduling and device visibility remain slide-specific.
export const GlobalHeroDesignSchema = BannerContentLayoutSchema.omit({ bannerLinkUrl: true }).extend({
  mobileImagePosition: z.enum(["TOP", "BOTTOM"]),
  desktopImagePosition: z.enum(["LEFT", "RIGHT"]),
});
export type GlobalHeroDesign = z.infer<typeof GlobalHeroDesignSchema>;

export const SectionSurfaceToneSchema = z.enum(["DEFAULT", "MUTED", "DARK", "LIGHT"]);
export const SectionBorderRadiusSchema = z.enum(["NONE", "SM", "MD", "LG", "XL"]);
export const SectionSplitRatioSchema = z.enum(["50_50", "40_60", "60_40"]);
export const SectionImagePositionSchema = z.enum(["LEFT", "RIGHT"]);
export const SectionCtaStyleSchema = z.enum(["SOLID", "OUTLINE", "LINK"]);
export const SectionCtaIconSchema = z.enum(["ARROW_RIGHT", "ARROW_UP_RIGHT", "NONE"]);

export const SectionTrustItemSchema = z.object({
  titleEn: z.string().trim().max(120),
  titleAr: z.string().trim().max(120),
  descriptionEn: z.string().trim().max(300).optional(),
  descriptionAr: z.string().trim().max(300).optional(),
});

export const SectionStripItemSchema = z.object({
  labelEn: z.string().trim().max(80),
  labelAr: z.string().trim().max(80),
  url: z.string().trim().max(500),
});

export const HomepageSectionBaseConfigSchema = z.object({
  eyebrowEn: z.string().trim().max(120).optional(),
  eyebrowAr: z.string().trim().max(120).optional(),
  ctaTextEn: z.string().trim().max(120).optional(),
  ctaTextAr: z.string().trim().max(120).optional(),
  ctaUrl: z.string().trim().max(500).optional(),
  ctaStyle: SectionCtaStyleSchema.optional(),
  ctaIcon: SectionCtaIconSchema.optional(),
  secondaryCtaTextEn: z.string().trim().max(120).optional(),
  secondaryCtaTextAr: z.string().trim().max(120).optional(),
  secondaryCtaUrl: z.string().trim().max(500).optional(),
  essayCtaTextEn: z.string().trim().max(120).optional(),
  essayCtaTextAr: z.string().trim().max(120).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  surfaceTone: SectionSurfaceToneSchema.optional(),
  borderRadius: SectionBorderRadiusSchema.optional(),
  showBorder: z.boolean().optional(),
  splitRatio: SectionSplitRatioSchema.optional(),
  imagePosition: SectionImagePositionSchema.optional(),
  showPrice: z.boolean().optional(),
  showSampleCount: z.boolean().optional(),
  showVoucherNote: z.boolean().optional(),
  showProfileHints: z.boolean().optional(),
  maxItems: z.number().int().min(1).max(12).optional(),
  items: z.array(z.union([SectionTrustItemSchema, SectionStripItemSchema])).max(12).optional(),
});

export type HomepageSectionBaseConfig = z.infer<typeof HomepageSectionBaseConfigSchema>;
export type SectionTrustItem = z.infer<typeof SectionTrustItemSchema>;
export type SectionStripItem = z.infer<typeof SectionStripItemSchema>;

export const HeroSectionConfigSchema = HomepageSectionBaseConfigSchema.extend({
  autoplay: z.boolean().optional(),
  intervalMs: z.number().int().min(2000).max(20000).optional(),
  carouselMode: z.enum(["PEEK_CARDS", "FULL_SLIDE"]).optional(),
});

export const HousesSectionConfigSchema = HeroSectionConfigSchema.extend({
  showViewAll: z.boolean().optional(),
  brandSlugs: z.array(z.string().min(1)).max(200).optional(),
  cardSize: z.enum(["COMPACT", "BALANCED", "SPACIOUS"]).optional(),
  cardStyle: z.enum(["GLASS", "OUTLINE", "MINIMAL"]).optional(),
});

export const TrustSectionConfigSchema = HomepageSectionBaseConfigSchema.extend({
  items: z.array(SectionTrustItemSchema).max(4).optional(),
});

export const DiscoveryStripSectionConfigSchema = HomepageSectionBaseConfigSchema.extend({
  items: z.array(SectionStripItemSchema).max(12).optional(),
});

export type HeroSectionConfig = z.infer<typeof HeroSectionConfigSchema>;
export type HousesSectionConfig = z.infer<typeof HousesSectionConfigSchema>;

export function resolveBannerButtonPlacement(
  layout: Partial<BannerContentLayout>,
  button: "primary" | "secondary",
) {
  const override = button === "primary" ? layout.primaryButtonPlacement : layout.secondaryButtonPlacement;
  const placement = override ?? layout.buttonPlacement ?? "COPY";
  return layout.contentLayout === "STACKED" && placement !== "HIDDEN" ? "COPY" : placement;
}

export const StorefrontProductSchema = z.object({
  id: z.string(),
  slug: z.string().min(1),
  nameEn: z.string(),
  nameAr: z.string(),
  descriptionEn: z.string(),
  descriptionAr: z.string(),
  concentration: z.string(),
  brand: z.object({
    name: z.string(),
    slug: z.string(),
    type: z.string(),
    countryOfOrigin: z.string().nullable().optional(),
  }),
  scentFamily: z
    .object({ slug: z.string(), nameEn: z.string(), nameAr: z.string() })
    .nullable(),
  perfumer: z.string().nullable().optional(),
  perfumerBio: z.string().nullable().optional(),
  countryOfOrigin: z.string().nullable().optional(),
  origin: z.string().nullable().optional(),
  sillage: z.string().nullable().optional(),
  longevity: z.string().nullable().optional(),
  ratingAverage: z.number().nullable().optional(),
  ratingCount: z.number().nullable().optional(),
  images: z.array(z.string()),
  gender: z.string(),
  variants: z.array(
    z.object({
      id: z.string(),
      sku: z.string(),
      volume: z.union([z.string(), z.number()]).optional().transform((v) => (v !== undefined && v !== null ? (typeof v === "number" ? `${v}ml` : v) : undefined)),
      volumeMl: z.coerce.number().nullable().optional(),
      sizeLabelEn: z.string().optional(),
      sizeLabelAr: z.string().optional(),
      basePrice: z.coerce.number().nonnegative().optional().nullable(),
      regularPrice: z.coerce.number().nonnegative().optional(),
      originalPrice: z.coerce.number().nonnegative().optional(),
      price: z.coerce.number().nonnegative(),
      discountPrice: z.coerce.number().nullable().optional(),
      salePrice: z.coerce.number().nullable().optional(),
      compareAtPrice: z.coerce.number().nullable().optional(),
      isSampleVial: z.boolean().default(false),
      stock: z.coerce.number().int().nonnegative().optional(),
      stockQuantity: z.coerce.number().int().nonnegative().optional(),
      availableQuantity: z.coerce.number().int().nonnegative().default(10),
      warehouse: z.string().optional(),
      isDefault: z.boolean().default(false),
    }),
  ),
  notes: z.array(
    z.object({
      nameEn: z.string(),
      nameAr: z.string(),
      position: z.enum(["TOP", "HEART", "BASE"]),
      slug: z.string(),
    }),
  ),
  tags: z
    .array(
      z.object({
        id: z.string(),
        nameEn: z.string(),
        nameAr: z.string(),
        slug: z.string(),
        colorHex: z.string().nullable().optional(),
        isFeatured: z.boolean().default(false),
      }),
    )
    .default([]),
});
export type StorefrontProduct = z.infer<typeof StorefrontProductSchema>;
export const StorefrontOrderSchema = z.object({
  id: z.string().uuid(),
  orderNumber: z.string(),
  trackingToken: z.string().optional(),
  orderAccessToken: z.string().optional(),
  status: z.string(),
  currency: z.literal("AED"),
  subtotal: z.number().nonnegative().optional(),
  discountAmount: z.number().nonnegative().optional(),
  discountCode: z.string().nullable().optional(),
  discountLabelEn: z.string().nullable().optional(),
  discountLabelAr: z.string().nullable().optional(),
  discountType: z.string().nullable().optional(),
  taxAmount: z.number().nonnegative().optional(),
  taxRatePercent: z.number().nonnegative().optional(),
  taxInclusive: z.boolean().optional(),
  shippingAmount: z.number().nonnegative().optional(),
  codFeeAmount: z.number().nonnegative().optional(),
  totalAmount: z.number().nonnegative(),
  appliedPromotions: z
    .array(
      z.object({
        code: z.string().nullable().optional(),
        nameEn: z.string().nullable().optional(),
        nameAr: z.string().nullable().optional(),
        type: z.string().nullable().optional(),
        discountAmount: z.number().nonnegative(),
      }),
    )
    .optional(),
  notificationStatus: z
    .object({
      state: z.enum([
        "QUEUED",
        "SENDING",
        "PROVIDER_ACCEPTED",
        "DELIVERED",
        "BOUNCED",
        "FAILED",
        "SKIPPED",
        "NOT_QUEUED",
      ]),
      eventType: z.string().nullable().optional(),
      recipientEmail: z.string().nullable().optional(),
      updatedAt: z.string().nullable().optional(),
      detail: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  accessMode: z
    .enum([
      "CHECKOUT_SESSION",
      "STRIPE_SESSION",
      "CUSTOMER_ACCOUNT",
      "RECOVERY_SESSION",
      "EMAIL_LINK",
      "ADMIN",
    ])
    .optional(),
  receiptUrl: z.string().nullable().optional(),
  paymentStatus: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  paymentDetails: z
    .object({
      provider: z.string().optional(),
      status: z.string().optional(),
      gatewayReference: z.string().nullable().optional(),
      brand: z.string().nullable().optional(),
      last4: z.string().nullable().optional(),
      cardHolder: z.string().nullable().optional(),
      receiptUrl: z.string().nullable().optional(),
      paidAt: z.any().optional(),
    })
    .nullable()
    .optional(),
  payments: z.array(z.any()).optional(),
  customerName: z.string().nullable().optional(),
  customerEmail: z.string().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  carrier: z.string().nullable().optional(),
  trackingNumber: z.string().nullable().optional(),
  shipmentStatus: z.string().nullable().optional(),
  estimatedDelivery: z.string().nullable().optional(),
  refundSummary: z.any().nullable().optional(),
  shippingAddress: z.any().nullable().optional(),
  billingAddress: z.any().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  events: z.array(z.any()).optional(),
  returnRequests: z.array(z.any()).optional(),
  items: z.array(
    z.object({
      id: z.string(),
      productNameEn: z.string(),
      productNameAr: z.string(),
      quantity: z.number().int().positive(),
      sizeLabel: z.string().nullable().optional(),
      totalPrice: z.number().nonnegative(),
      image: z.string().nullable().optional(),
      slug: z.string().nullable().optional(),
      brandName: z.string().nullable().optional(),
      unitPrice: z.number().nullable().optional(),
      originalUnitPrice: z.number().nullable().optional(),
      originalTotalPrice: z.number().nullable().optional(),
    }),
  ),
});
export type StorefrontOrder = z.infer<typeof StorefrontOrderSchema>;

export const NEWSLETTER_PREFERENCE_KEYS = [
  "new_arrivals",
  "oud_rare",
  "sample_sets",
  "private_offers",
] as const;

export const NewsletterPreferenceSchema = z.enum(NEWSLETTER_PREFERENCE_KEYS);
export type NewsletterPreference = z.infer<typeof NewsletterPreferenceSchema>;

export const NewsletterSubscribeSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(254),
  locale: z.enum(["en", "ar"]).default("en"),
  preferences: z.array(NewsletterPreferenceSchema).max(4).optional().default([]),
  source: z.string().trim().max(80).optional().default("storefront_footer"),
  _honeypot: z.string().max(120).optional(),
  honeypot: z.string().max(120).optional(),
  website: z.string().max(120).optional(),
  _timeElapsed: z.number().finite().nonnegative().optional(),
});
export type NewsletterSubscribeInput = z.infer<typeof NewsletterSubscribeSchema>;
