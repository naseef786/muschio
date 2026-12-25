/**
 * Creates a temporary local SUPER_ADMIN user (random password printed once)
 * and minimal clearly-labeled preview CMS records so all 9 homepage sections
 * can be added, configured, and published through the Admin UI.
 *
 * Usage:
 *   pnpm --filter @muschio/api exec tsx scripts/setup-local-preview-admin-and-cms.ts
 *   pnpm --filter @muschio/api exec tsx scripts/setup-local-preview-admin-and-cms.ts --cleanup
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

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

const TEMP_ADMIN_EMAIL = "local-preview-admin@muschio.local";
const MOCK_BLOG_SLUG = "mock-preview-journal-entry";
const MOCK_PROFILE_SLUGS = ["mock-oud", "mock-amber", "mock-fresh"];
const MOCK_BANNER_IDS = ["mock-hero-banner-1", "mock-mid-banner-1"];
const MOCK_DISCOVERY_SLUG = "discovery-set-5x2ml";
const MOCK_SAMPLE_PREFIX = "MOCK-VIAL-";

async function runCleanup() {
  await prisma.adminUser.deleteMany({ where: { email: TEMP_ADMIN_EMAIL } });
  await prisma.banner.deleteMany({ where: { id: { in: MOCK_BANNER_IDS } } });
  await prisma.blogPost.deleteMany({ where: { slug: MOCK_BLOG_SLUG } });
  await prisma.scentProfile.deleteMany({ where: { slug: { in: MOCK_PROFILE_SLUGS } } });
  await prisma.productVariant.deleteMany({ where: { sku: { startsWith: MOCK_SAMPLE_PREFIX } } });
  await prisma.product.deleteMany({ where: { slug: MOCK_DISCOVERY_SLUG } });
  console.log("TEMP_PREVIEW_CMS_CLEANUP_DONE");
}

async function runSetup() {
  // 1. Temporary SUPER_ADMIN account with random runtime password (never committed)
  const tempPassword = `Tmp!${crypto.randomBytes(9).toString("base64url")}`;
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  await prisma.adminUser.upsert({
    where: { email: TEMP_ADMIN_EMAIL },
    create: {
      email: TEMP_ADMIN_EMAIL,
      name: "Local Preview Admin (TEMP)",
      passwordHash,
      role: "SUPER_ADMIN",
      isActive: true,
    },
    update: { passwordHash, isActive: true },
  });

  // 2. Minimal preview Banners (no MUSCHIO20, no fake discounts or delivery claims)
  await prisma.banner.upsert({
    where: { id: "mock-hero-banner-1" },
    create: {
      id: "mock-hero-banner-1",
      slot: "HERO_SLIDER",
      eyebrowEn: "LOCAL PREVIEW",
      eyebrowAr: "معاينة محلية",
      titleEn: "Preview Hero Banner",
      titleAr: "لافتة رئيسية تجريبية",
      subtitleEn: "Editable from Admin > Banners. Replace with approved campaign copy and imagery before launch.",
      subtitleAr: "قابلة للتعديل من لوحة التحكم. استبدلها بمحتوى معتمد قبل الإطلاق.",
      ctaTextEn: "Shop",
      ctaTextAr: "تسوق",
      ctaUrl: "/shop",
      imageUrl: "/product-placeholder.svg",
      sortOrder: 0,
      isActive: true,
    },
    update: {},
  });

  await prisma.banner.upsert({
    where: { id: "mock-mid-banner-1" },
    create: {
      id: "mock-mid-banner-1",
      slot: "CAMPAIGN_MID",
      eyebrowEn: "PREVIEW CAMPAIGN",
      eyebrowAr: "حملة تجريبية",
      titleEn: "Preview Feature Banner",
      titleAr: "لافتة ترويجية تجريبية",
      subtitleEn: "Managed in Admin > Banners with no hardcoded fallback offers.",
      subtitleAr: "تُدار من لوحة التحكم بدون عروض افتراضية.",
      ctaTextEn: "Explore",
      ctaTextAr: "استكشف",
      ctaUrl: "/shop",
      imageUrl: "/product-placeholder.svg",
      sortOrder: 0,
      isActive: true,
    },
    update: {},
  });

  // 3. Minimal preview Scent Profiles (3 featured profiles)
  const profiles = [
    { slug: "mock-oud", nameEn: "Oud (Preview)", nameAr: "عود (تجريبي)", colorHex: "#451a03", sortOrder: 1 },
    { slug: "mock-amber", nameEn: "Amber (Preview)", nameAr: "عنبر (تجريبي)", colorHex: "#d97706", sortOrder: 2 },
    { slug: "mock-fresh", nameEn: "Fresh (Preview)", nameAr: "منعش (تجريبي)", colorHex: "#0284c7", sortOrder: 3 },
  ];
  for (const p of profiles) {
    await prisma.scentProfile.upsert({
      where: { slug: p.slug },
      create: {
        ...p,
        descriptionEn: "Temporary preview scent profile.",
        descriptionAr: "مجموعة عطرية تجريبية مؤقتة.",
        imageUrl: null,
        isFeatured: true,
      },
      update: {},
    });
  }

  // 4. Minimal preview Journal Post
  await prisma.blogPost.upsert({
    where: { slug: MOCK_BLOG_SLUG },
    create: {
      slug: MOCK_BLOG_SLUG,
      titleEn: "[MOCK] Preview Journal Entry",
      titleAr: "[تجريبي] مقال مجلة تجريبي",
      excerptEn: "Temporary preview post so the Journal homepage section renders from PostgreSQL.",
      excerptAr: "مقال تجريبي مؤقت لإظهار قسم المجلة من قاعدة البيانات.",
      contentEn: "Temporary preview article body. Replace or delete before production launch.",
      contentAr: "محتوى مقال تجريبي مؤقت. يُستبدل أو يُحذف قبل الإطلاق.",
      authorName: "Muschio Preview",
      coverImageUrl: "/product-placeholder.svg",
      isPublished: true,
    },
    update: {},
  });

  // 5. Minimal preview Discovery Set + 5 sample vials (clearly labeled mock price 195 AED, no voucher)
  const brand = await prisma.brand.findFirst({ where: { slug: "mock-preview-house" } });
  const existingProduct = await prisma.product.findFirst({ where: { slug: "mock-oud-royal-preview" } });
  if (brand && existingProduct) {
    const existingSet = await prisma.product.findUnique({ where: { slug: MOCK_DISCOVERY_SLUG } });
    if (!existingSet) {
      await prisma.product.create({
        data: {
          slug: MOCK_DISCOVERY_SLUG,
          nameEn: "[MOCK] Preview Discovery Set",
          nameAr: "[تجريبي] مجموعة عينات تجريبية",
          descriptionEn: "Temporary mock discovery set for local preview only (no voucher promise configured).",
          descriptionAr: "مجموعة عينات تجريبية مؤقتة للمعاينة المحلية فقط.",
          brandId: brand.id,
          concentration: "DISCOVERY_SET",
          gender: "UNISEX",
          images: ["/product-placeholder.svg"],
          isPublished: true,
          isFeatured: false,
          variants: {
            create: [
              {
                sku: "MOCK-DISC-SET-BOX",
                volume: "5x2ml",
                volumeMl: 10,
                sizeLabelEn: "Preview Box",
                sizeLabelAr: "صندوق تجريبي",
                price: 195,
                isDefault: true,
                isSampleVial: false,
                inventory: { create: { sealedQuantity: 5, testerQuantity: 0, reservedQuantity: 0 } },
              },
            ],
          },
        },
      });
    }

    for (let i = 1; i <= 5; i++) {
      const sku = `${MOCK_SAMPLE_PREFIX}${i}`;
      const existingVial = await prisma.productVariant.findUnique({ where: { sku } });
      if (!existingVial) {
        await prisma.productVariant.create({
          data: {
            productId: existingProduct.id,
            sku,
            volume: "2ml",
            volumeMl: 2,
            sizeLabelEn: `2ml Preview Sample ${i}`,
            sizeLabelAr: `عينة تجريبية ${i}`,
            price: 45,
            isSampleVial: true,
            inventory: { create: { sealedQuantity: 5, testerQuantity: 5, reservedQuantity: 0 } },
          },
        });
      }
    }
  }

  console.log("TEMP_PREVIEW_CMS_READY");
  console.log("TEMP_ADMIN_EMAIL:", TEMP_ADMIN_EMAIL);
  console.log("TEMP_ADMIN_PASSWORD:", tempPassword);
}

(async () => {
  try {
    if (cleanup) await runCleanup();
    else await runSetup();
  } finally {
    await prisma.$disconnect();
  }
})().catch((err) => {
  console.error("SETUP_ERROR:", err?.message || err);
  process.exit(1);
});
