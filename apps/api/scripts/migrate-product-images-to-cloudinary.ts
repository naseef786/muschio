/**
 * Safely migrates product gallery files from the local catalog archive to the
 * configured Cloudinary account and updates only deterministically matched
 * Product.images rows in PostgreSQL/Supabase.
 *
 * The command is dry-run by default. It never overwrites Cloudinary assets and
 * never clears an existing gallery when a local match is missing.
 *
 * Usage:
 *   pnpm --filter @muschio/api exec tsx scripts/migrate-product-images-to-cloudinary.ts \
 *     --source="D:/Muschio/combined images for muschio"
 *   pnpm --filter @muschio/api exec tsx scripts/migrate-product-images-to-cloudinary.ts \
 *     --source="D:/Muschio/combined images for muschio" --apply
 */

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { CloudinaryService } from "../src/services/cloudinary.service";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, "../.env") });
}

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const UPDATE_BATCH_SIZE = 25;
const UPDATE_RETRIES = 3;
const GENERIC_TOKENS = new Set([
  "x", "y", "z", "image", "photo", "front", "back", "primary", "secondary",
]);
const BRAND_FOLDER_ALIASES: Record<string, string> = {
  ysl: "yves-saint-laurent",
  jpg: "jean-paul-gaultier",
  "d-and-g": "dolce-and-gabbana",
  bdk: "bdk-parfums",
};

type ProductRow = {
  id: string;
  slug: string;
  nameEn: string;
  images: string[];
  brand: { name: string } | null;
};

type ArchiveImage = {
  absolutePath: string;
  relativePath: string;
  brandFolder: string;
  fileName: string;
};

type Match = {
  product: ProductRow;
  files: ArchiveImage[];
  score: number;
};

