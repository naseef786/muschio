import { BillingDocumentStatus, BillingDocumentType, Prisma } from "@prisma/client";
import {
  computeOrderItemPricing,
  computeOrderPricingSummary,
  type BillingComplianceBlocker,
  type BillingDocumentLineItem,
  type BillingDocumentSnapshot,
  type BillingDocumentSummary,
  type StorefrontPolicyConfig,
} from "@muschio/types";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import { SettingsService } from "./settings.service";
import { renderBillingDocumentPdf } from "./billing-pdf.service";

const UAE_TRN_REGEX = /^\d{15}$/;

function toMinor(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

function fromMinor(minor: number): string {
  return (minor / 100).toFixed(2);
}

function docPrefix(type: BillingDocumentType): string {
  switch (type) {
    case "TAX_INVOICE":
      return "TINV";
    case "ORDER_INVOICE":
      return "INV";
    case "PAYMENT_RECEIPT":
      return "RCP";
    case "CREDIT_NOTE":
      return "CN";
  }
}

function isValidUaeTrn(trn?: string | null): boolean {
  if (!trn) return false;
  return UAE_TRN_REGEX.test(trn.replace(/\s+/g, ""));
}

function resolveMerchantAddress(policy: any): string {
  const parts = [
    policy?.businessAddress,
    policy?.city,
    policy?.countryCode || "United Arab Emirates",
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Dubai, United Arab Emirates";
}

export class BillingDocumentService {
  static async getComplianceStatus(): Promise<{
    isTaxInvoiceReady: boolean;
    merchantTrnConfigured: boolean;
    eInvoicingNote: string;
    blockers: BillingComplianceBlocker[];
  }> {
    const policy = await SettingsService.getPolicySettings().catch(() => null);
    const rawTrn = String(policy?.companyTrn || "").trim();
    const trnValid = isValidUaeTrn(rawTrn);
    const blockers: BillingComplianceBlocker[] = [];

    if (!trnValid) {
      blockers.push({
        code: "MISSING_MERCHANT_TRN",
        severity: "BLOCKER",
        messageEn: rawTrn
          ? "Configured merchant VAT TRN is not a valid 15-digit UAE TRN."
          : "Merchant VAT TRN is not configured. Tax invoices cannot be issued as VAT-compliant.",
        messageAr: rawTrn
          ? "الرقم الضريبي للمتجر غير صالح (يجب أن يتكون من 15 رقماً)."
          : "لم يتم إعداد الرقم الضريبي (TRN) للمتجر بعد، لذلك لا يمكن إصدار فواتير ضريبية رسمية.",
        remediationEn:
          "Set the verified 15-digit UAE Federal Tax Authority TRN in Admin → Settings → Policies & Legal Entity.",
      });
    }

    blockers.push({
      code: "UAE_EINVOICING_B2B_OUT_OF_SCOPE",
      severity: "INFO",
      messageEn:
        "UAE MoF PINT-AE structured XML e-invoicing via an Accredited Service Provider (ASP) is mandatory for B2B/B2G from Jan/Jul 2027. B2C consumer orders are currently exempt.",
      messageAr:
        "الفوترة الإلكترونية الإلزامية (PINT-AE) في الإمارات تشمل معاملات الشركات والحكومات (B2B/B2G) ولا تشمل مبيعات الأفراد (B2C) حالياً.",
      remediationEn:
        "If Muschio enables B2B/corporate VAT-registered invoicing, integrate an MoF-accredited ASP before the applicable statutory go-live date.",
    });

    return {
      isTaxInvoiceReady: trnValid,
      merchantTrnConfigured: trnValid,
      eInvoicingNote:
        "B2C PDF invoices/receipts supported. B2B PINT-AE ASP integration required if corporate sales are enabled.",
      blockers,
    };
  }

  /**
   * Concurrency-safe sequential document numbering backed by PostgreSQL atomic upsert.
   */
  private static async nextDocumentNumber(
    tx: Prisma.TransactionClient,
    type: BillingDocumentType,
    year = new Date().getUTCFullYear(),
  ): Promise<string> {
    const prefix = docPrefix(type);
    const seqKey = `${prefix}-${year}`;

    const rows = await tx.$queryRaw<Array<{ lastValue: number }>>`
      INSERT INTO "BillingDocumentSequence" ("key", "lastValue", "updatedAt")
      VALUES (${seqKey}, 1, NOW())
      ON CONFLICT ("key")
      DO UPDATE SET "lastValue" = "BillingDocumentSequence"."lastValue" + 1, "updatedAt" = NOW()
      RETURNING "lastValue"
    `;
    const nextVal = rows[0]?.lastValue ?? 1;
    return `${seqKey}-${String(nextVal).padStart(6, "0")}`;
  }

  private static toSummary(doc: any, orderNumber: string): BillingDocumentSummary {
    const encodedOrder = encodeURIComponent(orderNumber);
    const encodedDoc = encodeURIComponent(doc.id);
    return {
      id: doc.id,
      documentNumber: doc.documentNumber,
      documentType: doc.documentType,
      status: doc.status,
      orderId: doc.orderId,
      orderNumber,
      paymentId: doc.paymentId || null,
      refundReference: doc.refundReference || null,
      originalDocumentId: doc.originalDocumentId || null,
      originalDocumentNumber: doc.originalDocumentNumber || null,
      currency: doc.currency || "AED",
      subtotalAmount: Number(doc.subtotalAmount ?? 0),
      discountAmount: Number(doc.discountAmount ?? 0),
      shippingAmount: Number(doc.shippingAmount ?? 0),
      codFeeAmount: Number(doc.codFeeAmount ?? 0),
      taxAmount: Number(doc.taxAmount ?? 0),
      totalAmount: Number(doc.totalAmount ?? 0),
      paymentStatus: doc.paymentStatus,
      paymentMethod: doc.paymentMethod || null,
      locale: doc.locale === "ar" ? "ar" : "en",
      blockerCode: doc.blockerCode || null,
      blockerMessage: doc.blockerMessage || null,
      pdfSha256: doc.pdfSha256 || null,
      issuedAt: doc.issuedAt instanceof Date ? doc.issuedAt.toISOString() : String(doc.issuedAt),
      hasPdf: Boolean(doc.pdfBytes || doc.pdfSha256),
      downloadUrl: `/api/v1/orders/${encodedOrder}/documents/${encodedDoc}/pdf?download=1`,
      previewUrl: `/api/v1/orders/${encodedOrder}/documents/${encodedDoc}/pdf`,
    };
  }

  private static async loadOrderForBilling(orderId: string) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        shippingAddress: true,
        customer: true,
        market: true,
        payments: {
          orderBy: { createdAt: "desc" },
          include: { events: { orderBy: { createdAt: "desc" } } },
        },
      },
    });
    if (!order) return null;

    const [snapshotEvent, redemptions] = await Promise.all([
      (prisma as any).businessEvent?.findFirst
        ? prisma.businessEvent
            .findFirst({
              where: {
                aggregateType: "ORDER",
                aggregateId: order.id,
                eventName: "ORDER_PRICING_SNAPSHOT",
              },
              orderBy: { createdAt: "desc" },
            })
            .catch(() => null)
        : Promise.resolve(null),
      (prisma as any).promotionRedemption?.findMany
        ? prisma.promotionRedemption
            .findMany({
              where: { orderId: order.id },
              include: { promotion: true, coupon: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const pricingSnapshot =
      snapshotEvent?.payload && typeof snapshotEvent.payload === "object"
        ? (snapshotEvent.payload as any)
        : null;

    return {
      ...order,
      _pricingSnapshot: pricingSnapshot,
      _redemptions: redemptions,
    };
  }

  private static buildSnapshot(params: {
    documentType: BillingDocumentType;
    documentNumber: string;
    order: any;
    policy: any;
    locale: "en" | "ar";
    isTaxCompliantInvoice: boolean;
    payment?: any | null;
    refund?: {
      amountMinor: number;
      reference?: string | null;
      reason?: string | null;
      method?: string | null;
      voucherCode?: string | null;
      originalDocumentNumber?: string | null;
      refundedAt?: string | null;
    } | null;
    issuedAt: Date;
  }): {
    snapshot: BillingDocumentSnapshot;
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    codFeeMinor: number;
    taxMinor: number;
    totalMinor: number;
    missingDataReason?: string;
  } {
    const { order, policy, locale, documentType, documentNumber } = params;
    const currency = String(order.currency || "AED").toUpperCase();
    const marketCode = String(
      order.market?.code || order.shippingAddress?.countryCode || "AE",
    ).toUpperCase();
    const configuredTaxRate = Number(
      order.market?.taxRatePercent ?? (marketCode === "SA" ? 15 : marketCode === "BH" ? 10 : 5),
    );
    const items = Array.isArray(order.items) ? order.items : [];

    if (items.length === 0) {
      return {
        snapshot: null as any,
        subtotalMinor: 0,
        discountMinor: 0,
        shippingMinor: 0,
        codFeeMinor: 0,
        taxMinor: 0,
        totalMinor: 0,
        missingDataReason:
          "Order has no stored line items. Cannot issue billing document without historical item data.",
      };
    }

    const pricingSnapshot = order._pricingSnapshot || null;
    const redemptions = Array.isArray(order._redemptions) ? order._redemptions : [];
    const fallbackDiscounts = redemptions.map((r: any) => ({
      code: r.coupon?.code || null,
      nameEn: r.promotion?.nameEn || null,
      nameAr: r.promotion?.nameAr || null,
      type: r.promotion?.type || null,
      discountAmount: Number(r.discountAmount || 0),
    }));
    const appliedDiscountsRaw = Array.isArray(pricingSnapshot?.appliedDiscounts) && pricingSnapshot.appliedDiscounts.length > 0
      ? pricingSnapshot.appliedDiscounts
      : Array.isArray(order.appliedPromotions) && order.appliedPromotions.length > 0
        ? order.appliedPromotions
        : fallbackDiscounts;

    const payment =
      params.payment ||
      (order.payments || []).find((p: any) => p.status === "CAPTURED") ||
      (order.payments || [])[0] ||
      null;
    const paymentMethod = String(payment?.provider || order.paymentMethod || "CASH_ON_DELIVERY");

    const pricing = computeOrderPricingSummary({
      currency,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      discountCode: pricingSnapshot?.discountCode ?? order.discountCode ?? null,
      discountLabelEn: pricingSnapshot?.discountLabelEn ?? order.discountLabelEn ?? null,
      discountLabelAr: pricingSnapshot?.discountLabelAr ?? order.discountLabelAr ?? null,
      discountType: pricingSnapshot?.discountType ?? order.discountType ?? null,
      shippingAmount: order.shippingAmount,
      taxAmount: order.taxAmount,
      taxRatePercent: pricingSnapshot?.taxRatePercent ?? order.taxRatePercent ?? configuredTaxRate,
      taxInclusive: pricingSnapshot?.taxInclusive ?? order.taxInclusive ?? true,
      totalAmount: order.totalAmount,
      paymentMethod,
      paymentStatus: payment?.status || order.paymentStatus,
      status: order.status,
      appliedDiscounts: appliedDiscountsRaw,
      shippingAddress: order.shippingAddress,
      market: order.market,
    });

    const subtotalMinor = pricing.subtotalMinor;
    const discountMinor = pricing.discountMinor;
    const shippingMinor = pricing.shippingMinor;
    const taxMinor = pricing.taxMinor;
    const totalMinor = pricing.totalMinor;
    const codFeeMinor = pricing.codFeeMinor;

    const snapshotItemMap = new Map<string, any>();
    if (Array.isArray(pricingSnapshot?.items)) {
      for (const si of pricingSnapshot.items) {
        if (si?.variantId) snapshotItemMap.set(String(si.variantId), si);
        if (si?.sku) snapshotItemMap.set(`sku:${si.sku}`, si);
      }
    }

    if (totalMinor < 0 || subtotalMinor < 0) {
      return {
        snapshot: null as any,
        subtotalMinor,
        discountMinor,
        shippingMinor,
        codFeeMinor,
        taxMinor,
        totalMinor,
        missingDataReason:
          "Order contains invalid negative monetary values. Reconcile order totals before issuance.",
      };
    }

    const isCreditNote = documentType === "CREDIT_NOTE" && params.refund;
    const effectiveTotalMinor = isCreditNote ? params.refund!.amountMinor : totalMinor;
    // Proportional tax for partial/full credit notes using stored order tax ratio (exact minor units)
    const effectiveTaxMinor = isCreditNote
      ? totalMinor > 0
        ? Math.round((taxMinor * params.refund!.amountMinor) / totalMinor)
        : 0
      : taxMinor;

    const lineItems: BillingDocumentLineItem[] = isCreditNote
      ? [
          {
            sku: "REFUND",
            productNameEn: params.refund!.voucherCode
              ? `Store Credit Adjustment — Order ${order.orderNumber}`
              : `Refund Adjustment — Order ${order.orderNumber}`,
            productNameAr: params.refund!.voucherCode
              ? `تسوية رصيد متجر — الطلب ${order.orderNumber}`
              : `تسوية استرداد — الطلب ${order.orderNumber}`,
            brandName: "Muschio",
            sizeLabel: params.refund!.reason || "",
            quantity: 1,
            unitPrice: fromMinor(effectiveTotalMinor),
            totalPrice: fromMinor(effectiveTotalMinor),
            taxRatePercent: configuredTaxRate.toFixed(2),
            taxAmount: fromMinor(effectiveTaxMinor),
          },
        ]
      : items.map((it: any) => {
          const snapItem =
            snapshotItemMap.get(String(it.variantId || "")) ||
            snapshotItemMap.get(`sku:${it.sku || ""}`) ||
            null;
          const ip = computeOrderItemPricing({
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            totalPrice: it.totalPrice,
            originalUnitPrice: it.originalUnitPrice ?? snapItem?.originalUnitPrice ?? null,
            originalTotalPrice: it.originalTotalPrice ?? snapItem?.originalTotalPrice ?? null,
          });
          const lineTaxMinor =
            subtotalMinor > 0
              ? Math.round((taxMinor * ip.totalPriceMinor) / subtotalMinor)
              : 0;
          return {
            sku: String(it.sku || ""),
            productNameEn: String(it.productNameEn || "Item"),
            productNameAr: String(it.productNameAr || it.productNameEn || "منتج"),
            brandName: String(it.brandName || ""),
            sizeLabel: String(it.sizeLabel || ""),
            quantity: ip.quantity,
            unitPrice: ip.unitPrice,
            originalUnitPrice: ip.originalUnitPrice,
            totalPrice: ip.totalPrice,
            originalTotalPrice: ip.originalTotalPrice,
            taxRatePercent: pricing.taxRatePercent,
            taxAmount: fromMinor(lineTaxMinor),
          };
        });

    const latestEventPayload = (payment?.events?.[0]?.payload as any) || null;
    const addr = order.shippingAddress || {};
    const addressLines = [
      addr.streetAddress || addr.addressLine1,
      addr.apartment,
      [addr.city, addr.emirateState].filter(Boolean).join(", "),
      addr.postalCode,
      addr.countryCode || marketCode,
    ]
      .map((s) => String(s || "").trim())
      .filter(Boolean);

    const cardBrand = latestEventPayload?.cardBrand || null;
    const cardLast4 =
      latestEventPayload?.cardLast4 ||
      payment?.gatewayReference?.match(/_(\d{4})_/)?.[1] ||
      null;

    // Never leak private secrets or raw gateway payloads into snapshot/PDF.
    const snapshot: BillingDocumentSnapshot = {
      version: 1,
      documentType,
      documentNumber,
      isTaxCompliantInvoice: params.isTaxCompliantInvoice,
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderDate: order.createdAt instanceof Date ? order.createdAt.toISOString() : String(order.createdAt),
      issuedAt: params.issuedAt.toISOString(),
      locale,
      currency,
      merchant: {
        legalEntityNameEn: String(policy?.legalEntityNameEn || "Muschio Haute Parfumerie"),
        legalEntityNameAr: String(policy?.legalEntityNameAr || "مسكيو للعطور الراقية"),
        address: resolveMerchantAddress(policy),
        email: String(policy?.supportEmail || "concierge@muschio.ae"),
        phone: policy?.supportPhone ? String(policy.supportPhone) : null,
        trn: isValidUaeTrn(policy?.companyTrn) ? String(policy.companyTrn).trim() : null,
        countryCode: "AE",
      },
      customer: {
        name: String(
          addr.fullName ||
            [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(" ") ||
            "Customer",
        ),
        email: order.guestEmail || order.customer?.email || null,
        phone: addr.phone || order.customer?.phone || null,
        addressLines,
      },
      payment: {
        status: isCreditNote
          ? params.refund!.voucherCode
            ? "STORE_CREDIT_ISSUED"
            : "REFUNDED"
          : String(payment?.status || (order.status === "PAID" ? "CAPTURED" : "PENDING")),
        method: paymentMethod,
        gatewayReference: payment?.gatewayReference || null,
        cardBrand,
        cardLast4,
        paidAt:
          payment?.status === "CAPTURED"
            ? latestEventPayload?.paidAt ||
              (payment.updatedAt instanceof Date ? payment.updatedAt.toISOString() : null)
            : null,
        installmentsCount: payment?.installmentsCount ?? null,
      },
      refund: isCreditNote
        ? {
            reference: params.refund!.reference || null,
            reason: params.refund!.reason || null,
            method: params.refund!.method || paymentMethod,
            voucherCode: params.refund!.voucherCode || null,
            refundedAt: params.refund!.refundedAt || params.issuedAt.toISOString(),
            originalDocumentNumber: params.refund!.originalDocumentNumber || null,
          }
        : null,
      items: lineItems,
      totals: {
        subtotal: fromMinor(isCreditNote ? effectiveTotalMinor : subtotalMinor),
        discount: fromMinor(isCreditNote ? 0 : discountMinor),
        discountCode: isCreditNote ? null : pricing.discountCode,
        discountLabelEn: isCreditNote ? null : pricing.discountLabelEn,
        discountLabelAr: isCreditNote ? null : pricing.discountLabelAr,
        discountType: isCreditNote ? null : pricing.discountType,
        appliedDiscounts: isCreditNote
          ? []
          : pricing.discounts.map((d) => ({
              code: d.code,
              labelEn: d.labelEn,
              labelAr: d.labelAr,
              type: d.type,
              amount: d.amount,
            })),
        shipping: fromMinor(isCreditNote ? 0 : shippingMinor),
        codFee: fromMinor(isCreditNote ? 0 : codFeeMinor),
        taxRatePercent: pricing.taxRatePercent,
        taxInclusive: pricing.taxInclusive,
        tax: fromMinor(effectiveTaxMinor),
        total: fromMinor(effectiveTotalMinor),
      },
      notes: isCreditNote
        ? params.refund!.originalDocumentNumber
          ? locale === "ar"
            ? `مرتبط بالمستند الأصلي رقم: ${params.refund!.originalDocumentNumber}`
            : `Linked to original document: ${params.refund!.originalDocumentNumber}`
          : locale === "ar"
            ? "لم يُعثر على فاتورة أصلية صادرة مسبقاً لهذا الطلب."
            : "No prior issued invoice found for this historical order."
        : null,
    };

    return {
      snapshot,
      subtotalMinor: isCreditNote ? effectiveTotalMinor : subtotalMinor,
      discountMinor: isCreditNote ? 0 : discountMinor,
      shippingMinor: isCreditNote ? 0 : shippingMinor,
      codFeeMinor: isCreditNote ? 0 : codFeeMinor,
      taxMinor: effectiveTaxMinor,
      totalMinor: effectiveTotalMinor,
    };
  }

  /**
   * Core idempotent issuer: returns existing document if idempotencyKey already exists.
   * Otherwise atomically allocates sequential document number and renders immutable PDF.
   */
  private static async issueIdempotentDocument(params: {
    idempotencyKey: string;
    orderId: string;
    documentType: BillingDocumentType;
    locale?: "en" | "ar";
    paymentId?: string | null;
    refundReference?: string | null;
    originalDocumentId?: string | null;
    originalDocumentNumber?: string | null;
    refund?: {
      amountMinor: number;
      reference?: string | null;
      reason?: string | null;
      method?: string | null;
      voucherCode?: string | null;
      refundedAt?: string | null;
    } | null;
  }) {
    const existing = await prisma.billingDocument.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      include: { order: { select: { orderNumber: true } } },
    });
    if (existing) {
      return { doc: existing, created: false };
    }

    const [order, policy] = await Promise.all([
      this.loadOrderForBilling(params.orderId),
      SettingsService.getPolicySettings().catch(() => null),
    ]);
    if (!order) {
      throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found for billing document issuance.");
    }

    const locale: "en" | "ar" = params.locale === "ar" ? "ar" : "en";
    const trnValid = isValidUaeTrn(policy?.companyTrn);
    const effectiveType: BillingDocumentType =
      params.documentType === "TAX_INVOICE" && !trnValid
        ? "ORDER_INVOICE"
        : params.documentType === "ORDER_INVOICE" && trnValid
          ? "TAX_INVOICE"
          : params.documentType;

    const payment = params.paymentId
      ? (order.payments || []).find((p) => p.id === params.paymentId) || order.payments?.[0]
      : (order.payments || []).find((p) => p.status === "CAPTURED") || order.payments?.[0] || null;

    // Enforce server-authoritative receipt rule: PAYMENT_RECEIPT ONLY after CAPTURED payment!
    if (
      effectiveType === "PAYMENT_RECEIPT" &&
      payment?.status !== "CAPTURED" &&
      !["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED"].includes(order.status)
    ) {
      throw new ApiError(
        409,
        "PAYMENT_NOT_CAPTURED",
        "A paid receipt can only be issued after payment capture is confirmed by the server.",
      );
    }

    const issuedAt = new Date();
    try {
      const created = await prisma.$transaction(
        async (tx) => {
          const raceExisting = await tx.billingDocument.findUnique({
            where: { idempotencyKey: params.idempotencyKey },
            include: { order: { select: { orderNumber: true } } },
          });
          if (raceExisting) return raceExisting;

          const docNumber = await this.nextDocumentNumber(tx, effectiveType, issuedAt.getUTCFullYear());
          const built = this.buildSnapshot({
            documentType: effectiveType,
            documentNumber: docNumber,
            order,
            policy,
            locale,
            isTaxCompliantInvoice:
              trnValid && (effectiveType === "TAX_INVOICE" || effectiveType === "CREDIT_NOTE"),
            payment,
            refund: params.refund
              ? {
                  ...params.refund,
                  originalDocumentNumber: params.originalDocumentNumber || null,
                }
              : null,
            issuedAt,
          });

          if (built.missingDataReason) {
            return tx.billingDocument.create({
              data: {
                documentNumber: docNumber,
                documentType: effectiveType,
                status: BillingDocumentStatus.BLOCKED,
                idempotencyKey: params.idempotencyKey,
                orderId: order.id,
                paymentId: payment?.id || null,
                refundReference: params.refundReference || null,
                originalDocumentId: params.originalDocumentId || null,
                originalDocumentNumber: params.originalDocumentNumber || null,
                currency: order.currency || "AED",
                subtotalAmount: new Prisma.Decimal(fromMinor(built.subtotalMinor)),
                discountAmount: new Prisma.Decimal(fromMinor(built.discountMinor)),
                shippingAmount: new Prisma.Decimal(fromMinor(built.shippingMinor)),
                codFeeAmount: new Prisma.Decimal(fromMinor(built.codFeeMinor)),
                taxAmount: new Prisma.Decimal(fromMinor(built.taxMinor)),
                totalAmount: new Prisma.Decimal(fromMinor(built.totalMinor)),
                paymentStatus: String(payment?.status || order.status),
                paymentMethod: payment?.provider || null,
                locale,
                blockerCode: "MISSING_HISTORICAL_DATA",
                blockerMessage: built.missingDataReason,
                snapshot: {
                  orderId: order.id,
                  orderNumber: order.orderNumber,
                  blockerMessage: built.missingDataReason,
                } as Prisma.InputJsonValue,
                issuedAt,
              },
              include: { order: { select: { orderNumber: true } } },
            });
          }

          const pdf = await renderBillingDocumentPdf(built.snapshot);
          const blockerCode =
            !trnValid && (effectiveType === "ORDER_INVOICE" || effectiveType === "CREDIT_NOTE")
              ? "MISSING_MERCHANT_TRN"
              : null;
          const blockerMessage =
            blockerCode === "MISSING_MERCHANT_TRN"
              ? "Merchant 15-digit UAE VAT TRN is not configured; issued as non-tax commercial document."
              : null;

          return tx.billingDocument.create({
            data: {
              documentNumber: docNumber,
              documentType: effectiveType,
              status: BillingDocumentStatus.ISSUED,
              idempotencyKey: params.idempotencyKey,
              orderId: order.id,
              paymentId: payment?.id || null,
              refundReference: params.refundReference || null,
              originalDocumentId: params.originalDocumentId || null,
              originalDocumentNumber: params.originalDocumentNumber || null,
              currency: order.currency || "AED",
              subtotalAmount: new Prisma.Decimal(fromMinor(built.subtotalMinor)),
              discountAmount: new Prisma.Decimal(fromMinor(built.discountMinor)),
              shippingAmount: new Prisma.Decimal(fromMinor(built.shippingMinor)),
              codFeeAmount: new Prisma.Decimal(fromMinor(built.codFeeMinor)),
              taxAmount: new Prisma.Decimal(fromMinor(built.taxMinor)),
              totalAmount: new Prisma.Decimal(fromMinor(built.totalMinor)),
              paymentStatus: built.snapshot.payment.status,
              paymentMethod: built.snapshot.payment.method,
              locale,
              blockerCode,
              blockerMessage,
              snapshot: built.snapshot as unknown as Prisma.InputJsonValue,
              pdfBytes: new Uint8Array(pdf.buffer),
              pdfSha256: pdf.sha256,
              issuedAt,
            },
            include: { order: { select: { orderNumber: true } } },
          });
        },
        { maxWait: 10000, timeout: 30000 },
      );
      return { doc: created, created: true };
    } catch (err: any) {
      // Handle unique constraint race gracefully by returning the winning row
      if (err?.code === "P2002") {
        const winner = await prisma.billingDocument.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
          include: { order: { select: { orderNumber: true } } },
        });
        if (winner) return { doc: winner, created: false };
      }
      throw err;
    }
  }

  static async issueOrderInvoice(orderId: string, locale: "en" | "ar" = "en") {
    return this.issueIdempotentDocument({
      idempotencyKey: `order:${orderId}:invoice`,
      orderId,
      documentType: "ORDER_INVOICE",
      locale,
    });
  }

  static async issuePaymentReceipt(orderId: string, paymentId: string, locale: "en" | "ar" = "en") {
    return this.issueIdempotentDocument({
      idempotencyKey: `payment:${paymentId}:receipt`,
      orderId,
      paymentId,
      documentType: "PAYMENT_RECEIPT",
      locale,
    });
  }

  static async issueCreditNote(params: {
    orderId: string;
    refundReference: string;
    refundAmount: number;
    reason?: string | null;
    method?: string | null;
    voucherCode?: string | null;
    locale?: "en" | "ar";
  }) {
    const cleanRef = String(params.refundReference || "").trim();
    if (!cleanRef) {
      throw new ApiError(400, "REFUND_REFERENCE_REQUIRED", "Refund reference is required for credit note issuance.");
    }
    const origInvoice = await prisma.billingDocument.findFirst({
      where: {
        orderId: params.orderId,
        documentType: { in: ["TAX_INVOICE", "ORDER_INVOICE"] },
        status: "ISSUED",
      },
      orderBy: { issuedAt: "asc" },
      select: { id: true, documentNumber: true },
    });

    return this.issueIdempotentDocument({
      idempotencyKey: `refund:${params.orderId}:${cleanRef}:credit_note`,
      orderId: params.orderId,
      documentType: "CREDIT_NOTE",
      refundReference: cleanRef,
      originalDocumentId: origInvoice?.id || null,
      originalDocumentNumber: origInvoice?.documentNumber || null,
      locale: params.locale || "en",
      refund: {
        amountMinor: toMinor(params.refundAmount),
        reference: cleanRef,
        reason: params.reason || null,
        method: params.method || null,
        voucherCode: params.voucherCode || null,
        refundedAt: new Date().toISOString(),
      },
    });
  }

  static async listOrderDocuments(orderId: string): Promise<BillingDocumentSummary[]> {
    const docs = await prisma.billingDocument.findMany({
      where: { orderId },
      include: { order: { select: { orderNumber: true } } },
      orderBy: { issuedAt: "asc" },
    });
    return docs.map((d) => this.toSummary(d, d.order.orderNumber));
  }

  static async getDocumentPdf(documentId: string, orderId?: string) {
    const doc = await prisma.billingDocument.findUnique({
      where: { id: documentId },
      include: { order: { select: { id: true, orderNumber: true } } },
    });
    if (!doc || (orderId && doc.orderId !== orderId)) {
      throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Billing document not found.");
    }
    if (doc.status === "BLOCKED") {
      throw new ApiError(409, doc.blockerCode || "DOCUMENT_BLOCKED", doc.blockerMessage || "Billing document is blocked.");
    }
    if (doc.pdfBytes) {
      return {
        doc,
        buffer: Buffer.from(doc.pdfBytes),
        filename: `Muschio-${doc.documentNumber.replace(/[^A-Za-z0-9_-]/g, "")}.pdf`,
      };
    }
    // Deterministically regenerate from immutable snapshot if bytes were cleared
    const rendered = await renderBillingDocumentPdf(doc.snapshot as unknown as BillingDocumentSnapshot);
    return {
      doc,
      buffer: rendered.buffer,
      filename: `Muschio-${doc.documentNumber.replace(/[^A-Za-z0-9_-]/g, "")}.pdf`,
    };
  }

  /**
   * Renders a real, WebView-compatible PDF directly from an enriched order record
   * (used by /orders/:orderNumber/receipt). Never falsely labels an unpaid/COD order as PAID.
   */
  static async renderOrderReceiptPdf(params: {
    order: any;
    policy: StorefrontPolicyConfig;
    locale?: "en" | "ar";
  }): Promise<{ buffer: Buffer; sha256: string; filename: string; isPaid: boolean }> {
    const { order, policy } = params;
    const locale: "en" | "ar" = params.locale === "ar" ? "ar" : "en";
    const paymentStatus = String(
      order.paymentStatus || order.payments?.[0]?.status || "INITIATED",
    ).toUpperCase();
    const isPaid =
      paymentStatus === "CAPTURED" ||
      paymentStatus === "PARTIALLY_REFUNDED" ||
      paymentStatus === "REFUNDED" ||
      ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "REFUNDED"].includes(
        String(order.status || "").toUpperCase(),
      );
    const trnValid = isValidUaeTrn(policy?.companyTrn);
    const docType: BillingDocumentType = isPaid
      ? "PAYMENT_RECEIPT"
      : trnValid
        ? "TAX_INVOICE"
        : "ORDER_INVOICE";
    const cleanNum = String(order.orderNumber || "ORDER").replace(/[^A-Za-z0-9_-]/g, "");
    const built = this.buildSnapshot({
      documentType: docType,
      documentNumber: isPaid ? `RCP-${cleanNum}` : `SUM-${cleanNum}`,
      order,
      policy,
      locale,
      isTaxCompliantInvoice: trnValid && docType === "TAX_INVOICE",
      issuedAt: new Date(),
    });
    if (built.missingDataReason || !built.snapshot) {
      throw new ApiError(
        409,
        "RECEIPT_UNAVAILABLE",
        built.missingDataReason || "Order document cannot be generated.",
      );
    }
    const rendered = await renderBillingDocumentPdf(built.snapshot);
    return {
      buffer: rendered.buffer,
      sha256: rendered.sha256,
      filename: isPaid ? `Muschio-Receipt-${cleanNum}.pdf` : `Muschio-Order-Summary-${cleanNum}.pdf`,
      isPaid,
    };
  }
}
