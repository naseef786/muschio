import React from "react";
import Image from "next/image";
import { Link } from "../../navigation";
import { ArrowRight, ArrowUpRight, ShieldCheck, Truck, RotateCcw, Sparkles } from "lucide-react";
import { BrandHouseCarousel } from "../../components/BrandHouseCarousel";
import { CollectionGrid } from "../../components/collection-grid";
import { getCollectionDirectory } from "../../lib/collections";
import { additionalCuratedCollections, getCuratedDirectory } from "../../lib/curated-collections";
import { getCatalogHero } from "../../lib/catalog-hero";
import { CatalogHero } from "../../components/catalog-hero";
import { DiscoverScentSection } from "../../components/discover-scent-section";
import { HeroBannerCarousel } from "../../components/hero-banner-carousel";
import { PromoStripBanner } from "../../components/PromoStripBanner";
import { customerCopy } from "../../lib/customer-copy";
import { BannerService, CatalogService, DiscoverySetService, SettingsService, prisma } from "@muschio/api";

export const dynamic = "force-dynamic";

export default async function HomePage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = await props.params;

  const {
    locale
  } = params;

  const ar = locale === "ar";
  const c = (en: string, arabic: string) => customerCopy(en, arabic, ar);

  // Fetch live CMS banners, sections & catalog data directly from backend services (no fallback content)
  let midCampaignBanners: any[] | null = null;
  let promoStripBanners: any[] | null = null;
  let liveSections: any[] | null = null;
  let liveBrands: any[] | null = null;
  let liveCollections: any[] | null = null;
  let liveJournalPost: any = null;
  let liveScentProfiles: any[] | null = null;
  let liveDesignConfig: any = null;
  let catalogHero: Awaited<ReturnType<typeof getCatalogHero>> = null;
  let discoveryOffer: Awaited<ReturnType<typeof DiscoverySetService.getDiscoverySetOffer>> | null = null;
  let sectionsUnavailable = false;

  try {
    [
      midCampaignBanners,
      promoStripBanners,
      liveSections,
      liveBrands,
      liveCollections,
      liveJournalPost,
      liveScentProfiles,
      liveDesignConfig,
      catalogHero,
      discoveryOffer,
    ] = await Promise.all([
      BannerService.getActiveBanners("CAMPAIGN_MID").catch(() => null),
      BannerService.getActiveBanners("PROMO_STRIP").catch(() => null),
      BannerService.getVisibleSections().catch((err) => {
        console.error("[Muschio Storefront] Failed to read homepage sections:", err);
        sectionsUnavailable = true;
        return null;
      }),
      CatalogService.getBrands().catch(() => null),
      getCollectionDirectory().catch(() => null),
      prisma.blogPost.findFirst({
        where: { isPublished: true },
        orderBy: { publishedAt: "desc" },
        include: { category: true },
      }).catch(() => null),
      CatalogService.getScentProfiles().catch(() => null),
      SettingsService.getPublishedDesignConfig().catch(() => null),
      getCatalogHero().catch(() => null),
      DiscoverySetService.getDiscoverySetOffer().catch(() => null),
    ]);
  } catch (err) {
    console.error("[Muschio Storefront] Failed to load homepage data:", err);
    sectionsUnavailable = true;
  }

  // Respect admin-published sections strictly: never substitute defaults or re-insert hidden sections
  const homepageSections = Array.isArray(liveSections)
    ? [...liveSections]
        .filter((s: any) => s && s.isVisible === true)
        .sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    : [];

  const curatedCollections = !liveDesignConfig?.homepageCollections?.isConfigured
    ? additionalCuratedCollections(liveCollections || [], await getCuratedDirectory().catch(() => []))
    : [];

  // Resolve promotional offer banners (CAMPAIGN_MID) — never substitute hardcoded fallback banners
  const midBannerSlides = Array.isArray(midCampaignBanners) ? midCampaignBanners : [];
  const hasVisibleMidBanner = midBannerSlides.some(
    (b: any) => b.showOnDesktop !== false || b.showOnMobile !== false,
  );
  const promoStrip = Array.isArray(promoStripBanners) && promoStripBanners.length > 0 ? promoStripBanners[0] : null;

  const availableHouses = (Array.isArray(liveBrands) ? liveBrands : [])
    .filter((b: any) => (b?._count?.products ?? b?.productCount ?? 0) > 0)
    .map((b: any) => ({
      name: b.name,
      slug: b.slug,
      logoUrl: b.logoUrl || null,
    }));

  // ─── SHARED SECTION STYLE HELPERS ───────────────────────────

  const SECTION_SURFACE: Record<string, string> = {
    DEFAULT: "bg-luxury-surface text-luxury-text",
    MUTED: "bg-luxury-surface2 text-luxury-text",
    DARK: "bg-[#0D0F0D] text-white",
    LIGHT: "bg-white text-[#0A0A0A]",
  };

  const SECTION_RADIUS: Record<string, string> = {
    NONE: "rounded-none",
    SM: "rounded-sm",
    MD: "rounded-lg",
    LG: "rounded-2xl",
    XL: "rounded-3xl",
  };

  const SECTION_BUTTON_RADIUS: Record<string, string> = {
    NONE: "rounded-none",
    SM: "rounded-sm",
    MD: "rounded-md",
    LG: "rounded-lg",
    XL: "rounded-xl",
  };

  const resolveSplitCols = (ratio?: string) => {
    if (ratio === "40_60") return { image: "md:col-span-5", copy: "md:col-span-7" };
    if (ratio === "60_40") return { image: "md:col-span-7", copy: "md:col-span-5" };
    return { image: "md:col-span-6", copy: "md:col-span-6" };
  };

  const isExternalHref = (url: string) => /^(https?:)?\/\//i.test(url.trim());

  const renderSectionCta = ({
    label,
    href,
    style = "SOLID",
    icon,
    borderRadius = "LG",
    darkSurface = false,
  }: {
    label: string;
    href: string;
    style?: string;
    icon?: string;
    borderRadius?: string;
    darkSurface?: boolean;
  }) => {
    if (!label || !href) return null;
    const resolvedIcon =
      icon === "NONE"
        ? null
        : icon === "ARROW_UP_RIGHT" || (!icon && isExternalHref(href))
          ? <ArrowUpRight size={16} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
          : <ArrowRight size={16} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />;

    if (style === "LINK") {
      return (
        <Link
          href={href}
          className={`editorial-text-link ${darkSurface ? "text-white border-white hover:text-[#C5A880] hover:border-[#C5A880]" : ""}`}
        >
          <span>{label}</span>
          {resolvedIcon}
        </Link>
      );
    }

    const radiusCls = SECTION_BUTTON_RADIUS[borderRadius] || "rounded-lg";
    const baseCls = `inline-flex min-h-11 sm:min-h-12 items-center justify-center gap-2.5 px-6 sm:px-7 py-2.5 sm:py-3 text-xs font-medium uppercase tracking-[0.12em] transition-colors ${radiusCls}`;
    const styleCls =
      style === "OUTLINE"
        ? darkSurface
          ? "border border-white/60 bg-transparent text-white hover:border-white hover:bg-white/15"
          : "border border-luxury-text/35 bg-transparent text-luxury-text hover:border-luxury-text hover:bg-luxury-surface"
        : darkSurface
          ? "border border-white bg-white text-[#0A0A0A] hover:bg-neutral-200"
          : "border border-luxury-text bg-luxury-text text-luxury-canvas hover:border-accent hover:bg-accent hover:text-white";

    return (
      <Link href={href} className={`${baseCls} ${styleCls}`}>
        <span>{label}</span>
        {resolvedIcon}
      </Link>
    );
  };

  // ─── SECTION RENDERERS ──────────────────────────────────────

  const renderHeroBanner = (sec?: any) => {
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    return catalogHero ? (
      <CatalogHero
        product={catalogHero}
        locale={locale}
        config={{
          eyebrowEn: cfg.eyebrowEn,
          eyebrowAr: cfg.eyebrowAr,
          titleEn: sec?.titleEn || undefined,
          titleAr: sec?.titleAr || undefined,
          subtitleEn: sec?.subtitleEn || undefined,
          subtitleAr: sec?.subtitleAr || undefined,
          ctaTextEn: cfg.ctaTextEn,
          ctaTextAr: cfg.ctaTextAr,
          ctaUrl: cfg.ctaUrl,
          secondaryCtaTextEn: cfg.secondaryCtaTextEn,
          secondaryCtaTextAr: cfg.secondaryCtaTextAr,
          secondaryCtaUrl: cfg.secondaryCtaUrl,
          surfaceTone: cfg.surfaceTone,
          borderRadius: cfg.borderRadius,
          showBorder: cfg.showBorder,
          imagePosition: cfg.imagePosition,
        }}
      />
    ) : null;
  };

  const renderDiscoveryStrip = (sec?: any) => {
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const items = Array.isArray(cfg.items)
      ? cfg.items.filter((item: any) => item && item.url && (item.labelEn || item.labelAr))
      : [];
    if (items.length === 0) return null;
    const radiusCls = SECTION_RADIUS[cfg.borderRadius || "LG"] || "rounded-2xl";
    const heading = sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : "";
    return (
      <section key="DISCOVERY_STRIP" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {heading && (
          <h2 className="eyebrow mb-3">{heading}</h2>
        )}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          {items.map((item: any, idx: number) => (
            <Link
              key={`${item.url}-${idx}`}
              href={String(item.url)}
              className={`shrink-0 border border-luxury-border bg-luxury-surface px-4 py-2 text-xs font-medium text-luxury-text hover:border-luxury-text hover:bg-luxury-surface2 transition-colors ${radiusCls}`}
            >
              {c(item.labelEn || item.labelAr, item.labelAr || item.labelEn)}
            </Link>
          ))}
        </div>
      </section>
    );
  };

  const renderFeaturedProducts = (sec?: any) => {
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const directory = Array.isArray(liveCollections) ? liveCollections : [];
    const config = liveDesignConfig?.homepageCollections;
    const byId = new Map(directory.map((col: any) => [col.id, col]));
    const eligible = directory.filter((col: any) =>
      liveDesignConfig?.collectionOverrides?.[col.id]?.showOnHomepage !== false);
    const featured = eligible.filter((col: any) => col.isFeatured);
    const maxItems = typeof cfg.maxItems === "number" && cfg.maxItems > 0 ? cfg.maxItems : 6;
    const collections = config?.isConfigured
      ? (config.sections || []).filter((entry: any) => entry.isVisible !== false)
          .map((entry: any) => byId.get(entry.collectionId)).filter(Boolean)
      : [...(featured.length ? featured : eligible), ...curatedCollections].slice(0, maxItems);
    const visibleCollections = collections;
    if (!visibleCollections.length) return null;

    const eyebrow = cfg.eyebrowEn || cfg.eyebrowAr ? c(cfg.eyebrowEn || "", cfg.eyebrowAr || "") : "";
    const title = sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : "";
    const subtitle = sec?.subtitleEn || sec?.subtitleAr ? c(sec.subtitleEn || "", sec.subtitleAr || "") : "";
    const ctaText =
      cfg.ctaTextEn || cfg.ctaTextAr
        ? c(cfg.ctaTextEn || "", cfg.ctaTextAr || "")
        : c("View all collections", "عرض جميع المجموعات");
    const ctaUrl = cfg.ctaUrl || "/collections";

    return (
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {(eyebrow || title || subtitle || ctaText) && (
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              {eyebrow && <span className="eyebrow text-accent mb-1">{eyebrow}</span>}
              {title && (
                <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-2 text-sm text-luxury-muted">
                  {subtitle}
                </p>
              )}
            </div>
            {ctaText && ctaUrl && renderSectionCta({ label: ctaText, href: ctaUrl, style: "LINK", icon: cfg.ctaIcon })}
          </div>
        )}
        <CollectionGrid collections={visibleCollections} locale={locale} />
      </section>
    );
  };

  const renderHouses = (sec: any) => {
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const curatedSlugs = Array.isArray(cfg.brandSlugs) ? cfg.brandSlugs : [];
    const curatedHouses = curatedSlugs
      .map((slug: string) => availableHouses.find((house: { slug: string }) => house.slug === slug))
      .filter((house: { name: string; slug: string; logoUrl: string | null } | undefined): house is { name: string; slug: string; logoUrl: string | null } => Boolean(house));
    const allHouses = curatedSlugs.length > 0 ? curatedHouses : availableHouses;
    if (allHouses.length === 0) return null;

    return (
      <BrandHouseCarousel
        houses={allHouses}
        locale={locale}
        intervalMs={cfg.intervalMs}
        showViewAll={cfg.showViewAll !== false}
        cardSize={cfg.cardSize}
        cardStyle={cfg.cardStyle}
        eyebrow={cfg.eyebrowEn || cfg.eyebrowAr ? c(cfg.eyebrowEn || "", cfg.eyebrowAr || "") : undefined}
        title={sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : ""}
        subtitle={sec?.subtitleEn || sec?.subtitleAr ? c(sec.subtitleEn || "", sec.subtitleAr || "") : undefined}
        ctaText={cfg.ctaTextEn || cfg.ctaTextAr ? c(cfg.ctaTextEn || "", cfg.ctaTextAr || "") : undefined}
        ctaUrl={cfg.ctaUrl || "/brands"}
      />
    );
  };

  const renderScentProfiles = (sec?: any) => {
    if (!Array.isArray(liveScentProfiles) || liveScentProfiles.length === 0) return null;
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    return (
      <DiscoverScentSection
        key="DISCOVER_SCENT"
        locale={locale}
        profiles={liveScentProfiles}
        eyebrowEn={cfg.eyebrowEn || sec?.eyebrowEn}
        eyebrowAr={cfg.eyebrowAr || sec?.eyebrowAr}
        titleEn={sec?.titleEn}
        titleAr={sec?.titleAr}
        subtitleEn={sec?.subtitleEn}
        subtitleAr={sec?.subtitleAr}
        ctaTextEn={cfg.ctaTextEn}
        ctaTextAr={cfg.ctaTextAr}
        ctaUrl={cfg.ctaUrl}
        showProfileHints={cfg.showProfileHints !== false}
      />
    );
  };

  const renderCustomBanner = (sec?: any) => {
    if (!hasVisibleMidBanner) {
      return null;
    }

    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const eyebrow = cfg.eyebrowEn || cfg.eyebrowAr ? c(cfg.eyebrowEn || "", cfg.eyebrowAr || "") : "";
    const title = sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : "";
    const subtitle = sec?.subtitleEn || sec?.subtitleAr ? c(sec.subtitleEn || "", sec.subtitleAr || "") : "";
    const ctaText = cfg.ctaTextEn || cfg.ctaTextAr ? c(cfg.ctaTextEn || "", cfg.ctaTextAr || "") : "";
    const ctaUrl = cfg.ctaUrl || "";

    const widthModes = midBannerSlides.map((b: any) => b.bannerWidth);
    const isFullWidth = widthModes.includes("FULL_WIDTH");
    const widthClass = isFullWidth
      ? "w-full"
      : widthModes.includes("NARROW_960")
        ? "max-w-[960px] mx-auto px-4 sm:px-6 lg:px-10"
        : widthModes.includes("STANDARD_1200")
          ? "max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10"
          : "max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10";

    return (
      <section key="CUSTOM_BANNER" className={widthClass}>
        {(eyebrow || title || subtitle || (ctaText && ctaUrl)) && (
          <div className={`mb-5 flex flex-wrap items-end justify-between gap-3 ${isFullWidth ? "max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10" : ""}`}>
            <div>
              {eyebrow && <span className="eyebrow text-accent mb-1">{eyebrow}</span>}
              {title && <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">{title}</h2>}
              {subtitle && <p className="mt-1 text-xs sm:text-sm text-luxury-muted max-w-2xl">{subtitle}</p>}
            </div>
            {ctaText && ctaUrl && renderSectionCta({ label: ctaText, href: ctaUrl, style: "LINK", icon: cfg.ctaIcon })}
          </div>
        )}
        {hasVisibleMidBanner && (
          <HeroBannerCarousel
            banners={midBannerSlides}
            locale={locale}
            isPrimaryHero={false}
            autoplay={true}
            intervalMs={6000}
            sectionClassName="w-full"
          />
        )}
      </section>
    );
  };

  const renderDiscoverySets = (sec?: any) => {
    if (!discoveryOffer?.available || !discoveryOffer.product || !discoveryOffer.variant) {
      return null;
    }
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const imageUrl = cfg.imageUrl || discoveryOffer.product.images[0] || null;
    const titleEn = sec?.titleEn || discoveryOffer.product.nameEn;
    const titleAr = sec?.titleAr || discoveryOffer.product.nameAr;
    const descriptionEn = sec?.subtitleEn || discoveryOffer.product.descriptionEn;
    const descriptionAr = sec?.subtitleAr || discoveryOffer.product.descriptionAr;
    const eyebrowEn = cfg.eyebrowEn || "";
    const eyebrowAr = cfg.eyebrowAr || "";
    const ctaLabel =
      cfg.ctaTextEn || cfg.ctaTextAr
        ? c(cfg.ctaTextEn || "", cfg.ctaTextAr || "")
        : c("Build Discovery Set", "صمّم مجموعة العينات");
    const ctaUrl = cfg.ctaUrl || "/discover/sets";

    const surfaceTone = cfg.surfaceTone || "MUTED";
    const borderRadius = cfg.borderRadius || "LG";
    const showBorder = cfg.showBorder !== false;
    const splitCols = resolveSplitCols(cfg.splitRatio);
    const imageRight = cfg.imagePosition === "RIGHT";
    const isDark = surfaceTone === "DARK";

    const showPrice = cfg.showPrice !== false;
    const showSampleCount = cfg.showSampleCount !== false;
    const showVoucherNote = cfg.showVoucherNote !== false;
    const price = Number(discoveryOffer.variant.price);
    const compareAt =
      discoveryOffer.variant.compareAtPrice !== null &&
      Number(discoveryOffer.variant.compareAtPrice) > price
        ? Number(discoveryOffer.variant.compareAtPrice)
        : null;

    const voucherNote =
      showVoucherNote && discoveryOffer.voucher?.active
        ? c(
            discoveryOffer.voucher.descriptionEn || `Includes ${discoveryOffer.voucher.value} ${discoveryOffer.voucher.currency} voucher.`,
            discoveryOffer.voucher.descriptionAr || `تشمل قسيمة بقيمة ${discoveryOffer.voucher.value} ${discoveryOffer.voucher.currency}.`,
          )
        : null;

    return (
      <section key="DISCOVERY_SETS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div
          className={`grid grid-cols-1 md:grid-cols-12 overflow-hidden ${SECTION_SURFACE[surfaceTone] || SECTION_SURFACE.MUTED} ${SECTION_RADIUS[borderRadius] || SECTION_RADIUS.LG} ${
            showBorder ? "border border-luxury-border" : ""
          }`}
        >
          {imageUrl && (
            <div
              className={`${splitCols.image} relative min-h-[260px] sm:min-h-[360px] bg-luxury-surface2 ${
                imageRight ? "md:order-2" : "md:order-1"
              }`}
            >
              <Image
                src={imageUrl}
                alt={c(titleEn, titleAr)}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          )}
          <div
            className={`${imageUrl ? splitCols.copy : "md:col-span-12"} ${
              imageRight ? "md:order-1" : "md:order-2"
            } p-6 sm:p-10 lg:p-14 flex flex-col justify-center items-start space-y-4`}
          >
            {(eyebrowEn || eyebrowAr) && (
              <span className={`eyebrow ${isDark ? "text-[#C5A880]" : "text-accent"}`}>
                {c(eyebrowEn, eyebrowAr)}
              </span>
            )}
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-normal leading-tight">
              {c(titleEn, titleAr)}
            </h2>
            {(descriptionEn || descriptionAr) && (
              <p className={`text-xs sm:text-sm leading-relaxed max-w-lg ${isDark ? "text-neutral-300" : "text-luxury-muted"}`}>
                {c(descriptionEn, descriptionAr)}
              </p>
            )}
            {(showPrice || showSampleCount) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                {showPrice && (
                  <span className="font-semibold">
                    {discoveryOffer.variant.currency} {price.toLocaleString("en-AE")}
                    {compareAt !== null && (
                      <span className={`ms-2 font-normal line-through ${isDark ? "text-neutral-400" : "text-luxury-muted"}`}>
                        {discoveryOffer.variant.currency} {compareAt.toLocaleString("en-AE")}
                      </span>
                    )}
                  </span>
                )}
                {showPrice && showSampleCount && discoveryOffer.sampleCount > 0 && (
                  <span aria-hidden="true" className={isDark ? "text-neutral-600" : "text-luxury-borderBold"}>·</span>
                )}
                {showSampleCount && discoveryOffer.sampleCount > 0 && (
                  <span className={isDark ? "text-neutral-300" : "text-luxury-muted"}>
                    {ar
                      ? `اختر ${discoveryOffer.requiredCount} من ${discoveryOffer.sampleCount} عينة`
                      : `Choose ${discoveryOffer.requiredCount} of ${discoveryOffer.sampleCount} samples`}
                  </span>
                )}
              </div>
            )}
            {voucherNote && (
              <p className={`text-xs font-medium ${isDark ? "text-[#C5A880]" : "text-accent"}`}>{voucherNote}</p>
            )}
            <div className="pt-1 sm:pt-2">
              {renderSectionCta({
                label: ctaLabel,
                href: ctaUrl,
                style: cfg.ctaStyle || "SOLID",
                icon: cfg.ctaIcon,
                borderRadius,
                darkSurface: isDark,
              })}
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderJournalFeature = (sec?: any) => {
    const post = liveJournalPost;
    if (!post) return null;
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const postTitle = c(post.titleEn, post.titleAr);
    const postExcerpt = c(post.excerptEn || "", post.excerptAr || "");
    const postSlug = post.slug;
    const postCategory = post.category
      ? c(post.category.nameEn, post.category.nameAr)
      : c("Journal", "المجلة");
    const postImage = post.coverImageUrl || null;

    const eyebrow = cfg.eyebrowEn || cfg.eyebrowAr ? c(cfg.eyebrowEn || "", cfg.eyebrowAr || "") : "";
    const heading = sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : "";
    const subtitle = sec?.subtitleEn || sec?.subtitleAr ? c(sec.subtitleEn || "", sec.subtitleAr || "") : "";
    const viewAllLabel =
      cfg.ctaTextEn || cfg.ctaTextAr
        ? c(cfg.ctaTextEn || "", cfg.ctaTextAr || "")
        : c("Visit Journal", "تصفح المجلة");
    const viewAllUrl = cfg.ctaUrl || "/journal";
    const essayLabel =
      cfg.essayCtaTextEn || cfg.essayCtaTextAr
        ? c(cfg.essayCtaTextEn || "", cfg.essayCtaTextAr || "")
        : c("Read Article", "اقرأ المقال");

    const surfaceTone = cfg.surfaceTone || "MUTED";
    const borderRadius = cfg.borderRadius || "LG";
    const showBorder = cfg.showBorder !== false;
    const splitCols = resolveSplitCols(cfg.splitRatio);
    const imageLeft = cfg.imagePosition === "LEFT";
    const isDark = surfaceTone === "DARK";

    return (
      <section key="JOURNAL_FEATURE" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {(eyebrow || heading || subtitle || viewAllLabel) && (
          <div className="flex flex-wrap items-end justify-between gap-3 pb-5 border-b border-luxury-border/70 mb-6 sm:mb-8">
            <div>
              {eyebrow && <span className="eyebrow text-accent mb-1">{eyebrow}</span>}
              {heading && (
                <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">
                  {heading}
                </h2>
              )}
              {subtitle && (
                <p className="mt-1 text-xs sm:text-sm text-luxury-muted">{subtitle}</p>
              )}
            </div>
            {viewAllLabel && viewAllUrl && renderSectionCta({ label: viewAllLabel, href: viewAllUrl, style: "LINK", icon: cfg.ctaIcon })}
          </div>
        )}

        <div
          className={`grid grid-cols-1 md:grid-cols-12 overflow-hidden ${SECTION_SURFACE[surfaceTone] || SECTION_SURFACE.MUTED} ${SECTION_RADIUS[borderRadius] || SECTION_RADIUS.LG} ${
            showBorder ? "border border-luxury-border" : ""
          }`}
        >
          <div
            className={`${postImage ? splitCols.copy : "md:col-span-12"} ${
              imageLeft ? "md:order-2" : "md:order-1"
            } space-y-4 flex flex-col justify-center items-start p-6 sm:p-10 lg:p-14`}
          >
            <span className={`eyebrow ${isDark ? "text-[#C5A880]" : "text-accent"}`}>{postCategory}</span>
            <h3 className="font-serif text-2xl sm:text-3xl font-normal leading-snug">
              {postTitle}
            </h3>
            {postExcerpt && (
              <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? "text-neutral-300" : "text-luxury-muted"}`}>
                {postExcerpt}
              </p>
            )}
            <div className="pt-2">
              {renderSectionCta({
                label: essayLabel,
                href: `/journal/${postSlug}`,
                style: cfg.ctaStyle || "LINK",
                icon: cfg.ctaIcon,
                borderRadius,
                darkSurface: isDark,
              })}
            </div>
          </div>
          {postImage && (
            <div
              className={`${splitCols.image} relative min-h-[240px] sm:min-h-[320px] bg-luxury-surface2 ${
                imageLeft ? "md:order-1" : "md:order-2"
              }`}
            >
              <Image
                src={postImage}
                alt={postTitle}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          )}
        </div>
      </section>
    );
  };

  const renderTrustIndicators = (sec?: any) => {
    const cfg = (sec?.config && typeof sec.config === "object" ? sec.config : {}) as Record<string, any>;
    const items = Array.isArray(cfg.items)
      ? cfg.items.filter((item: any) => item && (item.titleEn || item.titleAr))
      : [];
    if (items.length === 0) return null;

    const eyebrow = cfg.eyebrowEn || cfg.eyebrowAr ? c(cfg.eyebrowEn || "", cfg.eyebrowAr || "") : "";
    const heading = sec?.titleEn || sec?.titleAr ? c(sec.titleEn || "", sec.titleAr || "") : "";
    const subtitle = sec?.subtitleEn || sec?.subtitleAr ? c(sec.subtitleEn || "", sec.subtitleAr || "") : "";
    const surfaceTone = cfg.surfaceTone || "MUTED";
    const borderRadius = cfg.borderRadius || "LG";
    const showBorder = cfg.showBorder !== false;
    const isDark = surfaceTone === "DARK";

    const icons = [ShieldCheck, Truck, RotateCcw, Sparkles];
    return (
      <section key="TRUST_INDICATORS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {(eyebrow || heading || subtitle) && (
          <div className="mb-5 text-center space-y-1">
            {eyebrow && <span className="eyebrow text-accent">{eyebrow}</span>}
            {heading && <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">{heading}</h2>}
            {subtitle && <p className="text-xs sm:text-sm text-luxury-muted max-w-xl mx-auto">{subtitle}</p>}
          </div>
        )}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 p-6 sm:p-8 text-center ${SECTION_SURFACE[surfaceTone] || SECTION_SURFACE.MUTED} ${SECTION_RADIUS[borderRadius] || SECTION_RADIUS.LG} ${
            showBorder ? "border border-luxury-border" : ""
          }`}
        >
          {items.slice(0, 4).map((item: any, idx: number) => {
            const Icon = icons[idx % icons.length] || ShieldCheck;
            return (
              <div
                key={idx}
                className={`flex flex-col items-center space-y-2 p-3 sm:p-4 ${
                  idx > 0 ? "border-t sm:border-t-0 sm:border-s border-luxury-border/60" : ""
                }`}
              >
                <Icon size={22} className={isDark ? "text-[#C5A880]" : "text-accent"} />
                <h4 className="text-xs font-sans font-medium uppercase tracking-wider">
                  {c(item.titleEn || item.titleAr, item.titleAr || item.titleEn)}
                </h4>
                {(item.descriptionEn || item.descriptionAr) && (
                  <p className={`text-xs leading-relaxed ${isDark ? "text-neutral-300" : "text-luxury-muted"}`}>
                    {c(item.descriptionEn || "", item.descriptionAr || "")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  if (sectionsUnavailable) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl text-luxury-text font-normal">
          {c("Storefront Temporarily Unavailable", "المتجر غير متاح مؤقتاً")}
        </h1>
        <p className="text-sm text-luxury-muted max-w-lg mx-auto">
          {c(
            "We are unable to load published catalog and homepage content right now. Please try again shortly.",
            "تعذر تحميل المحتوى المنشور والكتالوج حالياً. يرجى المحاولة مرة أخرى بعد قليل.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <h1 className="sr-only">
        {c(
          "Muschio — Luxury Niche & Designer Fragrances in Dubai & UAE",
          "موسكيو — عطور النيش والعطور الفاخرة في دبي والإمارات",
        )}
      </h1>
      {/* Top Promotional Announcement Strip (configurable end-to-end from Admin) */}
      <PromoStripBanner banner={promoStrip} locale={locale} />

      <div className="space-y-12 sm:space-y-16 md:space-y-20">

      {homepageSections.map((sec: any, idx: number) => {
        try {
          let sectionNode: React.ReactNode = null;
          switch (sec.sectionType) {
            case "HERO_BANNER":
              sectionNode = renderHeroBanner(sec);
              break;
            case "DISCOVERY_STRIP":
              sectionNode = renderDiscoveryStrip(sec);
              break;
            case "FEATURED_PRODUCTS":
              sectionNode = renderFeaturedProducts(sec);
              break;
            case "HOUSES_GRID":
              sectionNode = renderHouses(sec);
              break;
            case "SCENT_PROFILES":
            case "DISCOVER_SCENT":
            case "NOTES_GRID":
              sectionNode = renderScentProfiles(sec);
              break;
            case "CUSTOM_BANNER":
              sectionNode = renderCustomBanner(sec);
              break;
            case "DISCOVERY_SETS":
              sectionNode = renderDiscoverySets(sec);
              break;
            case "JOURNAL_FEATURE":
              sectionNode = renderJournalFeature(sec);
              break;
            case "TRUST_INDICATORS":
              sectionNode = renderTrustIndicators(sec);
              break;
            default:
              sectionNode = null;
          }
          if (!sectionNode) return null;
          return <React.Fragment key={sec.id || `${sec.sectionType}-${idx}`}>{sectionNode}</React.Fragment>;
        } catch (secError) {
          console.warn(`[Muschio Storefront] Section rendering failed for ${sec?.sectionType}:`, secError);
          return null;
        }
      })}
      </div>
    </div>
  );
}
