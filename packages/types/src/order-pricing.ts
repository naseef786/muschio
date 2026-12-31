export interface OrderDiscountEntry {
  code?: string | null;
  nameEn?: string | null;
  nameAr?: string | null;
  labelEn?: string | null;
  labelAr?: string | null;
  type?: string | null;
  discountAmount?: number | string | null;
  amount?: number | string | null;
}

export interface NormalizedOrderDiscount {
  code: string | null;
  labelEn: string | null;
  labelAr: string | null;
  type: string | null;
  amountMinor: number;
  amount: string;
}

export interface OrderPricingInput {
  currency?: string | null;
  subtotal?: number | string | null;
  discountAmount?: number | string | null;
  discountCode?: string | null;
  discountLabelEn?: string | null;
  discountLabelAr?: string | null;
  discountType?: string | null;
  shippingAmount?: number | string | null;
  codFeeAmount?: number | string | null;
  taxAmount?: number | string | null;
  taxRatePercent?: number | string | null;
  taxInclusive?: boolean | null;
  totalAmount?: number | string | null;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  status?: string | null;
  appliedPromotions?: OrderDiscountEntry[] | null;
  appliedDiscounts?: OrderDiscountEntry[] | null;
  shippingAddress?: { country?: string | null; countryCode?: string | null } | null;
  market?: { code?: string | null; taxRatePercent?: number | string | null } | null;
}

export interface OrderPricingSummary {
  currency: string;
  subtotalMinor: number;
  subtotal: string;
  subtotalNumber: number;
  discountMinor: number;
  discount: string;
  discountNumber: number;
  hasDiscount: boolean;
  discountCode: string | null;
  discountLabelEn: string | null;
  discountLabelAr: string | null;
  discountType: string | null;
  discounts: NormalizedOrderDiscount[];
  shippingMinor: number;
  shipping: string;
  shippingNumber: number;
  isFreeShipping: boolean;
  codFeeMinor: number;
  codFee: string;
  codFeeNumber: number;
  hasCodFee: boolean;
  taxRatePercent: string;
  taxRateNumber: number;
  taxInclusive: boolean;
  taxMinor: number;
  tax: string;
  taxNumber: number;
  totalMinor: number;
  total: string;
  totalNumber: number;
  isPaid: boolean;
  isCod: boolean;
}

export interface OrderItemPricingInput {
  quantity?: number | string | null;
  unitPrice?: number | string | null;
  totalPrice?: number | string | null;
  originalUnitPrice?: number | string | null;
  originalTotalPrice?: number | string | null;
  compareAtPrice?: number | string | null;
}

export interface OrderItemPricing {
  quantity: number;
  unitPriceMinor: number;
  unitPrice: string;
  unitPriceNumber: number;
  totalPriceMinor: number;
  totalPrice: string;
  totalPriceNumber: number;
  originalUnitPriceMinor: number | null;
  originalUnitPrice: string | null;
  originalUnitPriceNumber: number | null;
  originalTotalPriceMinor: number | null;
  originalTotalPrice: string | null;
  originalTotalPriceNumber: number | null;
  itemDiscountMinor: number;
  isDiscounted: boolean;
}

