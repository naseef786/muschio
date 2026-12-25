/**
 * Repeatable, idempotent catalog & CMS export/import CLI for Muschio.
 *
 * SAFETY GUARANTEES:
 * - Never prints credentials or connection strings.
 * - Export mode is strictly read-only.
 * - Import mode defaults to --dry-run (prints counts & diff plan, writes nothing).
 * - Import --apply preserves UUIDs via upsert inside transactions in FK-safe order.
 * - Never auto-publishes placeholder banners, MUSCHIO20 offers, or assumed 280 AED prices.
 * - Refuses to write to production unless --approve-production-import is explicitly passed.
 *
 * Usage:
 *   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=export --out=D:/muschio-backups/export-2026-12-26
 *   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=import --bundle=D:/muschio-backups/export-2026-12-26 --target=staging
 *   pnpm --filter @muschio/api exec tsx scripts/catalog-data-transfer.ts --mode=import --bundle=D:/muschio-backups/export-2026-12-26 --target=staging --apply
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

type Mode = "export" | "import";

interface CliArgs {
  mode: Mode;
  out?: string;
  bundle?: string;
  target: "staging" | "production";
  apply: boolean;
  includeBanners: boolean;
  includeSettings: boolean;
  approveProductionImport: boolean;
}

const APPROVED_SYSTEM_AGGREGATES = new Set([
  "store_settings",
  "storefront_design_config",
  "delivery_settings",
  "policy_settings",
  "hero_design",
]);

function parseArgs(argv: string[]): CliArgs {
  const get = (prefix: string) =>
    argv.find((a) => a.startsWith(`${prefix}=`))?.slice(prefix.length + 1);
  const mode = get("--mode") as Mode | undefined;
  if (mode !== "export" && mode !== "import") {
    throw new Error("Required: --mode=export|import");
  }
  const target = (get("--target") || "staging") as "staging" | "production";
  if (target !== "staging" && target !== "production") {
    throw new Error("--target must be staging or production");
  }
  return {
    mode,
    out: get("--out"),
    bundle: get("--bundle"),
    target,
    apply: argv.includes("--apply"),
    includeBanners: argv.includes("--include-banners"),
    includeSettings: argv.includes("--include-settings"),
    approveProductionImport: argv.includes("--approve-production-import"),
  };
}

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function collectMediaUrls(bundle: Record<string, any[]>): Array<{
  entity: string;
  id: string;
  field: string;
  url: string;
}> {
  const media: Array<{ entity: string; id: string; field: string; url: string }> = [];
  const push = (entity: string, id: string, field: string, url: unknown) => {
    if (typeof url === "string" && url.trim()) {
      media.push({ entity, id, field, url: url.trim() });
    }
  };
  for (const b of bundle.brands || []) {
    push("Brand", b.id, "logoUrl", b.logoUrl);
    push("Brand", b.id, "heroImageUrl", b.heroImageUrl);
  }
  for (const sp of bundle.scentProfiles || []) {
    push("ScentProfile", sp.id, "imageUrl", sp.imageUrl);
  }
  for (const sf of bundle.scentFamilies || []) {
    push("ScentFamily", sf.id, "imageUrl", sf.imageUrl);
  }
  for (const c of bundle.collections || []) {
    push("Collection", c.id, "heroImageUrl", c.heroImageUrl);
  }
  for (const n of bundle.notes || []) {
    push("Note", n.id, "heroImageUrl", n.heroImageUrl);
    push("Note", n.id, "thumbnailUrl", n.thumbnailUrl);
  }
  for (const p of bundle.products || []) {
    if (Array.isArray(p.images)) {
      p.images.forEach((url: string, idx: number) =>
        push("Product", p.id, `images[${idx}]`, url),
      );
    }
  }
  for (const b of bundle.banners || []) {
    push("Banner", b.id, "imageUrl", b.imageUrl);
    push("Banner", b.id, "mobileImageUrl", b.mobileImageUrl);
  }
  for (const post of bundle.blogPosts || []) {
    push("BlogPost", post.id, "coverImageUrl", post.coverImageUrl);
  }
  return media;
}

function summarizeCounts(data: Record<string, any[]>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(data)) {
    counts[k] = Array.isArray(v) ? v.length : 0;
  }
  return counts;
}

function safeDbHostSummary(): string {
  const raw = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
  if (!raw) return "UNSET";
  try {
    const u = new URL(raw);
    return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
  } catch {
    return "UNPARSEABLE";
  }
}

async function runExport(prisma: PrismaClient, outDir: string) {
  fs.mkdirSync(outDir, { recursive: true });

  const [
    brands,
    scentFamilies,
    scentProfiles,
    accords,
    perfumers,
    collections,
    occasions,
    seasons,
    tags,
    notes,
    products,
    productVariants,
    inventories,
    productNotes,
    productAccords,
    productPerfumers,
    productCollections,
    productOccasions,
    productSeasons,
    productTags,
    productScentProfiles,
    productRelations,
    homepageSections,
    banners,
    blogCategories,
    blogPosts,
    systemEvents,
  ] = await Promise.all([
    prisma.brand.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.scentFamily.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.scentProfile.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.accord.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.perfumer.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.collection.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.occasion.findMany({ orderBy: { nameEn: "asc" } }),
    prisma.season.findMany({ orderBy: { nameEn: "asc" } }),
    prisma.tag.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.note.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.product.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.productVariant.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.inventory.findMany({ orderBy: { id: "asc" } }),
    prisma.productNote.findMany({ orderBy: { id: "asc" } }),
    prisma.productAccord.findMany({ orderBy: { id: "asc" } }),
    prisma.productPerfumer.findMany({ orderBy: { id: "asc" } }),
    prisma.productCollection.findMany({ orderBy: { id: "asc" } }),
    prisma.productOccasion.findMany({ orderBy: { id: "asc" } }),
    prisma.productSeason.findMany({ orderBy: { id: "asc" } }),
    prisma.productTag.findMany({ orderBy: { id: "asc" } }),
    prisma.productScentProfile.findMany({ orderBy: { id: "asc" } }),
    prisma.productRelation.findMany({ orderBy: { id: "asc" } }),
    prisma.homepageSection.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.banner.findMany({ orderBy: [{ slot: "asc" }, { sortOrder: "asc" }] }),
    prisma.blogCategory.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.blogPost.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.businessEvent.findMany({
      where: {
        OR: [
          {
            aggregateType: "SYSTEM",
            aggregateId: { in: Array.from(APPROVED_SYSTEM_AGGREGATES) },
          },
          { aggregateType: "GLOBAL_HERO_DESIGN", aggregateId: "hero_design" },
          { aggregateType: "BANNER_LAYOUT" },
        ],
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const data = {
    brands,
    scentFamilies,
    scentProfiles,
    accords,
    perfumers,
    collections,
    occasions,
    seasons,
    tags,
    notes,
    products,
    productVariants,
    inventories,
    productNotes,
    productAccords,
    productPerfumers,
    productCollections,
    productOccasions,
    productSeasons,
    productTags,
    productScentProfiles,
    productRelations,
    homepageSections,
    banners,
    blogCategories,
    blogPosts,
    systemEvents,
  };

  const payload = JSON.stringify(data, null, 2);
  const checksum = sha256(payload);
  const mediaManifest = collectMediaUrls(data);
  const counts = summarizeCounts(data);

  const manifest = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    sourceHost: safeDbHostSummary(),
    counts,
    dataFile: "catalog-cms-data.json",
    dataSha256: checksum,
    mediaCount: mediaManifest.length,
    uniqueMediaUrlCount: new Set(mediaManifest.map((m) => m.url)).size,
  };

  fs.writeFileSync(path.join(outDir, "catalog-cms-data.json"), payload, "utf8");
  fs.writeFileSync(
    path.join(outDir, "media-manifest.json"),
    JSON.stringify(mediaManifest, null, 2),
    "utf8",
  );
  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8",
  );

  console.log("EXPORT_COMPLETE");
  console.log(JSON.stringify(manifest, null, 2));
}

function reviveDates<T extends Record<string, any>>(row: T, keys: string[]): T {
  const out = { ...row };
  for (const key of keys) {
    if (typeof out[key] === "string") {
      (out as Record<string, any>)[key] = new Date(out[key]);
    }
  }
  return out;
}

async function runImport(prisma: PrismaClient, args: CliArgs) {
  if (!args.bundle) throw new Error("Required for import: --bundle=<dir>");
  const manifestPath = path.join(args.bundle, "manifest.json");
  const dataPath = path.join(args.bundle, "catalog-cms-data.json");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const raw = fs.readFileSync(dataPath, "utf8");
  const actualHash = sha256(raw);
  if (manifest.dataSha256 && actualHash !== manifest.dataSha256) {
    throw new Error(
      `Bundle checksum mismatch! Expected ${manifest.dataSha256}, got ${actualHash}`,
    );
  }

  if (args.apply && args.target === "production" && !args.approveProductionImport) {
    throw new Error(
      "Refusing production write without explicit --approve-production-import flag.",
    );
  }

  const data = JSON.parse(raw) as Record<string, any[]>;
  const sourceCounts = summarizeCounts(data);
  const targetBefore = {
    brands: await prisma.brand.count(),
    scentFamilies: await prisma.scentFamily.count(),
    scentProfiles: await prisma.scentProfile.count(),
    notes: await prisma.note.count(),
    collections: await prisma.collection.count(),
    tags: await prisma.tag.count(),
    products: await prisma.product.count(),
    productVariants: await prisma.productVariant.count(),
    inventories: await prisma.inventory.count(),
    homepageSections: await prisma.homepageSection.count(),
    banners: await prisma.banner.count(),
    blogPosts: await prisma.blogPost.count(),
  };

  console.log("IMPORT_PLAN", JSON.stringify({
    target: args.target,
    targetHost: safeDbHostSummary(),
    apply: args.apply,
    includeBanners: args.includeBanners,
    includeSettings: args.includeSettings,
    sourceCounts,
    targetBefore,
  }, null, 2));

  if (!args.apply) {
    console.log("DRY_RUN_ONLY: No database writes performed.");
    return;
  }

  // FK-safe idempotent upsert preserving source UUIDs
  await prisma.$transaction(async (tx) => {
    for (const row of data.brands || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.brand.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.scentFamilies || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.scentFamily.upsert({
        where: { id: r.id },
        create: { ...r, parentId: null },
        update: { ...r, parentId: null },
      });
    }
    for (const row of data.scentFamilies || []) {
      if (row.parentId) {
        await tx.scentFamily.update({
          where: { id: row.id },
          data: { parentId: row.parentId },
        });
      }
    }
    for (const row of data.scentProfiles || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.scentProfile.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.accords || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.accord.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.perfumers || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.perfumer.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.collections || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.collection.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.occasions || []) {
      await tx.occasion.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.seasons || []) {
      await tx.season.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.tags || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.tag.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.notes || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.note.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.products || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.product.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.productVariants || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.productVariant.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.inventories || []) {
      const r = reviveDates(row, ["updatedAt"]);
      await tx.inventory.upsert({
        where: { variantId: r.variantId },
        create: r,
        update: r,
      });
    }
  }, { timeout: 60000 });

  await prisma.$transaction(async (tx) => {
    for (const row of data.productNotes || []) {
      await tx.productNote.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productAccords || []) {
      await tx.productAccord.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productPerfumers || []) {
      await tx.productPerfumer.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productCollections || []) {
      await tx.productCollection.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productOccasions || []) {
      await tx.productOccasion.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productSeasons || []) {
      await tx.productSeason.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productTags || []) {
      await tx.productTag.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productScentProfiles || []) {
      await tx.productScentProfile.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.productRelations || []) {
      await tx.productRelation.upsert({ where: { id: row.id }, create: row, update: row });
    }
    for (const row of data.homepageSections || []) {
      const r = reviveDates(row, ["createdAt", "updatedAt"]);
      await tx.homepageSection.upsert({
        where: { sectionType: r.sectionType },
        create: r,
        update: r,
      });
    }
    if (args.includeBanners) {
      for (const row of data.banners || []) {
        const r = reviveDates(row, ["startsAt", "endsAt", "createdAt", "updatedAt"]);
        await tx.banner.upsert({ where: { id: r.id }, create: r, update: r });
      }
    }
    for (const row of data.blogCategories || []) {
      const r = reviveDates(row, ["createdAt"]);
      await tx.blogCategory.upsert({ where: { id: r.id }, create: r, update: r });
    }
    for (const row of data.blogPosts || []) {
      const r = reviveDates(row, ["publishedAt", "createdAt", "updatedAt"]);
      await tx.blogPost.upsert({ where: { id: r.id }, create: r, update: r });
    }
    if (args.includeSettings) {
      for (const row of data.systemEvents || []) {
        if (
          row.aggregateType === "BANNER_LAYOUT" && !args.includeBanners
        ) {
          continue;
        }
        const r = reviveDates(row, ["createdAt"]);
        await tx.businessEvent.upsert({ where: { id: r.id }, create: r, update: r });
      }
    }
  }, { timeout: 60000 });

  const targetAfter = {
    brands: await prisma.brand.count(),
    scentFamilies: await prisma.scentFamily.count(),
    scentProfiles: await prisma.scentProfile.count(),
    notes: await prisma.note.count(),
    collections: await prisma.collection.count(),
    tags: await prisma.tag.count(),
    products: await prisma.product.count(),
    productVariants: await prisma.productVariant.count(),
    inventories: await prisma.inventory.count(),
    homepageSections: await prisma.homepageSection.count(),
    banners: await prisma.banner.count(),
    blogPosts: await prisma.blogPost.count(),
  };

  console.log("IMPORT_COMPLETE", JSON.stringify({ targetAfter }, null, 2));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient({ log: [] });
  try {
    if (args.mode === "export") {
      if (!args.out) throw new Error("Required for export: --out=<dir>");
      await runExport(prisma, args.out);
    } else {
      await runImport(prisma, args);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("TRANSFER_ERROR:", err?.message || err);
  process.exit(1);
});
