import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";

export const SHOP_PAGE_SIZE = 12;
export type ShopParams = Record<string, string | string[] | undefined>;
export type CatalogBrandType = "NICHE" | "DESIGNER";

export function readShopFilters(params: ShopParams) {
  const value = (key: string) =>
    typeof params[key] === "string" ? params[key].trim().slice(0, 160) : "";
  const money = (key: string) => /^\d{1,8}(\.\d{1,2})?$/.test(value(key)) ? value(key) : "";
  const sort = value("sort");
  const requestedBrandType = value("brandType");
  const requestedAvailability = value("availability");
  const availability: "all" | "in_stock" | "out_of_stock" =
    requestedAvailability === "in_stock" || requestedAvailability === "out_of_stock" ? requestedAvailability : "all";
  return {
    search: value("search"), brand: value("brand"),
    brandType: requestedBrandType === "NICHE" || requestedBrandType === "DESIGNER" ? requestedBrandType : "",
    family: value("family"), profile: value("profile") || value("scentProfile"),
    tag: value("tag") || value("tagSlug"), collection: value("collection"),
    deal: ["1", "true"].includes(value("deal")),
    sort: sort === "name" || sort === "price-asc" || sort === "price-desc" ? sort : "curated" as const,
    availability,
    minPrice: money("minPrice"), maxPrice: money("maxPrice"),
    page: params.page === undefined ? 1 : /^[1-9]\d{0,5}$/.test(value("page")) ? Number(value("page")) : 0,
  };
}

export type ShopFilters = ReturnType<typeof readShopFilters>;
type Option = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  colorHex?: string;
  imageUrl?: string | null;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  productCount?: number;
  isFeatured?: boolean;
};

export type ShopCatalogPage = {
  total: number;
  inStockCount: number;
  outOfStockCount: number;
  highestPrice: number;
  brands: { slug: string; name: string }[];
  brandTypes: { type: CatalogBrandType; brandCount: number; productCount: number }[];
  families: Option[];
  profiles: Option[];
  tags: Option[];
  products: {
    id: string; slug: string; nameEn: string; nameAr: string; brand: string;
    brandType: string; concentration: string; images: string[];
    price: number; compareAtPrice: number | null;
    variants: {
      id: string; sku: string; volume?: string; volumeMl: number;
      sizeLabelEn: string; sizeLabelAr: string; price: number;
      compareAtPrice: number | null; discountPrice: number | null;
      isSampleVial: boolean; isDefault: boolean; stock: number;
    }[];
  }[];
};