function getArg(name: string): string | undefined {
  const prefix = `${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function transliterate(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

export function normalizedFolderName(value: string): string {
  const tokens = transliterate(value).split(/\s+/).filter(Boolean);
  return tokens.join("-") || "unfiled";
}

function normalizedTokens(value: string): string[] {
  return transliterate(value)
    .split(/\s+/)
    .filter((token) => token && !GENERIC_TOKENS.has(token));
}

function editDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j];
      row[j] = left[i - 1] === right[j - 1]
        ? diagonal
        : Math.min(diagonal + 1, row[j] + 1, row[j - 1] + 1);
      diagonal = above;
    }
  }
  return row[right.length];
}

function tokensMatch(left: string, right: string): boolean {
  if (left === right) return true;
  const limit = Math.max(1, Math.floor(Math.max(left.length, right.length) * 0.34));
  return editDistance(left, right) <= limit;
}

function tokenScore(fileName: string, product: ProductRow): number {
  const fileTokens = normalizedTokens(fileName.replace(/\s+[xyz]$/i, ""));
  const productTokens = normalizedTokens(product.nameEn);
  if (!fileTokens.length || !productTokens.length) return 0;
  const shared = fileTokens.filter((token) => productTokens.some((candidate) => tokensMatch(token, candidate))).length;
  const fileSubset = fileTokens.every((token) => productTokens.some((candidate) => tokensMatch(token, candidate)));
  const productSubset = productTokens.every((token) => fileTokens.some((candidate) => tokensMatch(token, candidate)));
  if (fileSubset && fileTokens.length === productTokens.length) return 100;
  if (fileSubset) return 80 + fileTokens.length;
  if (productSubset) return 70 + productTokens.length;
  return shared === fileTokens.length ? 60 + shared : Math.round((shared / Math.max(fileTokens.length, productTokens.length)) * 50);
}

function safePublicFileName(product: ProductRow, image: ArchiveImage): string {
  const extension = path.extname(image.fileName).toLowerCase() || ".webp";
  const base = path.basename(image.fileName, path.extname(image.fileName))
    .replace(/\s+[xyz]$/i, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "image";
  const digest = crypto.createHash("sha1").update(image.relativePath).digest("hex").slice(0, 10);
  return `${product.slug}-${base}-${digest}${extension}`;
}

function safePublicId(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^.]+$/, "").trim();
  const cleaned = withoutExt
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/, "");
  return cleaned || `image-${crypto.createHash("sha1").update(rawName || "image").digest("hex").slice(0, 8)}`;
}

async function listExistingProductAssets(): Promise<Map<string, string>> {
  const assets = new Map<string, string>();
  let nextCursor: string | undefined;
  do {
    const page = await CloudinaryService.listImages({
      prefix: "muschio/products",
      maxResults: 100,
      nextCursor,
    });
    for (const asset of page.assets) assets.set(asset.publicId, asset.secureUrl);
    nextCursor = page.nextCursor;
  } while (nextCursor);
  return assets;
}

function expectedPublicId(product: ProductRow, file: ArchiveImage): string {
  return `muschio/products/${normalizedFolderName(file.brandFolder)}/${safePublicId(safePublicFileName(product, file))}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function walkArchive(root: string): Promise<ArchiveImage[]> {
  const output: ArchiveImage[] = [];
  const brandFolders = await fs.readdir(root, { withFileTypes: true });
  for (const brandEntry of brandFolders) {
    if (!brandEntry.isDirectory()) continue;
    const brandFolder = brandEntry.name;
    const brandPath = path.join(root, brandFolder);
    const files = await fs.readdir(brandPath, { withFileTypes: true });
    for (const file of files) {
      if (!file.isFile() || !IMAGE_EXTENSIONS.has(path.extname(file.name).toLowerCase())) continue;
      output.push({
        absolutePath: path.join(brandPath, file.name),
        relativePath: path.relative(root, path.join(brandPath, file.name)),
        brandFolder,
        fileName: file.name,
      });
    }
  }
  return output;
}

function buildMatches(products: ProductRow[], files: ArchiveImage[]): { matches: Match[]; unmatchedFiles: ArchiveImage[]; ambiguous: Array<{ file: ArchiveImage; candidates: string[] }> } {
  const byBrand = new Map<string, ProductRow[]>();
  for (const product of products) {
    const key = normalizedFolderName(product.brand?.name || "unfiled");
    const current = byBrand.get(key) || [];
    current.push(product);
    byBrand.set(key, current);
  }

  const resolveBrandProducts = (folder: string): ProductRow[] => {
    const folderKey = normalizedFolderName(folder);
    const exact = byBrand.get(BRAND_FOLDER_ALIASES[folderKey] || folderKey);
    if (exact) return exact;
    const folderTokens = normalizedTokens(folder);
    const candidates = [...byBrand.entries()]
      .map(([brandKey, brandProducts]) => {
        const brandTokens = normalizedTokens(brandKey.replace(/-/g, " "));
        const shared = folderTokens.filter((token) => brandTokens.some((candidate) => tokensMatch(token, candidate))).length;
        const subset = folderTokens.length > 0 && folderTokens.every((token) => brandTokens.some((candidate) => tokensMatch(token, candidate)));
        return { brandKey, brandProducts, score: subset ? 100 + shared : shared };
      })
      .filter((candidate) => candidate.score >= 100)
      .sort((a, b) => b.score - a.score);
    if (!candidates.length || (candidates.length > 1 && candidates[0].score === candidates[1].score)) return [];
    return candidates[0].brandProducts;
  };

  const grouped = new Map<string, ArchiveImage[]>();
  const unmatchedFiles: ArchiveImage[] = [];
  const ambiguous: Array<{ file: ArchiveImage; candidates: string[] }> = [];
  for (const file of files) {
    const candidates = resolveBrandProducts(file.brandFolder)
      .map((product) => ({ product, score: tokenScore(path.basename(file.fileName, path.extname(file.fileName)), product) }))
      .filter((candidate) => candidate.score >= 60)
      .sort((a, b) => b.score - a.score);
    if (!candidates.length) {
      unmatchedFiles.push(file);
      continue;
    }
    const top = candidates[0];
    const tied = candidates.filter((candidate) => candidate.score === top.score);
    if (tied.length > 1 && tied.some((candidate) => candidate.product.id !== top.product.id)) {
      ambiguous.push({ file, candidates: tied.map((candidate) => candidate.product.slug) });
      continue;
    }
    const current = grouped.get(top.product.id) || [];
    current.push(file);
    grouped.set(top.product.id, current);
  }

  const matches = products
    .map((product) => ({ product, files: grouped.get(product.id) || [], score: grouped.has(product.id) ? 1 : 0 }))
    .filter((match) => match.files.length > 0);
  return { matches, unmatchedFiles, ambiguous };
}

async function main() {
  const source = getArg("--source");
  if (!source) throw new Error("Required: --source=<local archive directory>");
  const sourcePath = path.resolve(source);
  const stat = await fs.stat(sourcePath);
  if (!stat.isDirectory()) throw new Error(`Source is not a directory: ${sourcePath}`);

  const prisma = new PrismaClient({ log: [] });
  try {
    const products = await prisma.product.findMany({
      select: { id: true, slug: true, nameEn: true, images: true, brand: { select: { name: true } } },
    });
    const files = await walkArchive(sourcePath);
    const { matches, unmatchedFiles, ambiguous } = buildMatches(products, files);
    const coveredProducts = new Set(matches.map((match) => match.product.id));
    const imageCount = matches.reduce((sum, match) => sum + match.files.length, 0);
    const existingAssets = await listExistingProductAssets();
    const reusableImageCount = matches.reduce(
      (sum, match) => sum + match.files.filter((file) => existingAssets.has(expectedPublicId(match.product, file))).length,
      0,
    );
    const alreadyApplied = (match: Match): boolean => {
      const expectedUrls = match.files.map((file) => existingAssets.get(expectedPublicId(match.product, file)));
      return expectedUrls.every(Boolean)
        && expectedUrls.length === match.product.images.length
        && expectedUrls.every((url, index) => url === match.product.images[index]);
    };
    const pendingMatches = matches.filter((match) => !alreadyApplied(match));
    const pendingImageCount = pendingMatches.reduce((sum, match) => sum + match.files.length, 0);
    const report = {
      sourcePath,
      target: process.env.DIRECT_URL || process.env.DATABASE_URL ? "configured PostgreSQL/Supabase" : "missing database",
      dryRun: !process.argv.includes("--apply"),
      products: products.length,
      archiveImages: files.length,
      matchedProducts: coveredProducts.size,
      matchedImages: imageCount,
      reusableUploadedImages: reusableImageCount,
      missingCloudinaryAssets: imageCount - reusableImageCount,
      pendingProducts: pendingMatches.length,
      pendingImages: pendingImageCount,
      unmatchedProducts: products.length - coveredProducts.size,
      unmatchedFiles: unmatchedFiles.length,
      ambiguousFiles: ambiguous.length,
      normalizedFolders: [...new Set(files.map((file) => normalizedFolderName(file.brandFolder)))].length,
    };
    console.log(JSON.stringify(report, null, 2));
    const unmatchedProducts = products.filter((product) => !coveredProducts.has(product.id));
    if (unmatchedProducts.length) {
      console.log(`UNMATCHED_PRODUCT_SAMPLE ${unmatchedProducts.slice(0, 15).map((product) => `${product.brand?.name || "Unfiled"}/${product.slug}`).join(" | ")}`);
    }
    if (unmatchedFiles.length) console.log(`UNMATCHED_FILE_SAMPLE ${unmatchedFiles.slice(0, 10).map((file) => file.relativePath).join(" | ")}`);
    if (ambiguous.length) console.log(`AMBIGUOUS_FILE_SAMPLE ${ambiguous.slice(0, 10).map((entry) => `${entry.file.relativePath} -> ${entry.candidates.join(",")}`).join(" | ")}`);

    if (!process.argv.includes("--apply")) {
      console.log("DRY_RUN_ONLY: no Cloudinary or database writes performed.");
      return;
    }
    if (!pendingMatches.length) {
      console.log("ALREADY_COMPLETE: no pending deterministic product updates.");
      return;
    }

    const uploadedByProduct = new Map<string, Array<{ index: number; url: string }>>();
    const uploadTasks = pendingMatches.flatMap((match) => match.files.map((file, index) => ({ match, file, index })));
    let nextTask = 0;
    let completedTasks = 0;
    const worker = async () => {
      while (true) {
        const task = uploadTasks[nextTask++];
        if (!task) return;
        const publicId = expectedPublicId(task.match.product, task.file);
        const existingUrl = existingAssets.get(publicId);
        let secureUrl = existingUrl;
        if (!secureUrl) {
          const data = await fs.readFile(task.file.absolutePath);
          const mime = task.file.fileName.toLowerCase().endsWith(".png") ? "image/png" : task.file.fileName.toLowerCase().endsWith(".jpg") || task.file.fileName.toLowerCase().endsWith(".jpeg") ? "image/jpeg" : "image/webp";
          const uploaded = await CloudinaryService.uploadImage({
            file: `data:${mime};base64,${data.toString("base64")}`,
            folder: `muschio/products/${normalizedFolderName(task.file.brandFolder)}`,
            fileName: safePublicFileName(task.match.product, task.file),
            overwrite: false,
          });
          secureUrl = uploaded.secureUrl;
        }
        if (!secureUrl) throw new Error(`Cloudinary asset URL missing for ${publicId}`);
        const current = uploadedByProduct.get(task.match.product.id) || [];
        current.push({ index: task.index, url: secureUrl });
        uploadedByProduct.set(task.match.product.id, current);
        completedTasks += 1;
        if (completedTasks % 100 === 0 || completedTasks === uploadTasks.length) {
          console.log(`ASSET_RESOLVED ${completedTasks}/${uploadTasks.length}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, uploadTasks.length) }, () => worker()));

    const updates = pendingMatches.map((match) => ({
      id: match.product.id,
      urls: (uploadedByProduct.get(match.product.id) || [])
        .sort((left, right) => left.index - right.index)
        .map((entry) => entry.url),
    })).filter((entry) => entry.urls.length > 0);
    let updated = 0;
    for (let offset = 0; offset < updates.length; offset += UPDATE_BATCH_SIZE) {
      const batch = updates.slice(offset, offset + UPDATE_BATCH_SIZE);
      let committed = false;
      let lastError: unknown;
      for (let attempt = 1; attempt <= UPDATE_RETRIES && !committed; attempt += 1) {
        try {
          await prisma.$transaction(
            batch.map((entry) => prisma.product.update({ where: { id: entry.id }, data: { images: entry.urls } })),
            { timeout: 30000, maxWait: 10000 },
          );
          const verified = await prisma.product.findMany({
            where: { id: { in: batch.map((entry) => entry.id) } },
            select: { id: true, images: true },
          });
          const verifiedById = new Map(verified.map((row) => [row.id, row.images]));
          if (batch.some((entry) => JSON.stringify(verifiedById.get(entry.id) || []) !== JSON.stringify(entry.urls))) {
            throw new Error(`Post-commit verification failed for batch starting at ${offset}`);
          }
          committed = true;
        } catch (error) {
          lastError = error;
          if (attempt < UPDATE_RETRIES) await sleep(attempt * 750);
        }
      }
      if (!committed) throw lastError instanceof Error ? lastError : new Error(String(lastError));
      updated += batch.length;
      console.log(`DATABASE_BATCH_VERIFIED ${updated}/${updates.length}`);
    }
    console.log(JSON.stringify({ status: "APPLIED", reusedOrUploadedImages: imageCount, updatedProducts: updated, skippedProducts: products.length - updated }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`IMAGE_MIGRATION_ERROR: ${error?.message || error}`);
  process.exit(1);
});