export function toMinorUnits(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromMinorUnits(minor: number): string {
  return (minor / 100).toFixed(2);
}

export function resolveOrderTaxRatePercent(order: OrderPricingInput): number {
  const explicit = Number(order.taxRatePercent ?? order.market?.taxRatePercent);
  if (Number.isFinite(explicit) && explicit >= 0 && explicit <= 100) {
    return explicit;
  }
  const country = String(
    order.market?.code ||
      order.shippingAddress?.countryCode ||
      order.shippingAddress?.country ||
      "AE",
  ).toUpperCase();
  if (country === "SA" || country === "KSA") return 15;
  if (country === "KW" || country === "QA") return 0;
  return 5;
}

export function computeOrderPricingSummary(order: OrderPricingInput): OrderPricingSummary {
  const currency = String(order.currency || "AED").toUpperCase();
  const totalMinor = Math.max(0, toMinorUnits(order.totalAmount));
  const rawSubtotalMinor =
    order.subtotal !== undefined && order.subtotal !== null
      ? toMinorUnits(order.subtotal)
      : totalMinor;
  const subtotalMinor = Math.max(0, rawSubtotalMinor);
  const rawDiscountMinor =
    order.discountAmount !== undefined && order.discountAmount !== null
      ? Math.max(0, toMinorUnits(order.discountAmount))
      : 0;
  const shippingMinor = Math.max(0, toMinorUnits(order.shippingAmount));

  const paymentMethod = String(order.paymentMethod || "").toUpperCase();
  const paymentStatus = String(order.paymentStatus || "").toUpperCase();
  const status = String(order.status || "").toUpperCase();
  const isCod = paymentMethod === "CASH_ON_DELIVERY" || paymentMethod === "COD";
  const isPaid =
    paymentStatus === "CAPTURED" ||
    paymentStatus === "PARTIALLY_REFUNDED" ||
    paymentStatus === "REFUNDED" ||
    ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "REFUNDED"].includes(
      status,
    );

  // Normalize applied discount entries without inventing placeholders for historical orders
  const rawEntries = Array.isArray(order.appliedDiscounts)
    ? order.appliedDiscounts
    : Array.isArray(order.appliedPromotions)
      ? order.appliedPromotions
      : [];

  const discounts: NormalizedOrderDiscount[] = rawEntries
    .map((entry) => {
      const amountMinor = Math.max(
        0,
        toMinorUnits(entry.discountAmount ?? entry.amount ?? 0),
      );
      const code = entry.code ? String(entry.code).trim().toUpperCase() : null;
      const labelEn = entry.labelEn || entry.nameEn ? String(entry.labelEn || entry.nameEn).trim() : null;
      const labelAr = entry.labelAr || entry.nameAr ? String(entry.labelAr || entry.nameAr).trim() : null;
      const type = entry.type ? String(entry.type).trim().toUpperCase() : null;
      return {
        code: code || null,
        labelEn: labelEn || null,
        labelAr: labelAr || null,
        type: type || null,
        amountMinor,
        amount: fromMinorUnits(amountMinor),
      };
    })
    .filter((d) => d.amountMinor > 0 || Boolean(d.code) || Boolean(d.labelEn) || Boolean(d.labelAr));

  const sumEntryDiscounts = discounts.reduce((sum, d) => sum + d.amountMinor, 0);
  const discountMinor = rawDiscountMinor > 0 ? rawDiscountMinor : sumEntryDiscounts;
  const hasDiscount = discountMinor > 0;

  // Derive COD service fee deterministically when not explicitly provided
  let codFeeMinor = 0;
  if (order.codFeeAmount !== undefined && order.codFeeAmount !== null) {
    codFeeMinor = Math.max(0, toMinorUnits(order.codFeeAmount));
  } else if (isCod) {
    const rawCodDiff = totalMinor - (subtotalMinor - discountMinor + shippingMinor);
    codFeeMinor = rawCodDiff > 1 ? rawCodDiff : 0;
  }

  const taxRateNumber = resolveOrderTaxRatePercent(order);
  const taxInclusive = order.taxInclusive !== false;
  let taxMinor: number;
  if (order.taxAmount !== undefined && order.taxAmount !== null) {
    taxMinor = Math.max(0, toMinorUnits(order.taxAmount));
  } else if (taxRateNumber > 0) {
    const taxableBaseMinor = Math.max(0, subtotalMinor - discountMinor);
    taxMinor = taxInclusive
      ? Math.round(taxableBaseMinor - taxableBaseMinor / (1 + taxRateNumber / 100))
      : Math.round((taxableBaseMinor * taxRateNumber) / 100);
  } else {
    taxMinor = 0;
  }

  const primaryDiscount = discounts[0] || null;
  const discountCode =
    (order.discountCode ? String(order.discountCode).trim().toUpperCase() : null) ||
    primaryDiscount?.code ||
    null;
  const discountLabelEn =
    (order.discountLabelEn ? String(order.discountLabelEn).trim() : null) ||
    primaryDiscount?.labelEn ||
    null;
  const discountLabelAr =
    (order.discountLabelAr ? String(order.discountLabelAr).trim() : null) ||
    primaryDiscount?.labelAr ||
    null;
  const discountType =
    (order.discountType ? String(order.discountType).trim().toUpperCase() : null) ||
    primaryDiscount?.type ||
    null;

  return {
    currency,
    subtotalMinor,
    subtotal: fromMinorUnits(subtotalMinor),
    subtotalNumber: subtotalMinor / 100,
    discountMinor,
    discount: fromMinorUnits(discountMinor),
    discountNumber: discountMinor / 100,
    hasDiscount,
    discountCode: hasDiscount ? discountCode : null,
    discountLabelEn: hasDiscount ? discountLabelEn : null,
    discountLabelAr: hasDiscount ? discountLabelAr : null,
    discountType: hasDiscount ? discountType : null,
    discounts: hasDiscount ? discounts : [],
    shippingMinor,
    shipping: fromMinorUnits(shippingMinor),
    shippingNumber: shippingMinor / 100,
    isFreeShipping: shippingMinor === 0,
    codFeeMinor,
    codFee: fromMinorUnits(codFeeMinor),
    codFeeNumber: codFeeMinor / 100,
    hasCodFee: codFeeMinor > 0,
    taxRatePercent: taxRateNumber.toFixed(2).replace(/\.00$/, ""),
    taxRateNumber,
    taxInclusive,
    taxMinor,
    tax: fromMinorUnits(taxMinor),
    taxNumber: taxMinor / 100,
    totalMinor,
    total: fromMinorUnits(totalMinor),
    totalNumber: totalMinor / 100,
    isPaid,
    isCod,
  };
}

