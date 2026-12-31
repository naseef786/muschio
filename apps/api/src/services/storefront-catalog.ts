/** Public catalog projection: no cost prices, warehouse counts, or reservation records. */
export function storefrontProduct(product: any) {
  return {
    id: product.id,
    slug: product.slug,
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    descriptionEn: product.descriptionEn,
    descriptionAr: product.descriptionAr,
    concentration: product.concentration,
    gender: product.gender,
    images: product.images || [],
    brand: {
      name: product.brand?.name || "Haute Niche",
      slug: product.brand?.slug || "niche",
      type: product.brand?.type || "NICHE",
      countryOfOrigin: product.brand?.countryOfOrigin || null,
    },
    countryOfOrigin: product.countryOfOrigin || product.brand?.countryOfOrigin || null,
    origin: product.countryOfOrigin || product.brand?.countryOfOrigin || null,
    sillage: product.sillage || null,
    longevity: product.longevity || null,
    perfumer: product.perfumer || null,
    perfumerBio: product.perfumerBio || null,
    ratingAverage: product.ratingAverage ? Number(product.ratingAverage) : 5.0,
    ratingCount: product.ratingCount ? Number(product.ratingCount) : 0,
    scentFamily: product.scentFamily
      ? {
          slug: product.scentFamily.slug,
          nameEn: product.scentFamily.nameEn,
          nameAr: product.scentFamily.nameAr,
        }
      : null,
    variants: product.variants.map((variant: any) => {
      const stock = Math.max(
        0,
        (variant.inventory?.sealedQuantity || 0) -
          (variant.inventory?.reservedQuantity || 0),
      );
      const basePriceNum = Number(variant.price);
      const rawCompareAt = variant.compareAtPrice ? Number(variant.compareAtPrice) : null;
      const rawDiscount = variant.discountPrice ? Number(variant.discountPrice) : null;
      const hasValidDiscountPrice = rawDiscount !== null && rawDiscount > 0 && rawDiscount < basePriceNum;
      // Always match checkout.service.ts effectiveVariantPrice() so displayed price === charged price
      const effectiveSellingPrice = hasValidDiscountPrice ? rawDiscount : basePriceNum;
      const regPrice =
        rawCompareAt !== null && rawCompareAt > effectiveSellingPrice ? rawCompareAt : basePriceNum;
      const discPrice = hasValidDiscountPrice
        ? rawDiscount
        : rawCompareAt !== null && rawCompareAt > basePriceNum
          ? basePriceNum
          : null;
      const effectiveCompareAt =
        rawCompareAt !== null && rawCompareAt > effectiveSellingPrice
          ? rawCompareAt
          : hasValidDiscountPrice
            ? basePriceNum
            : null;

      return {
        id: variant.id,
        sku: variant.sku,
        volume: variant.volume || (variant.volumeMl ? `${variant.volumeMl}ml` : variant.sizeLabelEn),
        volumeMl: variant.volumeMl || null,
        sizeLabelEn: variant.sizeLabelEn,
        sizeLabelAr: variant.sizeLabelAr,
        basePrice: effectiveCompareAt || regPrice,
        regularPrice: regPrice,
        originalPrice: regPrice,
        price: effectiveSellingPrice,
        compareAtPrice: effectiveCompareAt,
        discountPrice: discPrice,
        salePrice: discPrice,
        stock: stock,
        stockQuantity: stock,
        warehouse: variant.warehouse || "DXB-MAIN",
        isDefault: Boolean(variant.isDefault),
        isSampleVial: variant.isSampleVial,
        availableQuantity: variant.isSampleVial ? 0 : stock,
      };
    }),
    notes: (product.notes || []).map((relation: any) => ({
      nameEn: relation.note.nameEn,
      nameAr: relation.note.nameAr,
      position: relation.position,
      slug: relation.note.slugEn,
    })),
    tags: (product.tags || []).map((relation: any) => ({
      id: relation.tag?.id || relation.id,
      nameEn: relation.tag?.nameEn || relation.nameEn,
      nameAr: relation.tag?.nameAr || relation.nameAr,
      slug: relation.tag?.slug || relation.slug,
      colorHex: relation.tag?.colorHex || relation.colorHex || "#171717",
      isFeatured: Boolean(relation.tag?.isFeatured ?? relation.isFeatured),
    })),
    scentProfiles: (product.scentProfiles || []).map((relation: any) => ({
      id: relation.scentProfile?.id || relation.id,
      nameEn: relation.scentProfile?.nameEn || relation.nameEn,
      nameAr: relation.scentProfile?.nameAr || relation.nameAr,
      slug: relation.scentProfile?.slug || relation.slug,
      descriptionEn: relation.scentProfile?.descriptionEn ?? relation.descriptionEn ?? null,
      descriptionAr: relation.scentProfile?.descriptionAr ?? relation.descriptionAr ?? null,
      imageUrl: relation.scentProfile?.imageUrl ?? relation.imageUrl ?? null,
      colorHex: relation.scentProfile?.colorHex || relation.colorHex || "#78350f",
      isFeatured: Boolean(relation.scentProfile?.isFeatured ?? relation.isFeatured ?? true),
      sortOrder: Number(relation.scentProfile?.sortOrder ?? relation.sortOrder ?? 0),
    })),
  };
}
