import type { ImageLoaderProps } from "next/image";

const CLOUDINARY_TRANSFORM_TOKEN =
  /^(?:a|ac|af|ar|b|bo|br|c|co|cs|d|dl|dn|dpr|du|e|eo|f|fl|fn|fp|g|h|if|ki|l|o|p|pg|q|r|so|t|u|vc|vs|w|x|y|z)_/;

function isCloudinaryTransformSegment(segment: string): boolean {
  if (!segment || /^v\d+$/.test(segment)) return false;
  return segment
    .split(",")
    .every((token) => CLOUDINARY_TRANSFORM_TOKEN.test(token));
}

function buildCloudinaryUrl(src: string, width: number): string {
  const marker = "/image/upload/";
  const markerIndex = src.indexOf(marker);
  if (markerIndex === -1) return src;

  const prefix = src.slice(0, markerIndex + marker.length);
  const rest = src.slice(markerIndex + marker.length);
  if (!rest) return src;

  const slashIndex = rest.indexOf("/");
  if (slashIndex !== -1) {
    const firstSegment = rest.slice(0, slashIndex);
    if (isCloudinaryTransformSegment(firstSegment)) {
      const preserved = firstSegment
        .split(",")
        .filter(
          (token) =>
            !token.startsWith("w_") &&
            !token.startsWith("h_") &&
            !token.startsWith("q_") &&
            !token.startsWith("f_"),
        );
      const hasCrop = preserved.some((token) => token.startsWith("c_"));
      if (!hasCrop) preserved.push("c_limit");
      preserved.push("f_auto", "q_auto", `w_${width}`);
      return `${prefix}${preserved.join(",")}/${rest.slice(slashIndex + 1)}`;
    }
  }

  return `${prefix}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

function buildUnsplashUrl(url: URL, width: number, quality?: number): string {
  url.searchParams.set("auto", "format");
  if (!url.searchParams.has("fit")) {
    url.searchParams.set("fit", "max");
  }
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", String(quality || 75));
  return url.toString();
}

export default function imageLoader({
  src,
  width,
  quality,
}: ImageLoaderProps): string {
  if (
    !src ||
    src.startsWith("/") ||
    src.startsWith("data:") ||
    src.startsWith("blob:")
  ) {
    return src;
  }

  let parsed: URL;
  try {
    parsed = new URL(src);
  } catch {
    return src;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return src;
  }

  if (parsed.pathname.toLowerCase().endsWith(".svg")) {
    return src;
  }

  if (parsed.hostname === "res.cloudinary.com") {
    return buildCloudinaryUrl(src, width);
  }

  if (parsed.hostname === "images.unsplash.com") {
    return buildUnsplashUrl(parsed, width, quality);
  }

  return src;
}
