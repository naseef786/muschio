import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";

type CatalogKind = "product" | "brand" | "note";

export function validateCatalogSlug(value: unknown): string {
  if (typeof value !== "string" || !/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(value.trim())) {
    throw new ApiError(400, "INVALID_INPUT", "SEO URL must contain words or numbers separated by hyphens.");
  }
  return value.trim().toLowerCase();
}

export async function recordCatalogSlugChange(tx: Prisma.TransactionClient, kind: CatalogKind, id: string, previous: string, next: string) {
  if (previous === next) return;
  const collision = kind === "product" ? await tx.product.findUnique({ where: { slug: next }, select: { id: true } })
    : kind === "brand" ? await tx.brand.findUnique({ where: { slug: next }, select: { id: true } })
    : await tx.note.findUnique({ where: { slugEn: next }, select: { id: true } });
  if (collision && collision.id !== id) throw new ApiError(409, "SLUG_CONFLICT", "This SEO URL is already in use.");
  await tx.businessEvent.create({ data: {
    eventName: "CATALOG_SLUG_CHANGED", aggregateType: `SEO_REDIRECT_${kind.toUpperCase()}`,
    aggregateId: previous, payload: { id },
  } });
}

export async function getCatalogSlugRedirect(kind: CatalogKind, previous: string): Promise<string | null> {
  const event = await prisma.businessEvent.findFirst({
    where: { aggregateType: `SEO_REDIRECT_${kind.toUpperCase()}`, aggregateId: previous.toLowerCase() },
    orderBy: { createdAt: "desc" },
  });
  const id = (event?.payload as { id?: string } | null)?.id;
  if (!id) return null;
  // Resolve to the current slug so multiple renames never form redirect chains.
  if (kind === "product") {
    const item = await prisma.product.findUnique({ where: { id }, select: { slug: true, isPublished: true } });
    return item?.isPublished ? item.slug : null;
  }
  if (kind === "note") {
    const item = await prisma.note.findUnique({ where: { id }, select: { slugEn: true, status: true } });
    return item?.status === "PUBLISHED" ? item.slugEn : null;
  }
  return (await prisma.brand.findUnique({ where: { id }, select: { slug: true } }))?.slug || null;
}
