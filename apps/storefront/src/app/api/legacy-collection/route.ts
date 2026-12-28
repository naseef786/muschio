import { prisma } from "@muschio/api";
import { NextRequest, NextResponse } from "next/server";
import { resolveBrandSlug } from "../../../lib/seo-redirects";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const locale = (request.headers.get("x-legacy-locale") || request.nextUrl.searchParams.get("locale")) === "ar" ? "ar" : "en";
  const slug = request.headers.get("x-legacy-slug") || request.nextUrl.searchParams.get("slug") || "";
  if (!/^[a-z0-9-]+$/i.test(slug)) return new NextResponse(null, { status: 404 });
  const collection = await prisma.collection.findUnique({
    where: { slug }, select: { slug: true },
  });
  if (collection) {
    return NextResponse.redirect(new URL(`/${locale}/collections/${collection.slug}`, request.url), 301);
  }
  if (["all", "all-fragrances", "perfumes", "fragrances"].includes(slug.toLowerCase())) {
    return NextResponse.redirect(new URL(`/${locale}/shop`, request.url), 301);
  }
  const alias = resolveBrandSlug(slug);
  const brand = await prisma.brand.findFirst({
    where: { slug: { in: [...new Set([slug, alias])] } },
    select: { slug: true },
  });
  if (!brand) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(new URL(`/${locale}/brands/${brand.slug}`, request.url), 301);
}
