import "dotenv/config";
import { BannerSlot, HomepageSectionType } from "@prisma/client";
import { prisma } from "../src/prisma";
import { BannerService } from "../src/services/banner.service";
import { SettingsService } from "../src/services/settings.service";

/**
 * Local/dev-only homepage merchandising fixture.
 *
 * This script is intentionally separate from the destructive commerce seed. It
 * only creates the winter collection, assigns already-published products, and
 * publishes CMS records. It never uploads media or calls Cloudinary.
 */
async function main() {
  const mode = process.env.APP_ENV || process.env.VERCEL_ENV || "local";
  if (mode === "production" || mode === "preview") {
    throw new Error("Winter homepage fixture is limited to APP_ENV=local.");
  }
  if (process.env.MUSCHIO_HOMEPAGE_FIXTURE_CONFIRM !== "LOCAL_DEV_ONLY") {
    throw new Error(
      "Set MUSCHIO_HOMEPAGE_FIXTURE_CONFIRM=LOCAL_DEV_ONLY to confirm a local/dev database.",
    );
  }

  const imageUrls = [1, 2, 3, 4].map((index) => process.env[`MUSCHIO_WINTER_IMAGE_${index}`]?.trim() || "");
  if (imageUrls.some((url) => !url.startsWith("https://res.cloudinary.com/"))) {
    throw new Error(
      "Set MUSCHIO_WINTER_IMAGE_1 through MUSCHIO_WINTER_IMAGE_4 to existing Cloudinary HTTPS URLs. " +
        "Upload the artwork in Admin → Banners first; this fixture never performs external uploads.",
    );
  }

  const products = await prisma.product.findMany({
    where: { isPublished: true },
    orderBy: [{ isFeatured: "desc" }, { isNewArrival: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: 12,
    select: { id: true },
  });
  if (products.length === 0) {
    throw new Error("No published products are available for the winter collection.");
  }

  const collection = await prisma.collection.upsert({
    where: { slug: "winter-sillage-edit" },
    update: {
      nameEn: "Winter Sillage Edit",
      nameAr: "مختارات أثر الشتاء",
      descriptionEn: "Warm woods, amber and rich extraits selected for winter evenings.",
      descriptionAr: "أخشاب دافئة وعنبر وخلاصات غنية مختارة لأمسيات الشتاء.",
      heroImageUrl: imageUrls[0],
      isFeatured: true,
    },
    create: {
      slug: "winter-sillage-edit",
      nameEn: "Winter Sillage Edit",
      nameAr: "مختارات أثر الشتاء",
      descriptionEn: "Warm woods, amber and rich extraits selected for winter evenings.",
      descriptionAr: "أخشاب دافئة وعنبر وخلاصات غنية مختارة لأمسيات الشتاء.",
      heroImageUrl: imageUrls[0],
      isFeatured: true,
    },
  });

  await prisma.productCollection.deleteMany({ where: { collectionId: collection.id } });
  await prisma.productCollection.createMany({
    data: products.map((product, index) => ({
      collectionId: collection.id,
      productId: product.id,
      sortOrder: index,
    })),
    skipDuplicates: true,
  });

  const banners = [
    {
      slot: BannerSlot.HERO_SLIDER,
      titleEn: "Winter, bottled in warmth",
      titleAr: "دفء الشتاء في زجاجة",
      subtitleEn: "Discover amber, oud and deep extrait compositions for the season.",
      subtitleAr: "اكتشف تركيبات العنبر والعود والخلاصات الغنية لهذا الموسم.",
      ctaTextEn: "Shop the winter edit",
      ctaTextAr: "تسوق مختارات الشتاء",
      ctaUrl: "/collections/winter-sillage-edit",
      imageUrl: imageUrls[0],
      sortOrder: 0,
    },
    {
      slot: BannerSlot.HERO_SLIDER,
      titleEn: "A richer evening ritual",
      titleAr: "طقس مسائي أكثر دفئاً",
      subtitleEn: "Layer polished woods and resinous notes for cooler nights.",
      subtitleAr: "نسّق الأخشاب الراقية والنفحات الراتنجية لليالي الباردة.",
      ctaTextEn: "Explore fragrances",
      ctaTextAr: "استكشف العطور",
      ctaUrl: "/shop",
      imageUrl: imageUrls[1],
      sortOrder: 1,
    },
    {
      slot: BannerSlot.CAMPAIGN_MID,
      titleEn: "The winter Sillage Edit",
      titleAr: "مختارات أثر الشتاء",
      subtitleEn: "A considered selection of lasting woods, amber and spice.",
      subtitleAr: "اختيارات مدروسة من الأخشاب والعنبر والتوابل ذات الثبات الممتد.",
      ctaTextEn: "View collection",
      ctaTextAr: "عرض المجموعة",
      ctaUrl: "/collections/winter-sillage-edit",
      imageUrl: imageUrls[2],
      sortOrder: 0,
    },
    {
      slot: BannerSlot.PROMO_STRIP,
      titleEn: "Find a signature for cooler nights",
      titleAr: "اعثر على عطرك المميز لليالي الباردة",
      ctaTextEn: "Shop now",
      ctaTextAr: "تسوق الآن",
      ctaUrl: "/collections/winter-sillage-edit",
      imageUrl: imageUrls[3],
      sortOrder: 0,
    },
  ] as const;

  for (const banner of banners) {
    const existing = await prisma.banner.findFirst({
      where: { slot: banner.slot, titleEn: banner.titleEn },
      select: { id: true },
    });
    if (existing) {
      await BannerService.updateBanner(existing.id, { ...banner, isActive: true });
    } else {
      await BannerService.createBanner({ ...banner, isActive: true });
    }
  }

  const sections = [
    {
      sectionType: HomepageSectionType.HERO_BANNER,
      titleEn: "Winter Campaign",
      titleAr: "حملة الشتاء",
      sortOrder: 0,
      config: { autoplay: true, intervalMs: 6000, carouselMode: "PEEK_CARDS" },
    },
    {
      sectionType: HomepageSectionType.FEATURED_PRODUCTS,
      titleEn: "Winter Sillage Edit",
      titleAr: "مختارات أثر الشتاء",
      subtitleEn: "Warm woods, amber and extrait fragrances for the season.",
      subtitleAr: "عطور الأخشاب الدافئة والعنبر والخلاصات لهذا الموسم.",
      sortOrder: 1,
      config: { maxItems: 1, ctaTextEn: "View all collections", ctaTextAr: "عرض جميع المجموعات", ctaUrl: "/collections" },
    },
    {
      sectionType: HomepageSectionType.CUSTOM_BANNER,
      titleEn: "Seasonal notes, selected with intent",
      titleAr: "نفحات موسمية مختارة بعناية",
      subtitleEn: "Explore the winter edit through lasting woods and amber.",
      subtitleAr: "استكشف مختارات الشتاء عبر الأخشاب والعنبر ذي الثبات الممتد.",
      sortOrder: 2,
      config: {},
    },
    {
      sectionType: HomepageSectionType.TRUST_INDICATORS,
      titleEn: "A considered fragrance service",
      titleAr: "خدمة عطرية مدروسة",
      sortOrder: 3,
      config: {
        items: [
          { titleEn: "Authentic fragrances", titleAr: "عطور أصلية", descriptionEn: "Selected from the Muschio catalogue.", descriptionAr: "مختارة من كتالوج موسكيو." },
          { titleEn: "GCC shipping", titleAr: "شحن خليجي", descriptionEn: "Delivery options shown at checkout.", descriptionAr: "تظهر خيارات التوصيل عند الدفع." },
          { titleEn: "Gift-ready service", titleAr: "خدمة هدايا", descriptionEn: "A considered finish for every occasion.", descriptionAr: "لمسة مدروسة لكل مناسبة." },
        ],
      },
    },
  ] as const;

  for (const section of sections) {
    await BannerService.upsertSection({ ...section, isVisible: true });
  }

  await SettingsService.saveHomepageCollectionsConfig({
    isConfigured: true,
    showTabsBar: false,
    showAllTab: false,
    tabs: [{ collectionId: collection.id, isVisible: true }],
    sections: [{ collectionId: collection.id, isVisible: true }],
  });

  console.log(`Winter homepage fixture applied locally: ${collection.slug} with ${products.length} products and ${banners.length} banners.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