export function computeOrderItemPricing(item: OrderItemPricingInput): OrderItemPricing {
  const quantity = Math.max(1, Number(item.quantity || 1));
  const rawTotalMinor =
    item.totalPrice !== undefined && item.totalPrice !== null
      ? toMinorUnits(item.totalPrice)
      : toMinorUnits(item.unitPrice) * quantity;
  const totalPriceMinor = Math.max(0, rawTotalMinor);
  const unitPriceMinor =
    item.unitPrice !== undefined && item.unitPrice !== null
      ? Math.max(0, toMinorUnits(item.unitPrice))
      : Math.round(totalPriceMinor / quantity);

  const rawOrigUnit = item.originalUnitPrice ?? item.compareAtPrice;
  const rawOrigTotal = item.originalTotalPrice;
  let originalUnitPriceMinor: number | null =
    rawOrigUnit !== undefined && rawOrigUnit !== null && Number(rawOrigUnit) > 0
      ? toMinorUnits(rawOrigUnit)
      : null;
  let originalTotalPriceMinor: number | null =
    rawOrigTotal !== undefined && rawOrigTotal !== null && Number(rawOrigTotal) > 0
      ? toMinorUnits(rawOrigTotal)
      : null;

  if (originalUnitPriceMinor !== null && originalTotalPriceMinor === null) {
    originalTotalPriceMinor = originalUnitPriceMinor * quantity;
  } else if (originalTotalPriceMinor !== null && originalUnitPriceMinor === null) {
    originalUnitPriceMinor = Math.round(originalTotalPriceMinor / quantity);
  }

  const isDiscounted =
    originalTotalPriceMinor !== null && originalTotalPriceMinor > totalPriceMinor;

  return {
    quantity,
    unitPriceMinor,
    unitPrice: fromMinorUnits(unitPriceMinor),
    unitPriceNumber: unitPriceMinor / 100,
    totalPriceMinor,
    totalPrice: fromMinorUnits(totalPriceMinor),
    totalPriceNumber: totalPriceMinor / 100,
    originalUnitPriceMinor: isDiscounted ? originalUnitPriceMinor : null,
    originalUnitPrice: isDiscounted && originalUnitPriceMinor !== null ? fromMinorUnits(originalUnitPriceMinor) : null,
    originalUnitPriceNumber: isDiscounted && originalUnitPriceMinor !== null ? originalUnitPriceMinor / 100 : null,
    originalTotalPriceMinor: isDiscounted ? originalTotalPriceMinor : null,
    originalTotalPrice: isDiscounted && originalTotalPriceMinor !== null ? fromMinorUnits(originalTotalPriceMinor) : null,
    originalTotalPriceNumber: isDiscounted && originalTotalPriceMinor !== null ? originalTotalPriceMinor / 100 : null,
    itemDiscountMinor: isDiscounted && originalTotalPriceMinor !== null ? originalTotalPriceMinor - totalPriceMinor : 0,
    isDiscounted,
  };
}

export function formatOrderDiscountLabel(
  summary: Pick<
    OrderPricingSummary,
    "discountCode" | "discountLabelEn" | "discountLabelAr" | "discountType"
  >,
  locale: "en" | "ar" = "en",
): string {
  const isAr = locale === "ar";
  const base = isAr ? "الخصم" : "Discount";
  const label = isAr ? summary.discountLabelAr || summary.discountLabelEn : summary.discountLabelEn;
  const code = summary.discountCode;

  if (code && label && label.toUpperCase() !== code.toUpperCase()) {
    return `${base} (${code} · ${label})`;
  }
  if (code) {
    return `${base} (${code})`;
  }
  if (label) {
    return `${base} (${label})`;
  }
  if (summary.discountType === "LOYALTY") {
    return isAr ? "خصم نقاط المكافآت" : "Rewards Discount";
  }
  if (summary.discountType === "VOUCHER") {
    return isAr ? "خصم القسيمة" : "Voucher Discount";
  }
  return base;
}

export function formatOrderMoney(
  amountMinorOrValue: number | string,
  currency = "AED",
  opts?: { isMinor?: boolean; negative?: boolean; locale?: "en" | "ar" },
): string {
  const cur = String(currency || "AED").toUpperCase();
  const value = opts?.isMinor
    ? Number(amountMinorOrValue) / 100
    : Number(amountMinorOrValue ?? 0);
  const abs = Math.abs(Number.isFinite(value) ? value : 0);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = opts?.negative || value < 0 ? "-" : "";
  return `${sign}${cur} ${formatted}`;
}

export function formatOrderVatLabel(
  summary: Pick<OrderPricingSummary, "taxRatePercent" | "taxInclusive">,
  locale: "en" | "ar" = "en",
): string {
  const rate = summary.taxRatePercent;
  if (locale === "ar") {
    return summary.taxInclusive
      ? `ضريبة القيمة المضافة (${rate}% مشمولة)`
      : `ضريبة القيمة المضافة (${rate}% غير مشمولة)`;
  }
  return summary.taxInclusive
    ? `VAT (${rate}% included)`
    : `VAT (${rate}% excluded)`;
}
