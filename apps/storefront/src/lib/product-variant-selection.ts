type AvailableVariant = { isDefault?: boolean; availableQuantity?: number; stockQuantity?: number; stock?: number };

// Used by both the initial product view and the offer described to search engines.
export function selectInitialProductVariant<T extends AvailableVariant>(variants: T[]): T | undefined {
  const available = (variant: T) => (variant.availableQuantity ?? variant.stockQuantity ?? variant.stock ?? 0) > 0;
  return variants.find((variant) => variant.isDefault && available(variant))
    || variants.find((variant) => variant.isDefault)
    || variants.find(available)
    || variants[0];
}
