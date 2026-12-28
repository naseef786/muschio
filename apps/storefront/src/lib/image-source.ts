export function safeImageSource(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

// Hosts configured in next.config.mjs can use the Next image optimizer.
export function needsUnoptimizedImage(source: string): boolean {
  if (!source.startsWith("https:")) return false;
  const host = new URL(source).hostname;
  return !["images.unsplash.com", "media.muschio.luxury", "res.cloudinary.com"].includes(host);
}
