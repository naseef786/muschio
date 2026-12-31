import type { MetadataRoute } from "next";
import { prisma } from "@muschio/api";
import { SITE_URL } from "../lib/site-url";
import { languageAlternates } from "../lib/page-metadata";
import { additionalCuratedCollections, getCuratedDirectory } from "../lib/curated-collections";

// Catalog URLs must be resolved at request time; build-time database outages
// must not freeze an incomplete sitemap into the deployed static output.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [];
  const locales = ["en", "ar"];

  // Static high-priority pages
  const staticPages = [
    { path: "", priority: 1.0, changeFrequency: "daily" as const },
    { path: "/shop", priority: 0.9, changeFrequency: "daily" as const },
    { path: "/collections", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/brands", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/notes", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/discover/sets", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/discover/ai", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/about", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/contact", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/guide", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/delivery", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/journal", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/terms", priority: 0.4, changeFrequency: "yearly" as const },
    { path: "/privacy", priority: 0.4, changeFrequency: "yearly" as const },
  ];

  for (const page of staticPages) {
    for (const locale of locales) {
      routes.push({
        url: `${SITE_URL}/${locale}${page.path}`,
        changeFrequency: page.changeFrequency,
        priority: page.priority,
        alternates: {
          languages: languageAlternates(page.path),
        },
      });
    }
  }

  // Dynamic Product Pages from Database
  try {
    const products = await prisma.product.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    });

    for (const p of products) {
      const encodedSlug = encodeURIComponent(p.slug);
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}/product/${encodedSlug}`,
          lastModified: p.updatedAt || new Date(),
          changeFrequency: "weekly",
          priority: 0.9,
          alternates: {
            languages: languageAlternates(`/product/${encodedSlug}`),
          },
        });
      }
    }
  } catch (err) {
    throw err;
  }

  // Collections with published products have indexable landing pages.
  const collections = await prisma.collection.findMany({
    where: { products: { some: { product: { isPublished: true } } } },
    select: { slug: true, nameEn: true, updatedAt: true },
  });
  for (const collection of collections) {
    const path = `/collections/${encodeURIComponent(collection.slug)}`;
    for (const locale of locales) {
      routes.push({
        url: `${SITE_URL}/${locale}${path}`,
        lastModified: collection.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: languageAlternates(path) },
      });
    }
  }
  {
    for (const collection of additionalCuratedCollections(collections, await getCuratedDirectory())) {
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}${collection.href}`,
          changeFrequency: "weekly",
          priority: 0.8,
          alternates: { languages: languageAlternates(collection.href) },
        });
      }
    }
  }

  // Dynamic Brand Pages from Database (only brands with published products)
  try {
    const brands = await prisma.brand.findMany({
      where: { products: { some: { isPublished: true } } },
      select: { slug: true, updatedAt: true },
    });

    for (const b of brands) {
      const encodedSlug = encodeURIComponent(b.slug);
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}/brands/${encodedSlug}`,
          lastModified: b.updatedAt || new Date(),
          changeFrequency: "weekly",
          priority: 0.8,
          alternates: {
            languages: languageAlternates(`/brands/${encodedSlug}`),
          },
        });
      }
    }
  } catch (err) {
    throw err;
  }

  // Dynamic Note Pages from Database
  try {
    const notes = await prisma.note.findMany({
      where: { status: "PUBLISHED" },
      select: { slugEn: true, updatedAt: true },
    });

    for (const n of notes) {
      if (!n.slugEn) continue;
      const encodedSlug = encodeURIComponent(n.slugEn);
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}/notes/${encodedSlug}`,
          lastModified: n.updatedAt || new Date(),
          changeFrequency: "weekly",
          priority: 0.7,
          alternates: {
            languages: languageAlternates(`/notes/${encodedSlug}`),
          },
        });
      }
    }
  } catch (err) {
    throw err;
  }

  // Dynamic Scent Profile Pages from Database
  try {
    const profiles = await prisma.scentProfile.findMany({
      select: { slug: true, updatedAt: true },
    });

    for (const p of profiles) {
      if (!p.slug) continue;
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}/scent-profile/${p.slug}`,
          lastModified: p.updatedAt || new Date(),
          changeFrequency: "weekly",
          priority: 0.85,
          alternates: {
            languages: languageAlternates(`/scent-profile/${p.slug}`),
          },
        });
      }
    }
  } catch (err) {
    throw err;
  }

  // Published journal articles from the database
  try {
    const posts = await prisma.blogPost.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    });

    for (const post of posts) {
      for (const locale of locales) {
        routes.push({
          url: `${SITE_URL}/${locale}/journal/${post.slug}`,
          lastModified: post.updatedAt,
          changeFrequency: "weekly",
          priority: 0.8,
          alternates: {
            languages: languageAlternates(`/journal/${post.slug}`),
          },
        });
      }
    }
  } catch (err) {
    throw err;
  }

  return routes;
}
