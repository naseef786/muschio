const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
require("../apps/api/node_modules/dotenv").config({
  path: path.join(__dirname, "../apps/api/.env.local"),
  quiet: true,
});
const { PrismaClient } = require("../apps/api/node_modules/@prisma/client");

const db = new PrismaClient();
const apply = process.argv.includes("--apply");
const storefrontPublicDir = path.join(__dirname, "../apps/storefront/public");
const brandLogosDir = path.join(storefrontPublicDir, "brand/logos");

const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const key = process.env.CLOUDINARY_API_KEY;
const secret = process.env.CLOUDINARY_API_SECRET;

const MIME_BY_EXT = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".avif": "image/avif",
};

const isCloudinary = (url) =>
  typeof url === "string" && url.startsWith("https://res.cloudinary.com/");

const resolveLocalAsset = (urlPath) => {
  if (!urlPath || !urlPath.startsWith("/")) return null;
  const rel = urlPath.replace(/^\/+/, "");
  const full = path.join(storefrontPublicDir, rel);
  return fs.existsSync(full) ? full : null;
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function uploadToCloudinary(filePath, folder, slug) {
  const bytes = fs.readFileSync(filePath);
  const hash = crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || "application/octet-stream";
  const publicId = `${folder}/${slug}-${hash}`;

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = crypto
        .createHash("sha1")
        .update(`overwrite=false&public_id=${publicId}&timestamp=${timestamp}${secret}`)
        .digest("hex");
      const form = new FormData();
      for (const [k, v] of Object.entries({
        api_key: key,
        timestamp,
        public_id: publicId,
        overwrite: "false",
        signature,
      })) {
        form.append(k, v);
      }
      form.append("file", new Blob([bytes], { type: mime }), path.basename(filePath));

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`,
        { method: "POST", body: form, signal: AbortSignal.timeout(60000) },
      );
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          throw new Error(`retryable HTTP ${response.status}`);
        }
        const body = await response.text().catch(() => "");
        throw new Error(`permanent HTTP ${response.status}: ${body.slice(0, 120)}`);
      }
      const data = await response.json();
      if (!isCloudinary(data.secure_url)) {
        throw new Error("invalid Cloudinary secure_url response");
      }
      return data.secure_url;
    } catch (err) {
      if (String(err.message).startsWith("permanent") || attempt === 4) {
        throw err;
      }
      await pause(Math.min(15000, 700 * 2 ** attempt) + Math.random() * 400);
    }
  }
}

async function collectTasks() {
  const tasks = [];

  const brands = await db.brand.findMany({
    select: { id: true, slug: true, logoUrl: true, heroImageUrl: true },
    orderBy: { slug: "asc" },
  });
  for (const brand of brands) {
    if (!isCloudinary(brand.logoUrl)) {
      const localLogo = brand.logoUrl
        ? resolveLocalAsset(brand.logoUrl)
        : resolveLocalAsset(`/brand/logos/${brand.slug}.webp`);
      if (localLogo && fs.existsSync(localLogo)) {
        tasks.push({
          model: "brand",
          field: "logoUrl",
          id: brand.id,
          slug: brand.slug,
          previousUrl: brand.logoUrl,
          filePath: localLogo,
          folder: "muschio/brands/logos",
        });
      }
    }
    if (brand.heroImageUrl && !isCloudinary(brand.heroImageUrl)) {
      const localHero = resolveLocalAsset(brand.heroImageUrl);
      if (localHero) {
        tasks.push({
          model: "brand",
          field: "heroImageUrl",
          id: brand.id,
          slug: brand.slug,
          previousUrl: brand.heroImageUrl,
          filePath: localHero,
          folder: "muschio/brands/heroes",
        });
      }
    }
  }

  const families = await db.scentFamily.findMany({
    select: { id: true, slug: true, imageUrl: true },
    orderBy: { slug: "asc" },
  });
  for (const family of families) {
    if (family.imageUrl && !isCloudinary(family.imageUrl)) {
      const localImg = resolveLocalAsset(family.imageUrl);
      if (localImg) {
        tasks.push({
          model: "scentFamily",
          field: "imageUrl",
          id: family.id,
          slug: family.slug,
          previousUrl: family.imageUrl,
          filePath: localImg,
          folder: "muschio/scent-families",
        });
      }
    }
  }

  const profiles = await db.scentProfile.findMany({
    select: { id: true, slug: true, imageUrl: true },
    orderBy: { slug: "asc" },
  });
  for (const profile of profiles) {
    if (profile.imageUrl && !isCloudinary(profile.imageUrl)) {
      const localImg = resolveLocalAsset(profile.imageUrl);
      if (localImg) {
        tasks.push({
          model: "scentProfile",
          field: "imageUrl",
          id: profile.id,
          slug: profile.slug,
          previousUrl: profile.imageUrl,
          filePath: localImg,
          folder: "muschio/scent-profiles",
        });
      }
    }
  }

  const notes = await db.note.findMany({
    select: { id: true, slugEn: true, heroImageUrl: true },
    orderBy: { slugEn: "asc" },
  });
  for (const note of notes) {
    if (note.heroImageUrl && !isCloudinary(note.heroImageUrl)) {
      const localImg = resolveLocalAsset(note.heroImageUrl);
      if (localImg) {
        tasks.push({
          model: "note",
          field: "heroImageUrl",
          id: note.id,
          slug: note.slugEn,
          previousUrl: note.heroImageUrl,
          filePath: localImg,
          folder: "muschio/notes",
        });
      }
    }
  }

  return tasks;
}

async function saveUrl(task, secureUrl) {
  if (task.model === "brand") {
    return db.brand.updateMany({
      where: { id: task.id, [task.field]: task.previousUrl },
      data: { [task.field]: secureUrl },
    });
  }
  if (task.model === "scentFamily") {
    return db.scentFamily.updateMany({
      where: { id: task.id, imageUrl: task.previousUrl },
      data: { imageUrl: secureUrl },
    });
  }
  if (task.model === "scentProfile") {
    return db.scentProfile.updateMany({
      where: { id: task.id, imageUrl: task.previousUrl },
      data: { imageUrl: secureUrl },
    });
  }
  if (task.model === "note") {
    return db.note.updateMany({
      where: { id: task.id, heroImageUrl: task.previousUrl },
      data: { heroImageUrl: secureUrl },
    });
  }
  throw new Error(`Unknown model ${task.model}`);
}

async function main() {
  const tasks = await collectTasks();
  const byBucket = tasks.reduce((acc, task) => {
    const k = `${task.model}.${task.field}`;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  console.log(JSON.stringify({ apply, totalTasks: tasks.length, byBucket, brandLogosDirExists: fs.existsSync(brandLogosDir) }));

  if (!apply) {
    console.log(JSON.stringify({ sample: tasks.slice(0, 8).map((t) => ({ model: t.model, field: t.field, slug: t.slug, file: path.basename(t.filePath), folder: t.folder })) }));
    return;
  }

  if (!cloud || !key || !secret || process.env.CLOUDINARY_WRITES_ENABLED !== "true") {
    throw new Error("Cloudinary writes are not enabled or credentials are missing");
  }

  let cursor = 0;
  let updated = 0;
  let failed = 0;
  const failures = [];

  async function worker() {
    for (;;) {
      const i = cursor++;
      if (i >= tasks.length) return;
      const task = tasks[i];
      try {
        const secureUrl = await uploadToCloudinary(task.filePath, task.folder, task.slug);
        const result = await saveUrl(task, secureUrl);
        updated += result.count;
      } catch (err) {
        failed++;
        failures.push({ model: task.model, field: task.field, slug: task.slug, error: String(err.message).slice(0, 120) });
        console.error(`FAILED ${task.model}.${task.field} ${task.slug}: ${String(err.message).slice(0, 120)}`);
      }
      if ((i + 1) % 25 === 0 || i + 1 === tasks.length) {
        console.log(`Progress: ${i + 1}/${tasks.length} (updated=${updated}, failed=${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(JSON.stringify({ done: true, total: tasks.length, updated, failed, failures }));
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error("Taxonomy media migration failed:", err.code || err.name, String(err.message).slice(0, 160));
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
