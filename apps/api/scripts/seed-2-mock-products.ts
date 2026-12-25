/**
 * Clearly labeled, idempotent, easily removable script that inserts 2 local preview
 * mock products into the currently configured database.
 *
 * Usage:
 *   pnpm --filter @muschio/api exec tsx scripts/seed-2-mock-products.ts
 *   pnpm --filter @muschio/api exec tsx scripts/seed-2-mock-products.ts --cleanup
 */

import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

// Load apps/api/.env.local if present so local overrides apply cleanly
const envLocalPath = path.resolve(__dirname, "../.env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const prisma = new PrismaClient({ log: [] });
const cleanup = process.argv.includes("--cleanup");

const MOCK_BRAND_SLUG = "mock-preview-house";
const MOCK_FAMILY_SLUG = "mock-woody-amber";
const MOCK_PRODUCT_SLUGS = [
  "mock-oud-royal-preview",
  "mock-amber-vetiver-preview",
];

async function runCleanup() {
  const deletedProducts = await prisma.product.deleteMany({
    where: { slug: { in: MOCK_PRODUCT_SLUGS } },
  });
  const deletedBrand = await prisma.brand.deleteMany({
    where: { slug: MOCK_BRAND_SLUG },
  });
  const deletedFamily = await prisma.scentFamily.deleteMany({
    where: { slug: MOCK_FAMILY_SLUG },
  });
  console.log("MOCK_CLEANUP_DONE", {
    products: deletedProducts.count,
    brands: deletedBrand.count,
    families: deletedFamily.count,
  });
}

async function runSeed() {
  const brand = await prisma.brand.upsert({
    where: { slug: MOCK_BRAND_SLUG },
    create: {
      name: "Muschio Preview House (MOCK)",
      slug: MOCK_BRAND_SLUG,
      type: "NICHE",
      countryOfOrigin: "UAE",
      descriptionEn: "Temporary mock brand for local preview verification only.",
      descriptionAr: "دار تجريبية مؤقتة للمعاينة المحلية فقط.",
      isFeatured: true,
    },
    update: {},
  });

  const family = await prisma.scentFamily.upsert({
    where: { slug: MOCK_FAMILY_SLUG },
    create: {
      nameEn: "Woody Amber (MOCK)",
      nameAr: "عنبر خشبي (تجريبي)",
      slug: MOCK_FAMILY_SLUG,
      descriptionEn: "Temporary mock scent family for local preview.",
      descriptionAr: "عائلة عطرية تجريبية مؤقتة للمعاينة المحلية.",
    },
    update: {},
  });

  const mockProducts = [
    {
      slug: "mock-oud-royal-preview",
      nameEn: "[MOCK] Oud Royal Extrait",
      nameAr: "[تجريبي] عود رويال إكستريت",
      descriptionEn:
        "Temporary mock fragrance record for local storefront preview and testing only. Do not use for production.",
      descriptionAr:
        "منتج تجريبي مؤقت للمعاينة والاختبار المحلي فقط. لا يُستخدم في الإنتاج.",
      concentration: "EXTRAIT_DE_PARFUM" as const,
      gender: "UNISEX" as const,
      sku: "MOCK-OUD-100",
      volume: "100ml",
      volumeMl: 100,
      sizeLabelEn: "100ml Bottle",
      sizeLabelAr: "زجاجة ١٠٠ مل",
      price: 450,
      compareAtPrice: null,
      stock: 10,
    },
    {
      slug: "mock-amber-vetiver-preview",
      nameEn: "[MOCK] Amber Vetiver Eau de Parfum",
      nameAr: "[تجريبي] عنبر فيتيفر أو دو بارفان",
      descriptionEn:
        "Temporary mock fragrance record for local storefront preview and testing only. Do not use for production.",
      descriptionAr:
        "منتج تجريبي مؤقت للمعاينة والاختبار المحلي فقط. لا يُستخدم في الإنتاج.",
      concentration: "EAU_DE_PARFUM" as const,
      gender: "UNISEX" as const,
      sku: "MOCK-AMB-50",
      volume: "50ml",
      volumeMl: 50,
      sizeLabelEn: "50ml Bottle",
      sizeLabelAr: "زجاجة ٥٠ مل",
      price: 320,
      compareAtPrice: null,
      stock: 12,
    },
  ];

  for (const item of mockProducts) {
    const existing = await prisma.product.findUnique({
      where: { slug: item.slug },
      include: { variants: true },
    });

    if (existing) {
      console.log("ALREADY_EXISTS:", item.slug);
      continue;
    }

    const created = await prisma.product.create({
      data: {
        slug: item.slug,
        nameEn: item.nameEn,
        nameAr: item.nameAr,
        descriptionEn: item.descriptionEn,
        descriptionAr: item.descriptionAr,
        brandId: brand.id,
        scentFamilyId: family.id,
        concentration: item.concentration,
        gender: item.gender,
        images: ["/product-placeholder.svg"],
        isPublished: true,
        isFeatured: true,
        isNewArrival: true,
        variants: {
          create: [
            {
              sku: item.sku,
              volume: item.volume,
              volumeMl: item.volumeMl,
              sizeLabelEn: item.sizeLabelEn,
              sizeLabelAr: item.sizeLabelAr,
              price: item.price,
              compareAtPrice: item.compareAtPrice,
              isDefault: true,
              isSampleVial: false,
              warehouse: "DXB-MAIN",
              inventory: {
                create: {
                  sealedQuantity: item.stock,
                  testerQuantity: 0,
                  reservedQuantity: 0,
                },
              },
            },
          ],
        },
      },
      include: { variants: { include: { inventory: true } } },
    });
    console.log("CREATED_MOCK_PRODUCT:", {
      id: created.id,
      slug: created.slug,
      sku: created.variants[0]?.sku,
      price: Number(created.variants[0]?.price),
      stock: created.variants[0]?.inventory?.sealedQuantity,
    });
  }

  // Ensure homepage shows the two real catalog sections (no fake banners/offers)
  await prisma.homepageSection.upsert({
    where: { sectionType: "FEATURED_PRODUCTS" },
    create: {
      sectionType: "FEATURED_PRODUCTS",
      titleEn: "Featured Fragrances",
      titleAr: "العطور المميزة",
      sortOrder: 0,
      isVisible: true,
      config: {},
    },
    update: {},
  });
  await prisma.homepageSection.upsert({
    where: { sectionType: "HOUSES_GRID" },
    create: {
      sectionType: "HOUSES_GRID",
      titleEn: "Brands",
      titleAr: "دور العطور",
      sortOrder: 1,
      isVisible: true,
      config: {},
    },
    update: {},
  });

  const [productCount, brandCount, sectionCount] = await Promise.all([
    prisma.product.count({ where: { isPublished: true } }),
    prisma.brand.count(),
    prisma.homepageSection.count(),
  ]);
  console.log("LOCAL_PREVIEW_COUNTS:", { productCount, brandCount, sectionCount });
}

(async () => {
  try {
    if (cleanup) await runCleanup();
    else await runSeed();
  } finally {
    await prisma.$disconnect();
  }
})().catch((err) => {
  console.error("MOCK_SEED_ERROR:", err?.message || err);
  process.exit(1);
});
