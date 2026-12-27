import { prisma } from "@muschio/api";
import { NextRequest, NextResponse } from "next/server";
import { resolveProductSlug } from "../../../lib/seo-redirects";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const locale = (request.headers.get("x-legacy-locale") || request.nextUrl.searchParams.get("locale")) === "ar" ? "ar" : "en";
  const slug = request.headers.get("x-legacy-slug") || request.nextUrl.searchParams.get("slug") || "";
  if (!/^[a-z0-9-]+$/i.test(slug)) return new NextResponse(null, { status: 404 });
  const candidates = [...new Set([slug, resolveProductSlug(slug)])];
  const products = await prisma.product.findMany({
    where: { isPublished: true, slug: { in: candidates } },
    select: { slug: true },
  });
  const product = candidates.map((candidate) => products.find((item) => item.slug === candidate)).find(Boolean);
  if (!product) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(new URL(`/${locale}/product/${product.slug}`, request.url), 301);
}
