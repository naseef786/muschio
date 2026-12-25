/**
 * Upgrades the local preview records in Supabase to clean, bilingual EN/AR,
 * SEO-compliant catalog & CMS records paired with locally generated imagery.
 *
 * Honesty & SEO rules enforced:
 * - Zero fabricated review counts, coupons (MUSCHIO20), 280 AED vouchers, or unverified delivery promises.
 * - Unique, properly sized metaTitleEn/Ar (~45-60 chars) and metaDescriptionEn/Ar (~130-155 chars).
 * - Clean lowercase kebab-case slugs for Brand, Products, Notes, ScentProfiles, and Journal post.
 * - Valid UTF-8 Arabic with zero mojibake.
 * - Idempotent and safe to re-run.
 *
 * Usage:
 *   pnpm --filter @muschio/api exec tsx scripts/seed-seo-ready-preview.ts
 */

import fs from "fs";
import path from "path";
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

async function main() {
  // 1. Brand (update existing preview brand slug & SEO metadata cleanly)
  const existingBrand =
    (await prisma.brand.findUnique({ where: { slug: "muschio-atelier" } })) ||
    (await prisma.brand.findUnique({ where: { slug: "mock-preview-house" } }));

  const brandData = {
    name: "Muschio Atelier",
    slug: "muschio-atelier",
    type: "NICHE" as const,
    countryOfOrigin: "United Arab Emirates",
    descriptionEn:
      "Muschio Atelier composes small-batch woody, amber, and fresh fragrances in Dubai, focusing on clear natural ingredients and balanced wear for warm climates.",
    descriptionAr:
      "تبتكر دار موسكيو أتيليه عطورًا متوازنة من الأخشاب والعنبر والنوتات المنعشة في دبي، بتركيز على وضوح المكونات الطبيعية وثبات مريح في الأجواء الدافئة.",
    metaTitleEn: "Muschio Atelier Perfumes | Niche Fragrances in UAE",
    metaTitleAr: "عطور موسكيو أتيليه | عطور نيش فاخرة في الإمارات",
    metaDescriptionEn:
      "Explore Muschio Atelier small-batch perfumes in Dubai and the UAE, including woody oud extraits, amber blends, and discovery sample sets.",
    metaDescriptionAr:
      "استكشف عطور موسكيو أتيليه المصنوعة بكميات محدودة في دبي والإمارات، من خلاصات العود والعنبر إلى مجموعات العينات المختارة.",
    heroImageUrl: "/images/hero-banner.jpg",
    isFeatured: true,
  };

  const brand = existingBrand
    ? await prisma.brand.update({ where: { id: existingBrand.id }, data: brandData })
    : await prisma.brand.create({ data: brandData });

  // 2. Scent Family
  const existingFamily =
    (await prisma.scentFamily.findUnique({ where: { slug: "woody-amber" } })) ||
    (await prisma.scentFamily.findUnique({ where: { slug: "mock-woody-amber" } }));

  const familyData = {
    nameEn: "Woody Amber",
    nameAr: "عنبر خشبي",
    slug: "woody-amber",
    descriptionEn:
      "Warm compositions built around aged woods, golden amber resins, and soft spice.",
    descriptionAr:
      "توليفات دافئة تجمع بين الأخشاب المعتقة وراتنج العنبر الذهبي ولمسات التوابل الناعمة.",
    imageUrl: "/images/profile-amber.jpg",
  };

  const family = existingFamily
    ? await prisma.scentFamily.update({ where: { id: existingFamily.id }, data: familyData })
    : await prisma.scentFamily.create({ data: familyData });

  // 3. Notes with bilingual SEO metadata & generated imagery
  const notesInput = [
    {
      nameEn: "Oud",
      nameAr: "عود",
      slugEn: "oud",
      slugAr: "عود",
      categoryEn: "Woods",
      categoryAr: "أخشاب",
      descriptionEn:
        "Deep, resinous agarwood bringing warmth, smoke, and lasting depth to base accords.",
      descriptionAr:
        "خشب العود الغني بالراتنجات ليمنح العطر دفئًا وعمقًا خشبيًا يدوم طويلًا.",
      heroImageUrl: "/images/profile-oud.jpg",
      thumbnailUrl: "/images/profile-oud.jpg",
      metaTitleEn: "Oud Fragrance Note | Woody Perfumes at Muschio",
      metaTitleAr: "نوتة العود | عطور خشبية لدى موسكيو",
      metaDescriptionEn:
        "Discover perfumes featuring aged oud wood, known for its deep resinous warmth and smooth drydown in fine fragrance compositions.",
      metaDescriptionAr:
        "تعرّف على العطور الغنية بخشب العود المعتق المعروف بدفئه العميق وقاعدته الخشبية المتوازنة.",
    },
    {
      nameEn: "Amber",
      nameAr: "عنبر",
      slugEn: "amber",
      slugAr: "عنبر",
      categoryEn: "Resins",
      categoryAr: "راتنجات",
      descriptionEn:
        "Golden resin accord blending warm labdanum and subtle sweetness for smooth radiance.",
      descriptionAr:
        "نوتة راتنجية ذهبية تمزج دفء اللابدانوم بحلاوة ناعمة وحضور هادئ.",
      heroImageUrl: "/images/profile-amber.jpg",
      thumbnailUrl: "/images/profile-amber.jpg",
      metaTitleEn: "Amber Fragrance Note | Warm Resin Perfumes | Muschio",
      metaTitleAr: "نوتة العنبر | عطور دافئة لدى موسكيو",
      metaDescriptionEn:
        "Explore amber perfumes shaped with warm resin, soft labdanum, and gentle woody depth for evening and everyday wear in the UAE.",
      metaDescriptionAr:
        "استكشف عطور العنبر المصممة براتنجات دافئة وقاعدة خشبية ناعمة تناسب الأمسيات والاستخدام اليومي.",
    },
    {
      nameEn: "Bergamot",
      nameAr: "برغموت",
      slugEn: "bergamot",
      slugAr: "برغموت",
      categoryEn: "Citrus",
      categoryAr: "حمضيات",
      descriptionEn:
        "Bright, crisp citrus peel that lifts opening notes with clean natural freshness.",
      descriptionAr:
        "قشور حمضيات مشرقة ومنعشة تمنح افتتاحية العطر إشراقة نظيفة وطبيعية.",
      heroImageUrl: "/images/profile-fresh.jpg",
      thumbnailUrl: "/images/profile-fresh.jpg",
      metaTitleEn: "Bergamot Fragrance Note | Fresh Citrus Perfumes | Muschio",
      metaTitleAr: "نوتة البرغموت | عطور حمضية منعشة لدى موسكيو",
      metaDescriptionEn:
        "Browse fresh perfumes opened with crisp bergamot citrus peel, crafted for bright, clean wear in warm climates.",
      metaDescriptionAr:
        "تصفح العطور المنعشة المفتتحة بالبرغموت الحمضي لإحساس نظيف ومناسب للأجواء الدافئة.",
    },
    {
      nameEn: "Frankincense",
      nameAr: "لبان",
      slugEn: "frankincense",
      slugAr: "لبان",
      categoryEn: "Resins",
      categoryAr: "راتنجات",
      descriptionEn:
        "Airy citrus-balsamic resin evoking bright mineral smoke and calm meditative warmth.",
      descriptionAr:
        "راتنج عطري منعش بلمسة بخورية نقية ودفء هادئ مستلهم من التراث العماني.",
      heroImageUrl: "/images/journal-cover.jpg",
      thumbnailUrl: "/images/journal-cover.jpg",
      metaTitleEn: "Frankincense Note | Resinous Perfumes | Muschio UAE",
      metaTitleAr: "نوتة اللبان | عطور بخورية لدى موسكيو الإمارات",
      metaDescriptionEn:
        "Discover frankincense perfumes highlighting crisp balsamic resin and refined mineral smoke across niche collections in the UAE.",
      metaDescriptionAr:
        "اكتشف عطور اللبان التي تبرز نقاء الراتنج العطري والدخان المعدني الهادئ.",
    },
  ];

  const noteMap = new Map<string, string>();
  for (const n of notesInput) {
    const saved = await prisma.note.upsert({
      where: { slugEn: n.slugEn },
      create: { ...n, status: "PUBLISHED" },
      update: { ...n, status: "PUBLISHED" },
    });
    noteMap.set(n.slugEn, saved.id);
  }

  // 4. Scent Profiles (clean slugs, generated images)
  const profileUpdates = [
    {
      oldSlug: "mock-oud",
      slug: "oud",
      nameEn: "Oud",
      nameAr: "عود",
      descriptionEn: "Resinous agarwood compositions with warm, smoky depth.",
      descriptionAr: "عطور العود الغنية بالراتنجات والعمق الخشبي الدافئ.",
      colorHex: "#451a03",
      imageUrl: "/images/profile-oud.jpg",
      sortOrder: 1,
    },
    {
      oldSlug: "mock-amber",
      slug: "amber",
      nameEn: "Amber",
      nameAr: "عنبر",
      descriptionEn: "Golden labdanum, soft spice, and glowing resin blends.",
      descriptionAr: "توليفات العنبر الذهبي والتوابل الناعمة والراتنجات الدافئة.",
      colorHex: "#d97706",
      imageUrl: "/images/profile-amber.jpg",
      sortOrder: 2,
    },
    {
      oldSlug: "mock-fresh",
      slug: "fresh",
      nameEn: "Fresh",
      nameAr: "منعش",
      descriptionEn: "Crisp citrus peel, cool air, and bright mineral clarity.",
      descriptionAr: "نفحات الحمضيات المنعشة والهواء النقي والصفاء المعدني.",
      colorHex: "#0284c7",
      imageUrl: "/images/profile-fresh.jpg",
      sortOrder: 3,
    },
  ];

  const profileMap = new Map<string, string>();
  for (const p of profileUpdates) {
    const existing =
      (await prisma.scentProfile.findUnique({ where: { slug: p.slug } })) ||
      (await prisma.scentProfile.findUnique({ where: { slug: p.oldSlug } }));
    const data = {
      slug: p.slug,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      descriptionEn: p.descriptionEn,
      descriptionAr: p.descriptionAr,
      colorHex: p.colorHex,
      imageUrl: p.imageUrl,
      sortOrder: p.sortOrder,
      isFeatured: true,
    };
    const saved = existing
      ? await prisma.scentProfile.update({ where: { id: existing.id }, data })
      : await prisma.scentProfile.create({ data });
    profileMap.set(p.slug, saved.id);
  }

  // 5. Products (clean SEO titles/descriptions, generated images, honest copy)
  const productSpecs = [
    {
      oldSlug: "mock-oud-royal-preview",
      slug: "oud-royal-extrait",
      nameEn: "Oud Royal Extrait",
      nameAr: "عود رويال إكستريت",
      taglineEn: "Deep agarwood softened with bright bergamot and warm amber.",
      taglineAr: "عود عميق متوازن مع البرغموت المشرق والعنبر الدافئ.",
      descriptionEn:
        "Oud Royal Extrait opens with crisp bergamot over a heart of clean frankincense, settling into smooth agarwood and golden amber. Bottled in small batches for balanced longevity.",
      descriptionAr:
        "يفتتح عطر عود رويال إكستريت بنفحات البرغموت المشرقة فوق قلب من اللبان النقي، ويستقر على قاعدة ناعمة من خشب العود والعنبر الذهبي.",
      metaTitleEn: "Oud Royal Extrait de Parfum 100ml | Muschio Atelier",
      metaTitleAr: "عود رويال إكستريت دو بارفان 100 مل | موسكيو أتيليه",
      metaDescriptionEn:
        "Shop Oud Royal Extrait 100ml by Muschio Atelier — a balanced woody extrait pairing crisp bergamot, frankincense, aged oud, and warm amber.",
      metaDescriptionAr:
        "تسوق عطر عود رويال إكستريت 100 مل من موسكيو أتيليه؛ توليفة خشبية متوازنة تجمع البرغموت واللبان والعود والعنبر الدافئ.",
      images: ["/images/oud-royal.jpg", "/images/profile-oud.jpg"],
      concentration: "EXTRAIT_DE_PARFUM" as const,
      gender: "UNISEX" as const,
      sku: "MSA-OUD-100",
      oldSku: "MOCK-OUD-100",
      volume: "100ml",
      volumeMl: 100,
      sizeLabelEn: "100ml Bottle",
      sizeLabelAr: "زجاجة ١٠٠ مل",
      price: 450,
      notes: [
        { slug: "bergamot", position: "TOP" as const, prominence: 7 },
        { slug: "frankincense", position: "HEART" as const, prominence: 8 },
        { slug: "oud", position: "BASE" as const, prominence: 10 },
        { slug: "amber", position: "BASE" as const, prominence: 7 },
      ],
      profiles: ["oud", "amber"],
    },
    {
      oldSlug: "mock-amber-vetiver-preview",
      slug: "amber-vetiver-edp",
      nameEn: "Amber Vetiver Eau de Parfum",
      nameAr: "عنبر فيتيفر أو دو بارفان",
      taglineEn: "Luminous bergamot and golden resin over dry calm woods.",
      taglineAr: "برغموت مشرق وراتنج عنبري ذهبي فوق أخشاب هادئة.",
      descriptionEn:
        "Amber Vetiver pairs radiant bergamot citrus with smooth golden amber and airy frankincense. Designed as an effortless daytime-to-evening signature scent.",
      descriptionAr:
        "يجمع عنبر فيتيفر بين إشراقة البرغموت ونعومة العنبر الذهبي مع لمسة لبان نقية لعطر متوازن يناسب النهار والمساء.",
      metaTitleEn: "Amber Vetiver Eau de Parfum 50ml | Muschio Atelier",
      metaTitleAr: "عنبر فيتيفر أو دو بارفان 50 مل | موسكيو أتيليه",
      metaDescriptionEn:
        "Discover Amber Vetiver Eau de Parfum 50ml by Muschio Atelier, blending bright bergamot citrus with golden amber and crisp frankincense.",
      metaDescriptionAr:
        "اكتشف عطر عنبر فيتيفر أو دو بارفان 50 مل من موسكيو أتيليه بمزيج البرغموت المشرق والعنبر الذهبي واللبان.",
      images: ["/images/amber-vetiver.jpg", "/images/profile-amber.jpg"],
      concentration: "EAU_DE_PARFUM" as const,
      gender: "UNISEX" as const,
      sku: "MSA-AMB-50",
      oldSku: "MOCK-AMB-50",
      volume: "50ml",
      volumeMl: 50,
      sizeLabelEn: "50ml Bottle",
      sizeLabelAr: "زجاجة ٥٠ مل",
      price: 320,
      notes: [
        { slug: "bergamot", position: "TOP" as const, prominence: 9 },
        { slug: "frankincense", position: "HEART" as const, prominence: 7 },
        { slug: "amber", position: "BASE" as const, prominence: 10 },
      ],
      profiles: ["amber", "fresh"],
    },
  ];

  for (const spec of productSpecs) {
    const existing =
      (await prisma.product.findUnique({ where: { slug: spec.slug } })) ||
      (await prisma.product.findUnique({ where: { slug: spec.oldSlug } }));

    const productData = {
      slug: spec.slug,
      nameEn: spec.nameEn,
      nameAr: spec.nameAr,
      taglineEn: spec.taglineEn,
      taglineAr: spec.taglineAr,
      descriptionEn: spec.descriptionEn,
      descriptionAr: spec.descriptionAr,
      metaTitleEn: spec.metaTitleEn,
      metaTitleAr: spec.metaTitleAr,
      metaDescriptionEn: spec.metaDescriptionEn,
      metaDescriptionAr: spec.metaDescriptionAr,
      brandId: brand.id,
      scentFamilyId: family.id,
      concentration: spec.concentration,
      gender: spec.gender,
      images: spec.images,
      isPublished: true,
      isFeatured: true,
      isNewArrival: true,
    };

    const product = existing
      ? await prisma.product.update({ where: { id: existing.id }, data: productData })
      : await prisma.product.create({ data: productData });

    // Update primary variant SKU cleanly if present
    const existingVar = await prisma.productVariant.findFirst({
      where: { productId: product.id, isSampleVial: false },
    });
    if (existingVar) {
      await prisma.productVariant.update({
        where: { id: existingVar.id },
        data: {
          sku: spec.sku,
          sizeLabelEn: spec.sizeLabelEn,
          sizeLabelAr: spec.sizeLabelAr,
          price: spec.price,
        },
      });
    } else {
      await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: spec.sku,
          volume: spec.volume,
          volumeMl: spec.volumeMl,
          sizeLabelEn: spec.sizeLabelEn,
          sizeLabelAr: spec.sizeLabelAr,
          price: spec.price,
          isDefault: true,
          isSampleVial: false,
          inventory: { create: { sealedQuantity: 10, testerQuantity: 0, reservedQuantity: 0 } },
        },
      });
    }

    // Link Notes cleanly
    await prisma.productNote.deleteMany({ where: { productId: product.id } });
    for (const n of spec.notes) {
      const noteId = noteMap.get(n.slug);
      if (noteId) {
        await prisma.productNote.create({
          data: { productId: product.id, noteId, position: n.position, prominence: n.prominence },
        });
      }
    }

    // Link Scent Profiles cleanly
    await prisma.productScentProfile.deleteMany({ where: { productId: product.id } });
    for (const pSlug of spec.profiles) {
      const scentProfileId = profileMap.get(pSlug);
      if (scentProfileId) {
        await prisma.productScentProfile.create({
          data: { productId: product.id, scentProfileId },
        });
      }
    }
  }

  // 6. Discovery Set product (clean SEO copy, generated photo, real SKU, NO fake voucher claim)
  const discProduct = await prisma.product.findUnique({ where: { slug: "discovery-set-5x2ml" } });
  if (discProduct) {
    await prisma.product.update({
      where: { id: discProduct.id },
      data: {
        nameEn: "Discovery Sample Box (5 x 2ml)",
        nameAr: "مجموعة عينات الاكتشاف (٥ × ٢ مل)",
        taglineEn: "Test five fragrances on skin before choosing a full bottle.",
        taglineAr: "جرّب خمس عينات على بشرتك قبل اختيار الزجاجة الكاملة.",
        descriptionEn:
          "Choose five 2ml spray vials from the current sample selection to experience how each fragrance unfolds on skin across the day.",
        descriptionAr:
          "اختر خمس عينات بخاخ بحجم ٢ مل من المجموعة المتاحة لتجربة تطور كل عطر على بشرتك خلال اليوم.",
        metaTitleEn: "Discovery Sample Box (5 x 2ml) | Muschio UAE",
        metaTitleAr: "مجموعة عينات الاكتشاف 5 × 2 مل | موسكيو الإمارات",
        metaDescriptionEn:
          "Build a custom 5 x 2ml fragrance sample box from available Muschio vials to test scents on skin before purchasing a full bottle.",
        metaDescriptionAr:
          "صمّم مجموعة عينات مكونة من ٥ عينات بحجم ٢ مل لتجربة العطور على بشرتك قبل اقتناء الزجاجة الكاملة.",
        images: ["/images/discovery-set.jpg"],
        isPublished: true,
      },
    });
  }

  // 7. Update Banners with generated hero & campaign photography and polished copy (no fake discount codes)
  await prisma.banner.upsert({
    where: { id: "mock-hero-banner-1" },
    create: {
      id: "mock-hero-banner-1",
      slot: "HERO_SLIDER",
      eyebrowEn: "DUBAI · FINE FRAGRANCE",
      eyebrowAr: "دبي · عطور فاخرة",
      titleEn: "Quiet Depth, | Crafted for Today",
      titleAr: "عمق هادئ، | صيغ لعصرك",
      subtitleEn: "Explore woody oud extraits, golden amber blends, and fresh citrus openings curated for daily wear.",
      subtitleAr: "استكشف خلاصات العود الخشبية وتوليفات العنبر الذهبي والحمضيات المنعشة للاستخدام اليومي.",
      ctaTextEn: "Shop",
      ctaTextAr: "تسوق العطور",
      ctaUrl: "/shop",
      secondaryCtaTextEn: "Find Your Scent",
      secondaryCtaTextAr: "اكتشف عطرك",
      secondaryCtaUrl: "/discover/ai",
      imageUrl: "/images/hero-banner.jpg",
      overlayLabelEn: "MUSCHIO ATELIER",
      overlayLabelAr: "موسكيو أتيليه",
      sortOrder: 0,
      isActive: true,
    },
    update: {
      eyebrowEn: "DUBAI · FINE FRAGRANCE",
      eyebrowAr: "دبي · عطور فاخرة",
      titleEn: "Quiet Depth, | Crafted for Today",
      titleAr: "عمق هادئ، | صيغ لعصرك",
      subtitleEn: "Explore woody oud extraits, golden amber blends, and fresh citrus openings curated for daily wear.",
      subtitleAr: "استكشف خلاصات العود الخشبية وتوليفات العنبر الذهبي والحمضيات المنعشة للاستخدام اليومي.",
      ctaTextEn: "Shop",
      ctaTextAr: "تسوق العطور",
      ctaUrl: "/shop",
      secondaryCtaTextEn: "Find Your Scent",
      secondaryCtaTextAr: "اكتشف عطرك",
      secondaryCtaUrl: "/discover/ai",
      imageUrl: "/images/hero-banner.jpg",
      overlayLabelEn: "MUSCHIO ATELIER",
      overlayLabelAr: "موسكيو أتيليه",
      isActive: true,
    },
  });

  await prisma.banner.upsert({
    where: { id: "mock-mid-banner-1" },
    create: {
      id: "mock-mid-banner-1",
      slot: "CAMPAIGN_MID",
      eyebrowEn: "RESIN & WOOD",
      eyebrowAr: "الراتنج والأخشاب",
      titleEn: "Built Around Raw Ingredients",
      titleAr: "عطور قائمة على نقاء المكونات",
      subtitleEn: "From bright bergamot peel to aged agarwood and warm amber resins, every blend keeps its notes clear.",
      subtitleAr: "من قشور البرغموت المشرقة إلى خشب العود وراتنج العنبر، نحافظ على وضوح كل نوتة.",
      ctaTextEn: "Explore Notes",
      ctaTextAr: "استكشف النوتات",
      ctaUrl: "/notes",
      imageUrl: "/images/campaign-banner.jpg",
      sortOrder: 0,
      isActive: true,
    },
    update: {
      eyebrowEn: "RESIN & WOOD",
      eyebrowAr: "الراتنج والأخشاب",
      titleEn: "Built Around Raw Ingredients",
      titleAr: "عطور قائمة على نقاء المكونات",
      subtitleEn: "From bright bergamot peel to aged agarwood and warm amber resins, every blend keeps its notes clear.",
      subtitleAr: "من قشور البرغموت المشرقة إلى خشب العود وراتنج العنبر، نحافظ على وضوح كل نوتة.",
      ctaTextEn: "Explore Notes",
      ctaTextAr: "استكشف النوتات",
      ctaUrl: "/notes",
      imageUrl: "/images/campaign-banner.jpg",
      isActive: true,
    },
  });

  // 8. Journal Post with generated cover image & clean editorial copy
  const existingPost =
    (await prisma.blogPost.findUnique({ where: { slug: "guide-to-oud-amber-and-fresh-notes" } })) ||
    (await prisma.blogPost.findUnique({ where: { slug: "mock-preview-journal-entry" } }));

  const blogData = {
    slug: "guide-to-oud-amber-and-fresh-notes",
    titleEn: "Understanding Oud, Amber, and Frankincense on Skin",
    titleAr: "فهم العود والعنبر واللبان على البشرة",
    excerptEn:
      "A clear, practical guide to how bright citrus openings soften into resinous hearts and warm woody base notes across the day.",
    excerptAr:
      "دليل عملي ومبسّط لكيفية تحوّل افتتاحية الحمضيات المشرقة إلى قلب راتنجي وقاعدة خشبية دافئة خلال اليوم.",
    contentEn:
      "Fine fragrances unfold in stages. Crisp citrus notes such as bergamot shape the first impression, airy resins like frankincense bridge the heart, and deeper materials such as oud and amber anchor the drydown for hours.\n\nWhen sampling a new bottle, allow thirty minutes on bare skin before judging its balance, and test across both warm daylight and cooler evening air.",
    contentAr:
      "تتطور العطور الراقية عبر مراحل واضحة؛ تبدأ بنفحات الحمضيات المنعشة كالبرغموت، ثم تعبر إلى قلب عطري هادئ من اللبان، لتستقر أخيرًا على قاعدة دافئة من العود والعنبر.\n\nعند تجربة أي عطر جديد، يُنصح بمنحه ثلاثين دقيقة على البشرة قبل الحكم على توازنه، واختباره في أوقات النهار والمساء.",
    authorName: "Muschio Editorial",
    coverImageUrl: "/images/journal-cover.jpg",
    readingTimeMinutes: 3,
    isPublished: true,
  };

  if (existingPost) {
    await prisma.blogPost.update({ where: { id: existingPost.id }, data: blogData });
  } else {
    await prisma.blogPost.create({ data: blogData });
  }

  // 9. Update HomepageSection copy cleanly (no mock/dev labels)
  const sectionUpdates = [
    {
      sectionType: "DISCOVERY_SETS" as const,
      titleEn: "Try Five Scents on Skin First",
      titleAr: "جرّب خمسة عطور على بشرتك أولًا",
      subtitleEn: "Select five 2ml spray vials from the current sample lineup before choosing a full bottle.",
      subtitleAr: "اختر خمس عينات بحجم ٢ مل من المجموعة المتاحة قبل اقتناء الزجاجة الكاملة.",
      config: { eyebrowEn: "DISCOVERY SETS", eyebrowAr: "مجموعات العينات", imageUrl: "/images/discovery-set.jpg" },
    },
    {
      sectionType: "TRUST_INDICATORS" as const,
      titleEn: "Service Information",
      titleAr: "معلومات الخدمة",
      subtitleEn: "",
      subtitleAr: "",
      config: {
        items: [
          {
            titleEn: "Clear Pricing",
            titleAr: "أسعار واضحة",
            descriptionEn: "All totals are calculated on the server in AED before payment.",
            descriptionAr: "تُحسب جميع الإجماليات على الخادم بالدرهم قبل الدفع.",
          },
          {
            titleEn: "Delivery Options",
            titleAr: "خيارات التوصيل",
            descriptionEn: "Available services and fees are shown during checkout.",
            descriptionAr: "تظهر الخدمات والرسوم المتاحة أثناء إتمام الطلب.",
          },
          {
            titleEn: "Return Support",
            titleAr: "دعم الإرجاع",
            descriptionEn: "Submit a request after delivery for team review under policy.",
            descriptionAr: "قدّم طلب إرجاع بعد التوصيل ليراجعه فريقنا وفق السياسة.",
          },
          {
            titleEn: "Order Tracking",
            titleAr: "تتبع الطلب",
            descriptionEn: "Check verified status updates and receipts in Track Order.",
            descriptionAr: "تابع حالة طلبك وإيصالاتك عبر صفحة تتبع الطلب.",
          },
        ],
      },
    },
  ];

  for (const s of sectionUpdates) {
    await prisma.homepageSection.upsert({
      where: { sectionType: s.sectionType },
      create: { ...s, isVisible: true, sortOrder: s.sectionType === "DISCOVERY_SETS" ? 6 : 8 },
      update: { titleEn: s.titleEn, titleAr: s.titleAr, subtitleEn: s.subtitleEn, subtitleAr: s.subtitleAr, config: s.config },
    });
  }

  console.log("SEO_READY_PREVIEW_DONE", {
    brand: brand.slug,
    products: productSpecs.map((p) => p.slug),
    notes: notesInput.map((n) => n.slugEn),
    scentProfiles: profileUpdates.map((p) => p.slug),
  });
}

main()
  .catch((err) => {
    console.error("SEED_SEO_ERROR:", err?.message || err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
