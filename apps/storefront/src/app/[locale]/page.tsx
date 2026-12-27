import React from "react";
import Image from "next/image";
import { Link } from "../../navigation";
import { ArrowUpRight, ShieldCheck, Truck, RotateCcw, Sparkles } from "lucide-react";
import { BrandHouseCarousel } from "../../components/BrandHouseCarousel";
import { CollectionSlider } from "../../components/collection-slider";
import { DiscoverScentSection } from "../../components/discover-scent-section";
import { HeroBannerCarousel } from "../../components/hero-banner-carousel";
import { PromoStripBanner } from "../../components/PromoStripBanner";
import { customerCopy } from "../../lib/customer-copy";
import { BannerService, CatalogService, DiscoverySetService, SettingsService, storefrontProduct, prisma } from "@muschio/api";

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
  let heroBanners: any[] | null = null;
  let midCampaignBanners: any[] | null = null;
  let promoStripBanners: any[] | null = null;
  let liveSections: any[] | null = null;
  let liveProducts: any[] | null = null;
  let liveBrands: any[] | null = null;
  let liveCollections: any[] | null = null;
  let liveJournalPost: any = null;
  let liveScentProfiles: any[] | null = null;
  let liveDesignConfig: any = null;
  let discoveryOffer: Awaited<ReturnType<typeof DiscoverySetService.getDiscoverySetOffer>> | null = null;
  let sectionsUnavailable = false;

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
      discoveryOffer,
    ] = await Promise.all([
      BannerService.getActiveBanners("HERO_SLIDER").catch(() => null),
      BannerService.getActiveBanners("CAMPAIGN_MID").catch(() => null),
      BannerService.getActiveBanners("PROMO_STRIP").catch(() => null),
      BannerService.getVisibleSections().catch((err) => {
        console.error("[Muschio Storefront] Failed to read homepage sections:", err);
        sectionsUnavailable = true;
        return null;
      }),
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
      }).then((items) => items.map(storefrontProduct)).catch(() => null),
      CatalogService.getBrands().catch(() => null),
      prisma.collection.findMany({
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
      }).catch(() => null),
      prisma.blogPost.findFirst({
        where: { isPublished: true },
        orderBy: { publishedAt: "desc" },
        include: { category: true },
      }).catch(() => null),
      CatalogService.getScentProfiles().catch(() => null),
      SettingsService.getPublishedDesignConfig().catch(() => null),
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

  const heroConfig = homepageSections.find((section: any) => section.sectionType === "HERO_BANNER")?.config || {};

  // Resolve promotional offer banners (CAMPAIGN_MID) — never substitute hardcoded fallback banners
  const midBannerSlides = Array.isArray(midCampaignBanners) ? midCampaignBanners : [];
  const hasVisibleMidBanner = midBannerSlides.some(
    (b: any) => b.showOnDesktop !== false || b.showOnMobile !== false,
  );
  const promoStrip = Array.isArray(promoStripBanners) && promoStripBanners.length > 0 ? promoStripBanners[0] : null;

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
    isFeatured: Boolean(col.isFeatured),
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

  const availableHouses = (Array.isArray(liveBrands) ? liveBrands : [])
    .filter((b: any) => (b?._count?.products ?? b?.productCount ?? 0) > 0)
    .map((b: any) => ({
      name: b.name,
      slug: b.slug,
      logoUrl: b.logoUrl || null,
    }));

  const featuredProfileCount = (Array.isArray(liveScentProfiles) ? liveScentProfiles : []).filter(
    (p: any) => p?.isFeatured !== false,
  ).length;

  // ─── SECTION RENDERERS ──────────────────────────────────────

  const renderHeroBanner = () => {
    if (!heroBanners?.length) return null;
    return (
      <HeroBannerCarousel
        banners={heroBanners}
        locale={locale}
        isPrimaryHero={false}
        autoplay={heroConfig.autoplay !== false}
        intervalMs={heroConfig.intervalMs}
        carouselMode={heroConfig.carouselMode || "PEEK_CARDS"}
      />
    );
  };

  const renderDiscoveryStrip = () => {
    const items: Array<[string, string, string]> = [];
    if (featuredProducts.length > 0) {
      items.push(["/shop", c("Shop", "تسوق العطور"), c("Catalog", "الكتالوج")]);
    }
    if (availableHouses.length > 0) {
      items.push(["/brands", c("Brands", "دور العطور"), c("A–Z Directory", "دليل الدور")]);
    }
    if (featuredProfileCount > 0) {
      items.push(["/#discover-scent", c("Scent Profiles", "المجموعات العطرية"), c("Browse", "تصفح")]);
    }
    if (discoveryOffer?.available) {
      items.push(["/discover/sets", c("Discovery Sets", "مجموعات العينات"), c("Available", "متوفر")]);
    }
    if (items.length === 0) return null;

    return (
      <section key="DISCOVERY_STRIP" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {items.map(([href, title, subtitle]) => (
            <Link
              key={href}
              href={href}
              className="rounded-xl border border-luxury-border/70 bg-luxury-surface2/45 hover:border-luxury-borderBold hover:bg-luxury-surface hover:shadow-luxury hover:-translate-y-0.5 p-4 sm:p-5 flex flex-col justify-between group min-h-[96px] sm:min-h-[116px] transition-all duration-300"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="eyebrow text-[10px]">{subtitle}</span>
                <ArrowUpRight size={14} className="text-luxury-muted group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all rtl:-scale-x-100" />
              </div>
              <span className="font-serif text-base sm:text-lg text-luxury-text font-medium group-hover:text-accent transition-colors">
                {title}
              </span>
            </Link>
          ))}
        </div>
      </section>
    );
  };

  const renderFeaturedProducts = (sec?: any) => {
    const rawTitleEn = sec?.titleEn && sec.titleEn !== "Curated Masterpieces" ? sec.titleEn : "Curated Picks";
    const rawTitleAr = sec?.titleAr && sec.titleAr !== "تحف عطرية مختارة" ? sec.titleAr : "مختارات موسكيو";

    const homepageColConfig = liveDesignConfig?.homepageCollections;
    const isManualHomepage = Boolean(homepageColConfig?.isConfigured);
    const collectionsById = new Map<string, any>(
      (formattedCollections as Array<any>).map((col: any) => [col.id, col]),
    );

    const tabCollections = isManualHomepage
      ? (homepageColConfig.tabs || [])
          .filter((item: any) => item.isVisible !== false)
          .map((item: any) => collectionsById.get(item.collectionId))
          .filter((col: any) => col && col.products && col.products.length > 0)
      : (formattedCollections as Array<any>).filter((col: any) => col.isFeatured);

    const sectionEntries = isManualHomepage
      ? (homepageColConfig.sections || [])
          .filter((item: any) => item.isVisible !== false)
          .map((item: any) => ({
            col: collectionsById.get(item.collectionId),
            override: liveDesignConfig?.collectionOverrides?.[item.collectionId] || null,
          }))
          .filter((entry: { col: any }) => entry.col && entry.col.products && entry.col.products.length > 0)
      : (formattedCollections as Array<any>)
          .map((col: any, idx: number) => ({
            col,
            override: liveDesignConfig?.collectionOverrides?.[col.id] || null,
            idx,
          }))
          .filter(
            (entry: { col: any; override: any }) =>
              entry.col.isFeatured &&
              entry.col.products &&
              entry.col.products.length > 0 &&
              entry.override?.showOnHomepage !== false,
          )
          .sort(
            (a: { override: any; idx: number }, b: { override: any; idx: number }) =>
              (a.override?.homepageOrder ?? a.idx) - (b.override?.homepageOrder ?? b.idx),
          );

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
          collections={tabCollections}
          locale={locale}
          enableTabs={isManualHomepage ? homepageColConfig.showTabsBar !== false : true}
          showAllTab={isManualHomepage ? homepageColConfig.showAllTab !== false : true}
          disableAutoTabs={isManualHomepage}
        />

        {sectionEntries.map((entry: { col: any; override: any }) => (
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

  const renderHouses = (sec: any) => {
    const curatedSlugs = Array.isArray(sec.config?.brandSlugs) ? sec.config.brandSlugs : [];
    const curatedHouses = curatedSlugs
      .map((slug: string) => availableHouses.find((house: { slug: string }) => house.slug === slug))
      .filter(Boolean);
    const allHouses = curatedSlugs.length > 0 ? curatedHouses : availableHouses;
    if (allHouses.length === 0) return null;

    return (
      <BrandHouseCarousel
        houses={allHouses}
        locale={locale}
        intervalMs={sec.config?.intervalMs}
        showViewAll={sec.config?.showViewAll !== false}
        cardSize={sec.config?.cardSize}
        cardStyle={sec.config?.cardStyle}
        title={c(
          sec.titleEn || "Explore the Houses",
          sec.titleAr || "استكشف دور العطور",
        )}
      />
    );
  };

  const renderScentProfiles = (sec?: any) => {
    if (!Array.isArray(liveScentProfiles) || liveScentProfiles.length === 0) return null;
    return (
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
  };

  const renderCustomBanner = () => {
    if (!hasVisibleMidBanner && dealProducts.length === 0) {
      return null;
    }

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
      <section
        key="CUSTOM_BANNER"
        className={widthClass}
      >
        {/* Promotional Campaign & Offer Banner (sliding & finger-swipable when multiple) */}
        {hasVisibleMidBanner && (
          <HeroBannerCarousel
            banners={midBannerSlides}
            locale={locale}
            isPrimaryHero={false}
            autoplay={true}
            intervalMs={6000}
            defaultCtaEn="Explore Privé Deals"
            defaultCtaAr="استكشف العروض الحصرية"
            defaultCtaUrl="/shop?deal=true"
            fallbackEyebrowEn="LIMITED PROMOTIONAL OFFER · EXCLUSIVE DEALS"
            fallbackEyebrowAr="عرض ترويجي حصري · صفقات خاصة"
            sectionClassName="w-full"
          />
        )}

        {/* Special Offers & Discounted Flacons Showcase (Unified CollectionSlider UI) */}
        {dealProducts.length > 0 && (
          <div className={isFullWidth ? "max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 mt-10" : "mt-10"}>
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

  const renderDiscoverySets = (sec?: any) => {
    if (!discoveryOffer?.available || !discoveryOffer.product || !discoveryOffer.variant) {
      return null;
    }
    const imageUrl = (sec?.config as any)?.imageUrl || discoveryOffer.product.images[0] || null;
    const titleEn = sec?.titleEn || discoveryOffer.product.nameEn;
    const titleAr = sec?.titleAr || discoveryOffer.product.nameAr;
    const descriptionEn = sec?.subtitleEn || discoveryOffer.product.descriptionEn;
    const descriptionAr = sec?.subtitleAr || discoveryOffer.product.descriptionAr;
    const eyebrowEn = (sec?.config as any)?.eyebrowEn || "";
    const eyebrowAr = (sec?.config as any)?.eyebrowAr || "";
    const voucherNote = discoveryOffer.voucher?.active
      ? c(
          discoveryOffer.voucher.descriptionEn || `Includes ${discoveryOffer.voucher.value} ${discoveryOffer.voucher.currency} voucher.`,
          discoveryOffer.voucher.descriptionAr || `تشمل قسيمة بقيمة ${discoveryOffer.voucher.value} ${discoveryOffer.voucher.currency}.`,
        )
      : null;

    return (
      <section key="DISCOVERY_SETS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 md:grid-cols-12 bg-luxury-surface2/45 overflow-hidden rounded-2xl">
          {imageUrl && (
            <div className="md:col-span-5 relative min-h-[260px] sm:min-h-[340px] bg-luxury-surface2">
              <Image
                src={imageUrl}
                alt={c(titleEn, titleAr)}
                fill
                sizes="(max-width: 768px) 100vw, 40vw"
                className="object-cover"
              />
            </div>
          )}
          <div className={`${imageUrl ? "md:col-span-7" : "md:col-span-12"} p-6 sm:p-10 lg:p-16 flex flex-col justify-center items-start space-y-4 sm:space-y-5`}>
            {(eyebrowEn || eyebrowAr) && (
              <span className="eyebrow text-accent">
                {c(eyebrowEn, eyebrowAr)}
              </span>
            )}
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl text-luxury-text font-normal leading-tight">
              {c(titleEn, titleAr)}
            </h2>
            {(descriptionEn || descriptionAr) && (
              <p className="text-xs sm:text-sm text-luxury-muted leading-relaxed max-w-lg">
                {c(descriptionEn, descriptionAr)}
              </p>
            )}
            {voucherNote && (
              <p className="text-xs text-accent font-medium">{voucherNote}</p>
            )}
            <div className="pt-1 sm:pt-2">
              <Link href="/discover/sets" className="editorial-button">
                <span>{c("Build Discovery Set", "صمّم مجموعة العينات")}</span>
                <ArrowUpRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderJournalFeature = (sec?: any) => {
    const post = liveJournalPost;
    if (!post) return null;
    const postTitle = c(post.titleEn, post.titleAr);
    const postExcerpt = c(post.excerptEn || "", post.excerptAr || "");
    const postSlug = post.slug;
    const postCategory = post.category
      ? c(post.category.nameEn, post.category.nameAr)
      : c("Journal", "المجلة");
    const postImage = post.coverImageUrl || null;

    return (
      <section key="JOURNAL_FEATURE" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between pb-5 border-b border-luxury-border/70 mb-6 sm:mb-8">
          <div>
            <span className="eyebrow mb-1">
              {c((sec?.config as any)?.eyebrowEn || "JOURNAL", (sec?.config as any)?.eyebrowAr || "المجلة")}
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">
              {c(sec?.titleEn || "The Muschio Journal", sec?.titleAr || "مجلة موسكيو")}
            </h2>
          </div>
          <Link href="/journal" className="editorial-text-link">
            {c("Visit Journal", "تصفح المجلة")} <ArrowUpRight size={14} className="rtl:-scale-x-100" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 bg-luxury-surface2/40 p-5 sm:p-10 lg:p-12 overflow-hidden rounded-2xl">
          <div className={`${postImage ? "md:col-span-7" : "md:col-span-12"} space-y-4 flex flex-col justify-center`}>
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
                {c("Read the Essay", "اقرأ المقال الكامل")} <ArrowUpRight size={14} className="rtl:-scale-x-100" />
              </Link>
            </div>
          </div>
          {postImage && (
            <div className="md:col-span-5 relative min-h-[240px] sm:min-h-[260px] bg-luxury-surface2 overflow-hidden rounded-xl">
              <Image
                src={postImage}
                alt={postTitle}
                fill
                sizes="(max-width: 768px) 100vw, 40vw"
                className="object-cover"
              />
            </div>
          )}
        </div>
      </section>
    );
  };

  const renderTrustIndicators = (sec?: any) => {
    const items = Array.isArray(sec?.config?.items)
      ? sec.config.items.filter((item: any) => item && (item.titleEn || item.titleAr))
      : [];
    if (items.length === 0) return null;

    const icons = [ShieldCheck, Truck, RotateCcw, Sparkles];
    return (
      <section key="TRUST_INDICATORS" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 p-6 sm:p-8 bg-luxury-surface2/45 text-center rounded-2xl">
          {items.slice(0, 4).map((item: any, idx: number) => {
            const Icon = icons[idx % icons.length] || ShieldCheck;
            return (
              <div
                key={idx}
                className={`flex flex-col items-center space-y-2 p-3 sm:p-4 ${idx > 0 ? "border-t sm:border-t-0 sm:border-s border-luxury-border/60" : ""}`}
              >
                <Icon size={22} className="text-accent" />
                <h4 className="text-xs font-sans font-medium uppercase tracking-wider text-luxury-text">
                  {c(item.titleEn || item.titleAr, item.titleAr || item.titleEn)}
                </h4>
                {(item.descriptionEn || item.descriptionAr) && (
                  <p className="text-xs text-luxury-muted leading-relaxed">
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
              sectionNode = renderHeroBanner();
              break;
            case "DISCOVERY_STRIP":
              sectionNode = renderDiscoveryStrip();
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
    </div>
  );
}