export async function getShopCatalogPage(filters: ShopFilters, locale: "ar" | "en"): Promise<ShopCatalogPage> {
  const predicates = [Prisma.sql`p."isPublished"`];
  const matches = (input: string) => Prisma.sql`(lower(o.slug) = lower(${input}) OR o.id = ${input}
    OR lower(o."nameEn") = lower(${input}) OR lower(o."nameAr") = lower(${input}))`;
  if (filters.brand) predicates.push(Prisma.sql`(lower(b.slug) = lower(${filters.brand}) OR lower(b.name) = lower(${filters.brand}))`);
  if (filters.brandType) predicates.push(Prisma.sql`b.type::text = ${filters.brandType}`);
  if (filters.family) predicates.push(Prisma.sql`EXISTS (SELECT 1 FROM "ScentFamily" f WHERE f.id = p."scentFamilyId" AND f.slug = ${filters.family})`);
  if (filters.profile) predicates.push(Prisma.sql`EXISTS (SELECT 1 FROM "ProductScentProfile" r JOIN "ScentProfile" o ON o.id = r."scentProfileId" WHERE r."productId" = p.id AND ${matches(filters.profile)})`);
  if (filters.tag) predicates.push(Prisma.sql`EXISTS (SELECT 1 FROM "ProductTag" r JOIN "Tag" o ON o.id = r."tagId" WHERE r."productId" = p.id AND ${matches(filters.tag)})`);
  if (filters.collection) predicates.push(Prisma.sql`EXISTS (SELECT 1 FROM "ProductCollection" r JOIN "Collection" o ON o.id = r."collectionId" WHERE r."productId" = p.id AND ${matches(filters.collection)})`);
  if (filters.search) {
    const query = `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`;
    predicates.push(Prisma.sql`(
      concat_ws(' ', b.name, p."nameEn", p."nameAr") ILIKE ${query}
      OR EXISTS (SELECT 1 FROM "ProductNote" r JOIN "Note" n ON n.id = r."noteId"
        WHERE r."productId" = p.id AND (n."nameEn" ILIKE ${query} OR n."nameAr" ILIKE ${query}))
      OR EXISTS (SELECT 1 FROM "ProductScentProfile" r JOIN "ScentProfile" o ON o.id = r."scentProfileId"
        WHERE r."productId" = p.id AND (o."nameEn" ILIKE ${query} OR o."nameAr" ILIKE ${query}))
    )`);
  }
  if (filters.deal) predicates.push(Prisma.sql`primary_variant."compareAtPrice" > primary_variant.price`);
  if (filters.minPrice) predicates.push(Prisma.sql`primary_variant.price >= ${filters.minPrice}::numeric`);
  if (filters.maxPrice) predicates.push(Prisma.sql`primary_variant.price <= ${filters.maxPrice}::numeric`);

  const order = {
    curated: Prisma.sql`"isFeatured" DESC, "createdAt" DESC, id`,
    name: locale === "ar" ? Prisma.sql`"nameAr", id` : Prisma.sql`"nameEn", id`,
    "price-asc": Prisma.sql`price ASC NULLS LAST, id`,
    "price-desc": Prisma.sql`price DESC NULLS LAST, id`,
  }[filters.sort] ?? Prisma.sql`"createdAt" DESC, id`;
  const availability = filters.availability === "all" ? Prisma.sql`TRUE`
    : Prisma.sql`"inStock" = ${filters.availability === "in_stock"}`;

  const [result] = await prisma.$queryRaw<ShopCatalogPage[]>`
    WITH matches AS (
      SELECT p.id, p.slug, p."nameEn", p."nameAr", p."isFeatured", p."createdAt",
        p.concentration, p.images[1:2] AS images, b.name AS brand, b.type AS "brandType",
        primary_variant.price, primary_variant."compareAtPrice",
        EXISTS (SELECT 1 FROM "ProductVariant" v JOIN "Inventory" i ON i."variantId" = v.id
          WHERE v."productId" = p.id AND i."sealedQuantity" > i."reservedQuantity"
          AND ((NOT v."isSampleVial" AND (v."volumeMl" = 0 OR v."volumeMl" > 5))
            OR NOT EXISTS (SELECT 1 FROM "ProductVariant" bottle WHERE bottle."productId" = p.id
              AND NOT bottle."isSampleVial" AND (bottle."volumeMl" = 0 OR bottle."volumeMl" > 5)))) AS "inStock"
      FROM "Product" p JOIN "Brand" b ON b.id = p."brandId"
      LEFT JOIN LATERAL (
        SELECT CASE WHEN v."discountPrice" > 0 AND v."discountPrice" < COALESCE(v."compareAtPrice", v.price)
          THEN v."discountPrice" ELSE v.price END AS price,
          COALESCE(v."compareAtPrice", CASE WHEN v."discountPrice" > 0 AND v."discountPrice" < v.price THEN v.price END) AS "compareAtPrice"
        FROM "ProductVariant" v WHERE v."productId" = p.id
        ORDER BY (NOT v."isSampleVial" AND (v."volumeMl" = 0 OR v."volumeMl" > 5)) DESC, price, v.id LIMIT 1
      ) primary_variant ON TRUE
      WHERE ${Prisma.join(predicates, " AND ")}
    ), page AS (
      SELECT * FROM matches WHERE ${availability} ORDER BY ${order}
      LIMIT ${SHOP_PAGE_SIZE} OFFSET ${(filters.page - 1) * SHOP_PAGE_SIZE}
    ), cards AS (
      SELECT page.*, COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', v.id, 'sku', v.sku, 'volume', v.volume,
          'volumeMl', v."volumeMl", 'sizeLabelEn', v."sizeLabelEn", 'sizeLabelAr', v."sizeLabelAr",
          'price', v.price, 'compareAtPrice', v."compareAtPrice", 'discountPrice', v."discountPrice",
          'isDefault', v."isDefault", 'isSampleVial', v."isSampleVial",
          'stock', greatest(0, i."sealedQuantity" - i."reservedQuantity")) ORDER BY v.price, v.id)
        FROM "ProductVariant" v LEFT JOIN "Inventory" i ON i."variantId" = v.id
        WHERE v."productId" = page.id
      ), '[]'::jsonb) AS variants FROM page
    )
    SELECT count(*) FILTER (WHERE ${availability})::int AS total,
      count(*) FILTER (WHERE "inStock")::int AS "inStockCount",
      count(*) FILTER (WHERE NOT "inStock")::int AS "outOfStockCount",
      COALESCE(max(price), 0)::float8 AS "highestPrice",
      (SELECT COALESCE(jsonb_agg(to_jsonb(cards) ORDER BY ${order}), '[]'::jsonb) FROM cards) AS products,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name) ORDER BY b.name), '[]'::jsonb)
        FROM "Brand" b WHERE EXISTS (SELECT 1 FROM "Product" p WHERE p."brandId" = b.id AND p."isPublished")) AS brands,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'type', brand_type.type,
          'brandCount', brand_type."brandCount",
          'productCount', brand_type."productCount"
        ) ORDER BY brand_type.type), '[]'::jsonb)
        FROM (
          SELECT b.type,
            count(DISTINCT b.id)::int AS "brandCount",
            count(p.id)::int AS "productCount"
          FROM "Brand" b
          JOIN "Product" p ON p."brandId" = b.id AND p."isPublished"
          GROUP BY b.type
        ) brand_type) AS "brandTypes",
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'nameEn', "nameEn", 'nameAr', "nameAr")
        ORDER BY "nameEn"), '[]'::jsonb) FROM "ScentFamily") AS families,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', sp.id,
          'slug', sp.slug,
          'nameEn', sp."nameEn",
          'nameAr', sp."nameAr",
          'colorHex', sp."colorHex",
          'imageUrl', sp."imageUrl",
          'descriptionEn', sp."descriptionEn",
          'descriptionAr', sp."descriptionAr",
          'productCount', (
            SELECT count(*)::int
            FROM "ProductScentProfile" r
            JOIN "Product" p ON p.id = r."productId"
            WHERE r."scentProfileId" = sp.id AND p."isPublished"
          )
        ) ORDER BY
          (COALESCE(NULLIF(trim(sp."descriptionEn"), ''), NULLIF(trim(sp."descriptionAr"), '')) IS NOT NULL) DESC,
          (
            SELECT count(*)::int
            FROM "ProductScentProfile" r
            JOIN "Product" p ON p.id = r."productId"
            WHERE r."scentProfileId" = sp.id AND p."isPublished"
          ) DESC,
          sp."sortOrder",
          sp."nameEn"), '[]'::jsonb)
        FROM "ScentProfile" sp WHERE sp."isFeatured") AS profiles,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'nameEn', "nameEn", 'nameAr', "nameAr", 'isFeatured', "isFeatured")
        ORDER BY "nameEn"), '[]'::jsonb) FROM "Tag") AS tags
    FROM matches
  `;
  if (!result) throw new Error("Shop catalog query returned no summary");
  return result;
}
