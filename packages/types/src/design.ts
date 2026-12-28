import { z } from "zod/v3";

const SAFE_DEST_REGEX = /^(\/[a-zA-Z0-9\-_/?=&#%.]*|https:\/\/[^\s]+)$/;

export const SafeDestinationUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((val) => SAFE_DEST_REGEX.test(val), {
    message: "Destination must start with '/' or 'https://'",
  });

export const CollectionTemplateConfigSchema = z.object({
  layout: z.enum(["carousel", "grid"]).default("carousel"),
  headerStyle: z.enum(["compact", "editorial"]).default("compact"),
  titleSize: z.enum(["sm", "md", "lg"]).default("md"),
  titleWeight: z.enum(["normal", "medium", "semibold"]).default("medium"),
  showViewAll: z.boolean().default(true),
  viewAllPosition: z.enum(["right", "below"]).default("right"),
  viewAllLabelEn: z.string().trim().min(1).max(40).default("View All"),
  viewAllLabelAr: z.string().trim().min(1).max(40).default("عرض الكل"),
  showDescription: z.boolean().default(false),
  showEyebrow: z.boolean().default(false),
  showFilters: z.boolean().default(true),
  smallMobileCards: z.number().min(1).max(3).default(2),
  standardMobileCards: z.number().min(1.5).max(3.5).default(2.5),
  tabletCards: z.number().int().min(2).max(5).default(3),
  desktopCards: z.number().int().min(3).max(6).default(5),
  mobileGridColumns: z.number().int().min(1).max(3).default(2),
  cardSize: z.enum(["compact", "standard", "spacious"]).default("compact"),
  imageRatio: z.enum(["1/1", "4/5", "3/4"]).default("1/1"),
  imageFit: z.enum(["contain", "cover"]).default("contain"),
  nameMaxLines: z.number().int().min(1).max(3).default(2),
  cardSpacing: z.enum(["compact", "balanced", "spacious"]).default("compact"),
  sectionSpacing: z.enum(["compact", "balanced", "spacious"]).default("compact"),
  cardBorders: z.boolean().default(false),
  cardShadows: z.boolean().default(false),
  showWishlist: z.boolean().default(true),
  showBrandName: z.boolean().default(true),
  showBottleSize: z.boolean().default(true),
  showDiscountBadge: z.boolean().default(true),
  showMobileArrows: z.boolean().default(false),
  showDesktopArrows: z.boolean().default(true),
  showPagination: z.boolean().default(false),
  autoplay: z.boolean().default(false),
});

export type CollectionTemplateConfig = z.infer<typeof CollectionTemplateConfigSchema>;

export const BrandDirectoryConfigSchema = z.object({
  headingEn: z.string().trim().min(1).max(80).default("Shop by Brand"),
  headingAr: z.string().trim().min(1).max(80).default("تسوق حسب العلامة التجارية"),
  subtitleEn: z.string().trim().max(160).default(""),
  subtitleAr: z.string().trim().max(160).default(""),
  descriptionEn: z.string().trim().max(400).default(""),
  descriptionAr: z.string().trim().max(400).default(""),
  layout: z.enum(["list", "grid"]).default("list"),
  displayMode: z
    .enum(["name_only", "logo_and_name", "image_and_name", "logo_only", "image_only"])
    .default("logo_and_name"),
  showLogo: z.boolean().default(false),
  showImage: z.boolean().default(false),
  showDescriptions: z.boolean().default(true),
  showCountry: z.boolean().default(true),
  showClassification: z.boolean().default(false),
  cardBorders: z.boolean().default(false),
  showBrandCount: z.boolean().default(true),
  showSearch: z.boolean().default(true),
  showAlphabetFilter: z.boolean().default(true),
  groupAlphabetically: z.boolean().default(false),
  sortOrder: z.enum(["az", "za", "custom"]).default("az"),
  logoSize: z.enum(["sm", "md", "lg"]).default("md"),
  imageRatio: z.enum(["1/1", "4/3", "16/9"]).default("16/9"),
  nameAlignment: z.enum(["start", "center"]).default("start"),
  mobileColumns: z.number().int().min(1).max(3).default(2),
  tabletColumns: z.number().int().min(2).max(4).default(3),
  desktopColumns: z.number().int().min(2).max(6).default(5),
  itemSpacing: z.enum(["compact", "balanced", "spacious"]).default("compact"),
  sectionSpacing: z.enum(["compact", "balanced", "spacious"]).default("compact"),
  headingTypography: z.enum(["serif", "sans"]).default("serif"),
});

export type BrandDirectoryConfig = z.infer<typeof BrandDirectoryConfigSchema>;

export const ProductGalleryConfigSchema = z.object({
  mobileSwipe: z.boolean().default(true),
  showThumbnails: z.boolean().default(true),
  thumbnailPosition: z.enum(["bottom", "side"]).default("bottom"),
  showPaginationDots: z.boolean().default(true),
  imageFit: z.enum(["contain", "cover"]).default("contain"),
  aspectRatio: z.enum(["1/1", "4/5", "3/4"]).default("4/5"),
  showZoom: z.boolean().default(true),
  showNavControls: z.boolean().default(true),
});

export type ProductGalleryConfig = z.infer<typeof ProductGalleryConfigSchema>;

export const FooterDesignConfigSchema = z.object({
  showBrandCountry: z.boolean().default(false),
  showNewsletter: z.boolean().default(true),
  showNewsletterPreferences: z.boolean().default(true),
  newsletterEyebrowEn: z.string().trim().max(60).default("PRIVATE LIST"),
  newsletterEyebrowAr: z.string().trim().max(60).default("القائمة الخاصة"),
  newsletterTitleEn: z.string().trim().max(120).default("Stay Ahead of New Releases"),
  newsletterTitleAr: z.string().trim().max(120).default("كن أول من يعرف عن الإصدارات الجديدة"),
  newsletterSubtitleEn: z
    .string()
    .trim()
    .max(240)
    .default("Early access to rare bottles, seasonal restocks, and private UAE offers."),
  newsletterSubtitleAr: z
    .string()
    .trim()
    .max(240)
    .default("وصول مبكر لأندر العطور، التوفرات الموسمية، والعروض الخاصة داخل الإمارات."),
  newsletterPlaceholderEn: z.string().trim().max(80).default("Enter your email address"),
  newsletterPlaceholderAr: z.string().trim().max(80).default("أدخل بريدك الإلكتروني"),
  newsletterButtonEn: z.string().trim().max(40).default("Subscribe"),
  newsletterButtonAr: z.string().trim().max(40).default("اشترك الآن"),
});

export type FooterDesignConfig = z.infer<typeof FooterDesignConfigSchema>;

export const CollectionOverrideEntrySchema = CollectionTemplateConfigSchema.partial().extend({
  overrideEnabled: z.boolean().default(false),
  viewAllHref: SafeDestinationUrlSchema.optional(),
  productLimit: z.number().int().min(2).max(40).optional(),
  productSort: z.enum(["manual", "newest", "price_asc", "price_desc", "title_az"]).optional(),
  showOnHomepage: z.boolean().optional(),
  homepageOrder: z.number().int().min(0).max(50).optional(),
});

export type CollectionOverrideEntry = z.infer<typeof CollectionOverrideEntrySchema>;

export const HomepageCollectionItemSchema = z.object({
  collectionId: z.string().trim().min(1),
  isVisible: z.boolean().default(true),
});

export type HomepageCollectionItem = z.infer<typeof HomepageCollectionItemSchema>;

export const HomepageCollectionsConfigSchema = z.object({
  isConfigured: z.boolean().default(false),
  showTabsBar: z.boolean().default(true),
  showAllTab: z.boolean().default(true),
  tabs: z.array(HomepageCollectionItemSchema).default([]),
  sections: z.array(HomepageCollectionItemSchema).default([]),
});

export type HomepageCollectionsConfig = z.infer<typeof HomepageCollectionsConfigSchema>;

export const StorefrontDesignConfigSchema = z.object({
  collectionTemplate: CollectionTemplateConfigSchema,
  brandDirectory: BrandDirectoryConfigSchema,
  productGallery: ProductGalleryConfigSchema,
  footer: FooterDesignConfigSchema,
  collectionOverrides: z.record(z.string(), CollectionOverrideEntrySchema).default({}),
  homepageCollections: HomepageCollectionsConfigSchema.default({}),
});

export type StorefrontDesignConfig = z.infer<typeof StorefrontDesignConfigSchema>;

export const DEFAULT_COLLECTION_TEMPLATE: CollectionTemplateConfig =
  CollectionTemplateConfigSchema.parse({});

export const DEFAULT_BRAND_DIRECTORY_CONFIG: BrandDirectoryConfig =
  BrandDirectoryConfigSchema.parse({});

export const DEFAULT_PRODUCT_GALLERY_CONFIG: ProductGalleryConfig =
  ProductGalleryConfigSchema.parse({});

export const DEFAULT_FOOTER_DESIGN_CONFIG: FooterDesignConfig =
  FooterDesignConfigSchema.parse({});

export const DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG: HomepageCollectionsConfig =
  HomepageCollectionsConfigSchema.parse({});

export const DEFAULT_STOREFRONT_DESIGN_CONFIG: StorefrontDesignConfig = {
  collectionTemplate: DEFAULT_COLLECTION_TEMPLATE,
  brandDirectory: DEFAULT_BRAND_DIRECTORY_CONFIG,
  productGallery: DEFAULT_PRODUCT_GALLERY_CONFIG,
  footer: DEFAULT_FOOTER_DESIGN_CONFIG,
  collectionOverrides: {},
  homepageCollections: DEFAULT_HOMEPAGE_COLLECTIONS_CONFIG,
};

export function resolveCollectionTemplate(
  globalTemplate: CollectionTemplateConfig,
  override?: Partial<CollectionOverrideEntry> | null,
): CollectionTemplateConfig {
  if (!override || !override.overrideEnabled) {
    return globalTemplate;
  }
  const { overrideEnabled: _enabled, viewAllHref: _href, productLimit: _lim, productSort: _sort, showOnHomepage: _show, homepageOrder: _ord, ...templateFields } = override;
  return CollectionTemplateConfigSchema.parse({
    ...globalTemplate,
    ...Object.fromEntries(Object.entries(templateFields).filter(([, v]) => v !== undefined)),
  });
}
