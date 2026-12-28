import assets from "./brand-logo-assets.json";

const bundledLogos = new Set<string>(assets);

export function isValidBrandLogoUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return (/^https:\/\//i.test(trimmed) || /^\/(?!\/)/.test(trimmed)) &&
    !/images\.unsplash\.com|product-placeholder\.svg/i.test(trimmed);
}

export function resolveBrandLogo(slug: string, managedUrl?: string | null) {
  if (isValidBrandLogoUrl(managedUrl)) return managedUrl.trim();
  return bundledLogos.has(slug) ? `/brand/logos/${slug}.webp` : undefined;
}
