/** Product image URLs persisted by Muschio. */
export function isProductImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const url = value.trim();
  if (!url) return false;
  if (url.startsWith("/")) return !url.startsWith("//");
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function normalizeProductImageUrls(input: unknown, fallback = "/product-placeholder.svg"): string[] {
  const values = Array.isArray(input) ? input : input == null ? [] : [input];
  const unique: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const url = value.trim();
    if (!isProductImageUrl(url) || unique.includes(url)) continue;
    unique.push(url);
  }
  return unique.length ? unique : [fallback];
}
