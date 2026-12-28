import { prisma } from "@muschio/api";
import { cache } from "react";
import { safeImageSource } from "./image-source";

export const getCatalogHero = cache(async () => {
  const products = await prisma.product.findMany({
    where: { isPublished: true },
    orderBy: [{ isFeatured: "desc" }, { isNewArrival: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: 32,
    select: { slug: true, nameEn: true, nameAr: true, concentration: true, images: true,
      brand: { select: { name: true } } },
  });
  for (const product of products) {
    const image = product.images.map(safeImageSource)
      .find((url) => url && !url.toLowerCase().includes("placeholder"));
    if (image) return { ...product, image };
  }
  return products[0] ? { ...products[0], image: null } : null;
});
