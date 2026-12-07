import React from "react";
import Image from "next/image";
import { Link } from "../../navigation";
import { ArrowRight, ArrowUpRight, ShieldCheck, Truck, RotateCcw, Sparkles } from "lucide-react";
import { BrandHouseCard } from "../../components/BrandHouseCard";
import { CollectionSlider } from "../../components/collection-slider";
import { DiscoverScentSection } from "../../components/discover-scent-section";
import { HeroBannerCarousel } from "../../components/hero-banner-carousel";
import { muschioApi } from "../../lib/api";
import { customerCopy } from "../../lib/customer-copy";
import { BannerService, CatalogService, SettingsService, storefrontProduct, prisma } from "@muschio/api";

export const dynamic = "force-dynamic";

const photo = (id: string, width = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

// Default hero banner fallback (used when no CMS banners are configured)
const DEFAULT_HERO = {
  eyebrowEn: "HAUTE PARFUMERIE · DUBAI, UAE",
  eyebrowAr: "دار العطور الراقية · دبي، الإمارات",
  titleEn: "The Art of",
  titleAr: "فن",
  titleEmEn: "Noble Sillage.",
  titleEmAr: "الحضور المهيب.",
  subtitleEn: "Curating rare perfumes, pure attars, and private blends for fragrance lovers across the United Arab Emirates.",
  subtitleAr: "ننتقي أرقى خلاصات العطور العالمية المعتقة والزيوت النادرة لعشاق العطور الراقية في الإمارات.",
  ctaTextEn: "Shop the Collection",
  ctaTextAr: "تسوق المجموعة",
  ctaUrl: "/shop",
  secondaryCtaTextEn: "AI Sommelier",
  secondaryCtaTextAr: "مستشار العطور",
  secondaryCtaUrl: "/discover/ai",
  imageUrl: photo("photo-1547887537-6158d64c35b3", 1400),
  overlayLabelEn: "MUSCHIO SELECTION / 2026",
  overlayLabelAr: "مختارات موسكيو / ٢٠٢٦",
};

// Default editorial campaign banner fallback (pure brand storytelling, zero unvalidated discount codes)
const DEFAULT_OFFER_BANNER = {
  eyebrowEn: "BESPOKE SERVICE · HAUTE PARFUMERIE",
  eyebrowAr: "خدمة كبار الشخصيات · العطور الفاخرة",
  titleEn: "Private Client Reserve & Bespoke Curation",
  titleAr: "مختارات كبار الشخصيات والاستشارات الخاصة",
  subtitleEn: "Discover rare artisanal extraits and pure parfums with personalized guidance from our master olfactory curators.",
  subtitleAr: "اكتشف أنقى خلاصات العطور النيش النادرة بإشراف نخبة من خبراء العطور في الإمارات.",
  ctaTextEn: "Consult Scent Concierge",
  ctaTextAr: "استشر خبير العطور",
  ctaUrl: "/contact",
  overlayLabelEn: "MUSCHIO PRIVÉ",
  overlayLabelAr: "موسكيو الخاص",
  imageUrl: photo("photo-1592945403244-b3fbafd7f539", 1400),
};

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

  // Fetch live CMS banners, sections & catalog data directly from services with API fallback
  let heroBanners: any = null;
  let midCampaignBanners: any = null;
  let promoStripBanners: any = null;
  let liveSections: any = null;
  let liveProducts: any = null;
  let liveBrands: any = null;
  let liveCollections: any = null;
  let liveJournalPost: any = null;
  let liveScentProfiles: any = null;
  let liveDesignConfig: any = null;

  try {
    [
      heroBanners,
      midCampaignBanners,
      promoStripBanners,
      liveSections,
      liveProducts,
      liveBrands,
      liveCollections,
      liveJournalPost,
      liveScentProfiles,
      liveDesignConfig,
    ] = await Promise.all([
      BannerService.getActiveBanners("HERO_SLIDER").catch(() => muschioApi.getActiveBanners("HERO_SLIDER")),
      BannerService.getActiveBanners("CAMPAIGN_MID").catch(() => muschioApi.getActiveBanners("CAMPAIGN_MID")),
      BannerService.getActiveBanners("PROMO_STRIP").catch(() => muschioApi.getActiveBanners("PROMO_STRIP")),
      BannerService.getVisibleSections().catch(() => muschioApi.getHomepageSections()),
      prisma.product.findMany({
        where: { isPublished: true, isFeatured: true },
        include: {
          brand: true,
          scentFamily: true,
          variants: {
            include: { inventory: true },
            orderBy: { price: "asc" },
          },
          notes: { include: { note: true } },
          tags: { include: { tag: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 16,
      }).then((items) => items.map(storefrontProduct)).catch(() => muschioApi.getProducts({ limit: 16 })),
      CatalogService.getBrands().catch(() => muschioApi.getBrands()),
      prisma.collection.findMany({
        where: { isFeatured: true },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        include: {
          products: {
            where: { product: { isPublished: true } },
            orderBy: { displayOrder: "asc" },
            include: {
              product: {
                include: {
                  brand: true,
                  variants: {
                    include: { inventory: true },
                    orderBy: { price: "asc" },
                  },
                },
              },
            },
          },
        },
      }).catch(() => muschioApi.getCollections({ featured: true })),
      prisma.blogPost.findFirst({
        where: { isPublished: true },
        orderBy: { publishedAt: "desc" },
        include: { category: true },
      }).catch(() => muschioApi.getBlogPosts(1, 1).then((r: any) => (Array.isArray(r) ? r[0] : (r?.items ? r.items[0] : null)))),
      CatalogService.getScentProfiles().catch(() => muschioApi.getScentProfiles?.().catch(() => [])),
      SettingsService.getPublishedDesignConfig().catch(() => null),
    ]);
  } catch (err) {
    console.warn("In-process home fetch fell back to muschioApi:", err);
    [
      heroBanners,
      midCampaignBanners,
      promoStripBanners,
      liveSections,
      liveProducts,
      liveBrands,
      liveCollections,
      liveJournalPost,
      liveScentProfiles,
    ] = await Promise.all([
      muschioApi.getActiveBanners("HERO_SLIDER"),
      muschioApi.getActiveBanners("CAMPAIGN_MID"),
      muschioApi.getActiveBanners("PROMO_STRIP"),
      muschioApi.getHomepageSections(),
      muschioApi.getProducts({ limit: 16 }),
      muschioApi.getBrands(),
      muschioApi.getCollections({ featured: true }),
      muschioApi.getBlogPosts(1, 1).then((r: any) => (Array.isArray(r) ? r[0] : (r?.items ? r.items[0] : null))),
      muschioApi.getScentProfiles().catch(() => []),
    ]);
  }

  // Resolve active sections (respecting admin sortOrder and isVisible)
  let rawSections = liveSections && liveSections.length > 0 ? liveSections : null;
  if (!rawSections) {
    try {
      rawSections = await BannerService.getVisibleSections();
    } catch {
      rawSections = BannerService.DEFAULT_SECTIONS.filter((s) => s.isVisible);
    }
  }

  const visibleSections = [...(rawSections || [])]
    .filter((s: any) => s.isVisible !== false)
    .sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  // Ensure Discover Your Scent section is always active on homepage
  if (!visibleSections.some((s: any) => s.sectionType === "SCENT_PROFILES" || s.sectionType === "DISCOVER_SCENT" || s.sectionType === "NOTES_GRID")) {
    visibleSections.push({
      sectionType: "SCENT_PROFILES",
      sortOrder: 4.5,
      isVisible: true,
      titleEn: "Discover Your Scent",
      titleAr: "اكتشف عالمك العطري",
      eyebrowEn: "OLFACTORY LANDSCAPES",
      eyebrowAr: "المجموعات العطرية",
    });
    visibleSections.sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }

  // Resolve promotional offer banners (CAMPAIGN_MID) per device breakpoint
  const hasMidCampaignBanners = Array.isArray(midCampaignBanners) && midCampaignBanners.length > 0;
  const desktopOfferBanner = hasMidCampaignBanners
    ? midCampaignBanners.find((b: any) => b.showOnDesktop !== false) || null
    : DEFAULT_OFFER_BANNER;
  const mobileOfferBanner = hasMidCampaignBanners
    ? midCampaignBanners.find((b: any) => b.showOnMobile !== false) || null
    : DEFAULT_OFFER_BANNER;
  const promoStrip = promoStripBanners?.[0] || null;

  const toProductCardVariant = (variant: any) => ({
    id: variant.id ? String(variant.id) : undefined,
    sku: variant.sku,
    volume: variant.volume,
    volumeMl: variant.volumeMl ?? null,
    sizeLabelEn: variant.sizeLabelEn,
    sizeLabelAr: variant.sizeLabelAr,
    price: Number(variant.price ?? 0),
    compareAtPrice:
      variant.compareAtPrice === null || variant.compareAtPrice === undefined
        ? null
        : Number(variant.compareAtPrice),
    discountPrice:
      variant.discountPrice === null || variant.discountPrice === undefined
        ? null
        : Number(variant.discountPrice),
    stock:
      variant.stock ??
      variant.stockQuantity ??
      variant.availableQuantity ??
      (variant.inventory
        ? Math.max(
          0,
          (variant.inventory.sealedQuantity ?? 0) -
          (variant.inventory.reservedQuantity ?? 0),
        )
        : undefined),
    warehouse: variant.warehouse,
    isDefault: Boolean(variant.isDefault),
    isSampleVial: Boolean(variant.isSampleVial),
  });

  // Format live products
  const featuredProducts = (liveProducts || []).map((p: any) => {
    const v = p.variants?.find((variant: any) => !variant.isSampleVial) || p.variants?.[0];
    const price = Number(v?.price ?? p.price ?? 0);
    const compareAtPrice = v?.compareAtPrice !== null && v?.compareAtPrice !== undefined
      ? Number(v.compareAtPrice)
      : (p.compareAtPrice ? Number(p.compareAtPrice) : null);

    return {
      id: String(p.id || p._id || p.slug),
      _id: String(p.id || p._id || p.slug),
      slug: p.slug,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      brand: p.brand?.name || p.brand || "",
      concentration: (p.concentration || "").replaceAll("_", " "),
      price,
      compareAtPrice,
      image: p.images?.[0] || p.image || "/product-placeholder.svg",
      secondaryImage: p.images?.[1],
      images: p.images && p.images.length > 0 ? p.images : (p.image ? [p.image] : []),
      badge: p.brand?.type === "NICHE" ? "Haute Niche" : "Private Blend",
      variants: (p.variants || []).map(toProductCardVariant),
    };
  });

  // Filter deal products for promotional showcase
  const dealProducts = featuredProducts.filter(
    (p: any) => p.compareAtPrice && p.compareAtPrice > p.price,
  );

  const formattedCollections = (liveCollections || []).map((col: any) => ({
    id: col.id,
    nameEn: col.nameEn,
    nameAr: col.nameAr,
    slug: col.slug,
    descriptionEn: col.descriptionEn,
    descriptionAr: col.descriptionAr,
    products: (col.products || []).map((item: any) => {
      const p = item.product || item;
      const v = p.variants?.find((variant: any) => !variant.isSampleVial) || p.variants?.[0];
      return {
        slug: p.slug,
        nameEn: p.nameEn,
        nameAr: p.nameAr,
        brand: p.brand?.name || p.brand || "",
        concentration: (p.concentration || "").replaceAll("_", " "),
        price: Number(v?.price ?? p.price ?? 0),
        compareAtPrice:
          v?.compareAtPrice === null || v?.compareAtPrice === undefined
            ? null
            : Number(v.compareAtPrice),
        image: p.images?.[0] || p.image || "/product-placeholder.svg",
        secondaryImage: p.images?.[1],
        images: p.images && p.images.length > 0 ? p.images : (p.image ? [p.image] : []),
        badge: p.brand?.type === "NICHE" ? "Haute Niche" : "Private Blend",
        variants: (p.variants || []).map(toProductCardVariant),
      };
    }),
  }));

  const prestigeHouses = (liveBrands || []).slice(0, 5).map((b: any) => ({
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl || null,
  }));

  // ─── SECTION RENDERERS ──────────────────────────────────────

  const renderHeroBanner = () => {
    const slides =
      heroBanners && heroBanners.length > 0
        ? heroBanners
        : [
            {
              eyebrowEn: DEFAULT_HERO.eyebrowEn,
              eyebrowAr: DEFAULT_HERO.eyebrowAr,
              titleEn: `${DEFAULT_HERO.titleEn} | ${DEFAULT_HERO.titleEmEn}`,
              titleAr: `${DEFAULT_HERO.titleAr} | ${DEFAULT_HERO.titleEmAr}`,
              subtitleEn: DEFAULT_HERO.subtitleEn,
              subtitleAr: DEFAULT_HERO.subtitleAr,
              ctaTextEn: DEFAULT_HERO.ctaTextEn,
              ctaTextAr: DEFAULT_HERO.ctaTextAr,
              ctaUrl: DEFAULT_HERO.ctaUrl,
              secondaryCtaTextEn: DEFAULT_HERO.secondaryCtaTextEn,
              secondaryCtaTextAr: DEFAULT_HERO.secondaryCtaTextAr,
              secondaryCtaUrl: DEFAULT_HERO.secondaryCtaUrl,
              imageUrl: DEFAULT_HERO.imageUrl,
              overlayLabelEn: DEFAULT_HERO.overlayLabelEn,
              overlayLabelAr: DEFAULT_HERO.overlayLabelAr,
            },
          ];

    return <HeroBannerCarousel banners={slides} locale={locale} />;
  };

  const renderDiscoveryStrip = () => (
    <section key="DISCOVERY_STRIP" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {[
          ["/shop", c("Shop Fragrance", "تسوق العطور"), c("All Extraits", "جميع العطور")],
          ["/brands", c("The Houses", "دور العطور"), c("A–Z Directory", "دليل الدور")],
          ["/#discover-scent", c("Scent Profiles", "المجموعات العطرية"), c("12 Olfactory Families", "١٢ عائلة عطرية")],
          ["/discover/sets", c("Discovery Sets", "مجموعات العينات"), c("5 x 2ml Boxes", "صناديق ٥ عينات")],
        ].map(([href, title, subtitle]) => (
          <Link
            key={href}
            href={href!}
            className="border border-luxury-border bg-luxury-surface hover:border-luxury-muted hover:bg-luxury-surface2 p-5 sm:p-6 flex flex-col justify-between group h-32 transition-all duration-300 rounded-sm"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="eyebrow text-[10px]">{subtitle}</span>
              <ArrowUpRight size={14} className="text-luxury-muted group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </div>
            <span className="font-serif text-lg text-luxury-text font-medium group-hover:text-accent transition-colors">
              {title}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );

  const renderFeaturedProducts = (sec?: any) => {
    const rawTitleEn = sec?.titleEn && sec.titleEn !== "Curated Masterpieces" ? sec.titleEn : "Curated Picks";
    const rawTitleAr = sec?.titleAr && sec.titleAr !== "تحف عطرية مختارة" ? sec.titleAr : "مختارات موسكيو";
    return (
      <section key="FEATURED_PRODUCTS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
        <CollectionSlider
          eyebrow={c((sec?.config as any)?.eyebrowEn || "SIGNATURE SELECTION", (sec?.config as any)?.eyebrowAr || "المختارات المميزة")}
          title={c(rawTitleEn, rawTitleAr)}
          subtitle={c(
            sec?.subtitleEn || "Explore rare perfumes, pure oils, and private collections curated across the UAE.",
            sec?.subtitleAr || "استكشف خلاصات العطور العالمية والأدهان المعتقة المختارة بعناية.",
          )}
          viewAllHref="/shop"
          viewAllText={c("View All", "عرض الكل")}
          products={featuredProducts}
          collections={formattedCollections}
          locale={locale}
          enableTabs={true}
        />

        {(formattedCollections as Array<any>)
          .map((col: any, idx: number) => ({
            col,
            override: liveDesignConfig?.collectionOverrides?.[col.id] || null,
            idx,
          }))
          .filter((entry: { col: any; override: any }) => entry.col.products && entry.col.products.length > 0 && entry.override?.showOnHomepage !== false)
          .sort((a: { override: any; idx: number }, b: { override: any; idx: number }) => (a.override?.homepageOrder ?? a.idx) - (b.override?.homepageOrder ?? b.idx))
          .map((entry: { col: any; override: any }) => (
            <CollectionSlider
              key={entry.col.id}
              collectionId={entry.col.id}
              overrideConfig={entry.override}
              title={c(entry.col.nameEn, entry.col.nameAr || entry.col.nameEn)}
              subtitle={c(entry.col.descriptionEn || "", entry.col.descriptionAr || "")}
              viewAllHref={entry.override?.viewAllHref || `/shop?collection=${encodeURIComponent(entry.col.slug || entry.col.id)}`}
              viewAllText={c("View All", "عرض الكل")}
              products={entry.col.products}
              locale={locale}
              enableTabs={false}
            />
          ))}
      </section>
    );
  };

  const renderHousesGrid = (sec?: any) => (
    <section
      key="HOUSES_GRID"
      aria-labelledby="fragrance-houses-heading"
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10"
    >
      <div className="mb-6 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h2 id="fragrance-houses-heading" className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal leading-tight text-balance">
            {c(
              sec?.titleEn && sec.titleEn !== "Shop by Fragrance House"
                ? sec.titleEn
                : "Explore the Houses",
              sec?.titleAr && sec.titleAr !== "تسوق حسب الدار"
                ? sec.titleAr
                : "استكشف دور العطور",
            )}
          </h2>
        </div>
        <Link
          href="/brands"
          className="inline-flex min-h-10 w-fit shrink-0 items-center gap-2 border-b border-luxury-text pb-1.5 text-xs font-medium tracking-wide text-luxury-text transition-colors hover:text-accent hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          {c("View all brands", "عرض جميع العلامات التجارية")}
          <ArrowRight size={15} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
        </Link>
      </div>

      <ul
        aria-label={c("Fragrance houses", "دور العطور")}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
      >
        {prestigeHouses.map((house: any) => (
          <li key={house.slug} className="min-w-0">
            <BrandHouseCard
              slug={house.slug}
              name={house.name}
              logoUrl={house.logoUrl}
              ariaLabel={c(`Explore ${house.name}`, `اكتشف ${house.name}`)}
            />
          </li>
        ))}
      </ul>
    </section>
  );

  const renderScentProfiles = (sec?: any) => (
    <DiscoverScentSection
      key="DISCOVER_SCENT"
      locale={locale}
      profiles={liveScentProfiles}
      eyebrowEn={(sec?.config as any)?.eyebrowEn || sec?.eyebrowEn}
      eyebrowAr={(sec?.config as any)?.eyebrowAr || sec?.eyebrowAr}
      titleEn={sec?.titleEn}
      titleAr={sec?.titleAr}
      subtitleEn={sec?.subtitleEn}
      subtitleAr={sec?.subtitleAr}
    />
  );

  const renderCustomBannerCard = (banner: any, mode: "desktop" | "mobile") => {
    const mobileImgPos = banner.mobileImagePosition === "TOP" ? "TOP" : "BOTTOM";
    const desktopImgPos = banner.desktopImagePosition === "RIGHT" ? "RIGHT" : "LEFT";
    const bannerImg = mode === "mobile" ? banner.mobileImageUrl || banner.imageUrl : banner.imageUrl;
    const visibilityClass = mode === "desktop" ? "hidden lg:grid" : "grid lg:hidden";

    return (
      <div className={`${visibilityClass} grid-cols-1 lg:grid-cols-12 border border-luxury-border bg-luxury-surface overflow-hidden rounded-sm`}>
        <div
          className={`lg:col-span-7 relative min-h-[320px] lg:min-h-[460px] bg-luxury-surface2 ${
            mobileImgPos === "TOP" ? "order-1" : "order-2"
          } ${desktopImgPos === "LEFT" ? "lg:order-1" : "lg:order-2"}`}
        >
          <Image
            src={bannerImg}
            alt={c(banner.titleEn, banner.titleAr)}
            fill
            sizes={mode === "mobile" ? "100vw" : "60vw"}
            className="object-cover"
          />
          {(banner.overlayLabelEn || banner.overlayLabelAr) && (
            <div className="absolute top-4 start-4 bg-luxury-surface/95 px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-accent border border-luxury-border font-semibold shadow-sm">
              {c(banner.overlayLabelEn || "", banner.overlayLabelAr || "")}
            </div>
          )}
        </div>
        <div
          className={`lg:col-span-5 p-8 sm:p-12 lg:p-16 flex flex-col justify-center items-start space-y-5 ${
            mobileImgPos === "TOP" ? "order-2" : "order-1"
          } ${desktopImgPos === "LEFT" ? "lg:order-2" : "lg:order-1"}`}
        >
          <span className="eyebrow text-accent">
            {c(
              banner.eyebrowEn || "LIMITED PROMOTIONAL OFFER · EXCLUSIVE DEALS",
              banner.eyebrowAr || "عرض ترويجي حصري · صفقات خاصة",
            )}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl text-luxury-text font-normal leading-tight">
            {c(banner.titleEn, banner.titleAr)}
          </h2>
          {banner.subtitleEn && (
            <p className="text-xs sm:text-sm text-luxury-muted leading-relaxed max-w-md">
              {c(banner.subtitleEn, banner.subtitleAr || banner.subtitleEn)}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href={banner.ctaUrl || "/shop?deal=true"} className="editorial-button">
              <span>{c(banner.ctaTextEn || "Explore Privé Deals", banner.ctaTextAr || "استكشف العروض الحصرية")}</span>
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    );
  };

  const renderCustomBanner = () => {
    if (!desktopOfferBanner && !mobileOfferBanner && dealProducts.length === 0) {
      return null;
    }

    return (
    <section key="CUSTOM_BANNER" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      {/* Promotional Campaign & Offer Banner */}
      {desktopOfferBanner && renderCustomBannerCard(desktopOfferBanner, "desktop")}
      {mobileOfferBanner && renderCustomBannerCard(mobileOfferBanner, "mobile")}

      {/* Special Offers & Discounted Flacons Showcase (Unified CollectionSlider UI) */}
      {dealProducts.length > 0 && (
        <div className="mt-10">
          <CollectionSlider
            eyebrow={c("PRIVÉ REDUCTIONS", "عروض خاصة")}
            title={c("Featured Privé Reductions", "تخفيضات وعروض حصرية")}
            viewAllHref="/shop?deal=true"
            viewAllText={c("View All Deals", "عرض كل العروض")}
            products={dealProducts}
            locale={locale}
            enableTabs={false}
          />
        </div>
      )}
    </section>
    );
  };

  const renderDiscoverySets = (sec?: any) => (
    <section key="DISCOVERY_SETS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="grid grid-cols-1 md:grid-cols-12 border border-luxury-border bg-luxury-surface overflow-hidden rounded-sm">
        <div className="md:col-span-5 relative min-h-[340px] bg-luxury-surface2">
          <Image
            src={(sec?.config as any)?.imageUrl || photo("photo-1592945403244-b3fbafd7f539", 1000)}
            alt={c(sec?.titleEn || "Muschio 5x2ml Discovery Set", sec?.titleAr || "مجموعة عينات موسكيو")}
            fill
            sizes="(max-width: 768px) 100vw, 40vw"
            className="object-cover"
          />
        </div>
        <div className="md:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-center items-start space-y-5">
          <span className="eyebrow text-accent">
            {c((sec?.config as any)?.eyebrowEn || "CURATED SAMPLING · 5 X 2ML", (sec?.config as any)?.eyebrowAr || "مجموعة العينات المخصصة · ٥ × ٢ مل")}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl text-luxury-text font-normal leading-tight">
            {c(sec?.titleEn || "A Signature Scent Starts with Discovery.", sec?.titleAr || "عطرك المميز يبدأ بتجربة حقيقية.")}
          </h2>
          <p className="text-xs sm:text-sm text-luxury-muted leading-relaxed max-w-lg">
            {c(
              sec?.subtitleEn || "Build your personal box of 5 official maison discovery vials (2ml each). Experience each flacon across multiple days on your skin before acquiring a full bottle. Includes a redeemable voucher toward any full bottle.",
              sec?.subtitleAr || "صمّم صندوقك الخاص المكون من ٥ عينات رسمية (٢ مل لكل عينة). جرّب كل عطر على بشرتك لعدة أيام قبل اختيار زجاجتك الكاملة، مع قسيمة شرائية تُخصم بالكامل عند شراء أي زجاجة.",
            )}
          </p>
          <div className="pt-2">
            <Link href="/discover/sets" className="editorial-button">
              <span>{c("Build Discovery Set", "صمّم مجموعة العينات")}</span>
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );

  const renderJournalFeature = (sec?: any) => {
    const post = liveJournalPost;
    if (!post) return null;
    const postTitle = c(post.titleEn, post.titleAr);
    const postExcerpt = c(post.excerptEn || "", post.excerptAr || "");
    const postSlug = post.slug;
    const postCategory = post.category
      ? c(post.category.nameEn, post.category.nameAr)
      : c("EDITORIAL & ESSAYS", "المقالات والطقوس العطرية");
    const postImage = post.coverImageUrl || photo("photo-1594035910387-fea47794261f", 800);

    return (
      <section key="JOURNAL_FEATURE" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between pb-6 border-b border-luxury-border mb-8">
          <div>
            <span className="eyebrow mb-1">
              {c((sec?.config as any)?.eyebrowEn || "EDITORIAL & ESSAYS", (sec?.config as any)?.eyebrowAr || "المقالات والطقوس العطرية")}
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">
              {c(sec?.titleEn || "The Muschio Journal", sec?.titleAr || "مجلة موسكيو")}
            </h2>
          </div>
          <Link href="/journal" className="editorial-text-link">
            {c("Visit Journal", "تصفح المجلة")} ↗
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 border border-luxury-border bg-luxury-surface p-6 sm:p-10 lg:p-12 overflow-hidden rounded-sm">
          <div className="md:col-span-7 space-y-4 flex flex-col justify-center">
            <span className="eyebrow text-accent">{postCategory}</span>
            <h3 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal leading-snug">
              {postTitle}
            </h3>
            {postExcerpt && (
              <p className="text-xs sm:text-sm text-luxury-muted leading-relaxed">
                {postExcerpt}
              </p>
            )}
            <div className="pt-2">
              <Link
                href={`/journal/${postSlug}`}
                className="editorial-text-link"
              >
                {c("Read the Essay", "اقرأ المقال الكامل")} ↗
              </Link>
            </div>
          </div>
          <div className="md:col-span-5 relative min-h-[260px] bg-luxury-surface2 border border-luxury-border overflow-hidden rounded-sm">
            <Image
              src={postImage}
              alt={postTitle}
              fill
              sizes="(max-width: 768px) 100vw, 40vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>
    );
  };

  const renderTrustIndicators = (_sec?: any) => (
    <section key="TRUST_INDICATORS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 p-8 border border-luxury-border bg-luxury-surface text-center rounded-sm">
        <div className="flex flex-col items-center space-y-2 p-4">
          <ShieldCheck size={24} className="text-accent" />
          <h4 className="text-xs font-sans font-medium uppercase tracking-wider text-luxury-text">
            {c("100% Authentic Flacons", "عطور أصلية ومضمونة ١٠٠٪")}
          </h4>
          <p className="text-xs text-luxury-muted leading-relaxed">
            {c(
              "Sourced authoritatively and directly from master perfume houses and official brand ateliers.",
              "مستوردة مباشرة من دور العطور العالمية ومرخصة رسمياً بأعلى معايير الجودة.",
            )}
          </p>
        </div>
        <div className="flex flex-col items-center space-y-2 p-4 border-t sm:border-t-0 sm:border-s border-luxury-border">
          <Truck size={24} className="text-accent" />
          <h4 className="text-xs font-sans font-medium uppercase tracking-wider text-luxury-text">
            {c("UAE White-Glove Delivery", "شحن سريع لكافة إمارات الدولة")}
          </h4>
          <p className="text-xs text-luxury-muted leading-relaxed">
            {c(
              "Temperature-controlled express courier dispatch across all Emirates in the UAE.",
              "شحن مبرد وسريع لكافة إمارات الدولة لضمان سلامة وثبات العطور.",
            )}
          </p>
        </div>
        <div className="flex flex-col items-center space-y-2 p-4 border-t lg:border-t-0 lg:border-s border-luxury-border">
          <RotateCcw size={24} className="text-accent" />
          <h4 className="text-xs font-sans font-medium uppercase tracking-wider text-luxury-text">
            {c("Return Support", "دعم الإرجاع")}
          </h4>
          <p className="text-xs text-luxury-muted leading-relaxed">
            {c(
              "Submit a return request after delivery and our team will confirm the available next steps.",
              "قدّم طلب إرجاع بعد التوصيل وسيؤكد فريقنا الخطوات المتاحة.",
            )}
          </p>
        </div>
        <div className="flex flex-col items-center space-y-2 p-4 border-t sm:border-t-0 sm:border-s border-luxury-border">
          <Sparkles size={24} className="text-accent" />
          <h4 className="text-xs font-sans font-medium uppercase tracking-wider text-luxury-text">
            {c("Fragrance Concierge", "مستشار العطور الخاص")}
          </h4>
          <p className="text-xs text-luxury-muted leading-relaxed">
            {c(
              "Bespoke olfactory consultations via our AI Sommelier and private client advisory service.",
              "استشارات عطرية خاصة عبر مستشار العطور الذكي ومستشارينا المعتمدين.",
            )}
          </p>
        </div>
      </div>
    </section>
  );

  return (
    <div className="space-y-16 md:space-y-24 pb-16">
      {/* Top Promotional Announcement Strip if active */}
      {promoStrip && (
        <div className="bg-luxury-surface2/60 border-b border-luxury-border py-2 px-4 text-center">
          <Link
            href={promoStrip.ctaUrl || "/shop"}
            className="inline-flex items-center justify-center gap-2 text-xs font-sans text-luxury-text hover:text-accent transition-colors group"
          >
            <span className="shrink-0 whitespace-nowrap bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-sm">
              {c(promoStrip.eyebrowEn || "OFFER", promoStrip.eyebrowAr || "عرض")}
            </span>
            <span className="font-medium text-xs text-luxury-text group-hover:text-accent transition-colors">
              {c(promoStrip.titleEn, promoStrip.titleAr)}
            </span>
            <ArrowUpRight size={13} className="text-luxury-muted group-hover:text-accent shrink-0 rtl:-scale-x-100" />
          </Link>
        </div>
      )}

      {/* Dynamic Sections (rendered defensively in exact sortOrder from Neon DB) */}
      {visibleSections.map((sec: any, idx: number) => {
        try {
          let sectionNode: React.ReactNode = null;
          switch (sec.sectionType) {
            case "HERO_BANNER":
              sectionNode = renderHeroBanner();
              break;
            case "DISCOVERY_STRIP":
              sectionNode = renderDiscoveryStrip();
              break;
            case "FEATURED_PRODUCTS":
              sectionNode = renderFeaturedProducts(sec);
              break;
            case "HOUSES_GRID":
              sectionNode = renderHousesGrid(sec);
              break;
            case "SCENT_PROFILES":
            case "DISCOVER_SCENT":
              sectionNode = renderScentProfiles(sec);
              break;
            case "NOTES_GRID":
              sectionNode = renderScentProfiles();
              break;
            case "CUSTOM_BANNER":
              sectionNode = renderCustomBanner();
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
  );
}
