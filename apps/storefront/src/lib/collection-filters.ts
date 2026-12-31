import { collectionPageNumber } from "./collection-pagination";
import type {
  CatalogAvailabilityFilter,
  CatalogBrandTypeOption,
  CatalogFilterOption,
} from "../components/CatalogFilterBottomSheet";

export type CollectionSortOption = "curated" | "price-asc" | "price-desc" | "name";

export interface CollectionProductFilters {
  q: string;
  brand: string;
  brandType: "" | "NICHE" | "DESIGNER";
  family: string;
  availability: CatalogAvailabilityFilter;
  minPrice: string;
  maxPrice: string;
  sort: CollectionSortOption;
  page: number;
}

export interface CollectionFilterableProduct<TCard = any> {
  card: TCard;
  searchText: string;
  brandSlug: string;
  brandName: string;
  brandType: "NICHE" | "DESIGNER";
  familySlug: string | null;
  familyNameEn: string | null;
  familyNameAr: string | null;
  minPrice: number;
  inStock: boolean;
  nameSort: string;
}

export interface CollectionBrandOption {
  slug: string;
  name: string;
  count: number;
}

export interface CollectionFilteredResult<TCard = any> {
  total: number;
  totalUnfiltered: number;
  products: TCard[];
  brands: CollectionBrandOption[];
  brandTypes: CatalogBrandTypeOption[];
  families: CatalogFilterOption[];
  inStockCount: number;
  outOfStockCount: number;
  highestPrice: number;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return "";
  return typeof value === "string" ? value.trim() : "";
}

function sanitizePrice(value: string): string {
  return /^\d{1,8}(\.\d{1,2})?$/.test(value) ? value : "";
}

export function parseCollectionFilters(
  raw: Record<string, string | string[] | undefined>,
): CollectionProductFilters {
  const page = collectionPageNumber(raw.page);
  const rawBrandType = firstParam(raw.brandType).toUpperCase();
  const rawAvailability = firstParam(raw.availability).toLowerCase();
  const rawSort = firstParam(raw.sort).toLowerCase();

  return {
    q: firstParam(raw.q).slice(0, 120),
    brand: firstParam(raw.brand).toLowerCase().slice(0, 120),
    brandType:
      rawBrandType === "NICHE" || rawBrandType === "DESIGNER" ? rawBrandType : "",
    family: firstParam(raw.family).toLowerCase().slice(0, 120),
    availability:
      rawAvailability === "in_stock" || rawAvailability === "out_of_stock"
        ? rawAvailability
        : "all",
    minPrice: sanitizePrice(firstParam(raw.minPrice)),
    maxPrice: sanitizePrice(firstParam(raw.maxPrice)),
    sort:
      rawSort === "price-asc" || rawSort === "price-desc" || rawSort === "name"
        ? rawSort
        : "curated",
    page,
  };
}

export function hasActiveCollectionFilters(filters: CollectionProductFilters): boolean {
  return Boolean(
    filters.q ||
      filters.brand ||
      filters.brandType ||
      filters.family ||
      filters.availability !== "all" ||
      filters.minPrice ||
      filters.maxPrice ||
      filters.sort !== "curated",
  );
}

export function countActiveCollectionFilters(filters: CollectionProductFilters): number {
  let count = 0;
  if (filters.brand) count++;
  if (filters.brandType) count++;
  if (filters.family) count++;
  if (filters.availability !== "all") count++;
  if (filters.minPrice || filters.maxPrice) count++;
  return count;
}

export function buildCollectionHref(
  basePath: string,
  filters: CollectionProductFilters,
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.brandType) params.set("brandType", filters.brandType);
  if (filters.family) params.set("family", filters.family);
  if (filters.availability !== "all") params.set("availability", filters.availability);
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.sort !== "curated") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function filterAndSortCollectionProducts<TCard>(
  items: CollectionFilterableProduct<TCard>[],
  filters: CollectionProductFilters,
  pageSize: number,
): CollectionFilteredResult<TCard> {
  const brandMap = new Map<string, CollectionBrandOption>();
  const familyMap = new Map<string, CatalogFilterOption>();
  const brandTypeBrands = { NICHE: new Set<string>(), DESIGNER: new Set<string>() };
  const brandTypeCounts = { NICHE: 0, DESIGNER: 0 };
  let inStockCount = 0;
  let outOfStockCount = 0;
  let highestPrice = 0;

  for (const item of items) {
    if (item.minPrice > highestPrice) highestPrice = item.minPrice;
    if (item.inStock) inStockCount++;
    else outOfStockCount++;

    brandTypeCounts[item.brandType] += 1;
    brandTypeBrands[item.brandType].add(item.brandSlug);

    const existingBrand = brandMap.get(item.brandSlug);
    if (existingBrand) existingBrand.count += 1;
    else brandMap.set(item.brandSlug, { slug: item.brandSlug, name: item.brandName, count: 1 });

    if (item.familySlug && item.familyNameEn) {
      const existingFamily = familyMap.get(item.familySlug);
      if (existingFamily) {
        existingFamily.productCount = (existingFamily.productCount || 0) + 1;
      } else {
        familyMap.set(item.familySlug, {
          slug: item.familySlug,
          nameEn: item.familyNameEn,
          nameAr: item.familyNameAr || item.familyNameEn,
          productCount: 1,
        });
      }
    }
  }

  const minPriceNum = filters.minPrice ? Number(filters.minPrice) : null;
  const maxPriceNum = filters.maxPrice ? Number(filters.maxPrice) : null;
  const queryLower = filters.q.trim().toLowerCase();
  const queryTokens = queryLower ? queryLower.split(/\s+/).filter(Boolean) : [];

  const filtered = items.filter((item) => {
    if (queryTokens.length > 0 && !queryTokens.every((t) => item.searchText.includes(t))) {
      return false;
    }
    if (filters.brand && item.brandSlug !== filters.brand) return false;
    if (filters.brandType && item.brandType !== filters.brandType) return false;
    if (filters.family && item.familySlug !== filters.family) return false;
    if (filters.availability === "in_stock" && !item.inStock) return false;
    if (filters.availability === "out_of_stock" && item.inStock) return false;
    if (minPriceNum !== null && Number.isFinite(minPriceNum) && item.minPrice < minPriceNum) {
      return false;
    }
    if (maxPriceNum !== null && Number.isFinite(maxPriceNum) && item.minPrice > maxPriceNum) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (filters.sort === "price-asc") {
    sorted.sort((a, b) => a.minPrice - b.minPrice || a.nameSort.localeCompare(b.nameSort));
  } else if (filters.sort === "price-desc") {
    sorted.sort((a, b) => b.minPrice - a.minPrice || a.nameSort.localeCompare(b.nameSort));
  } else if (filters.sort === "name") {
    sorted.sort((a, b) => a.nameSort.localeCompare(b.nameSort));
  }

  const start = (filters.page - 1) * pageSize;
  const products = sorted.slice(start, start + pageSize).map((item) => item.card);

  const brandTypes: CatalogBrandTypeOption[] = (["NICHE", "DESIGNER"] as const)
    .filter((type) => brandTypeCounts[type] > 0)
    .map((type) => ({
      type,
      brandCount: brandTypeBrands[type].size,
      productCount: brandTypeCounts[type],
    }));

  return {
    total: sorted.length,
    totalUnfiltered: items.length,
    products,
    brands: Array.from(brandMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    brandTypes,
    families: Array.from(familyMap.values()).sort((a, b) => a.nameEn.localeCompare(b.nameEn)),
    inStockCount,
    outOfStockCount,
    highestPrice: Math.ceil(highestPrice),
  };
}
