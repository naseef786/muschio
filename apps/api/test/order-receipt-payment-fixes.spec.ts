import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PAYMENT_SETTINGS,
  computeOrderItemPricing,
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
  resolvePaymentAvailability,
  toCustomerPaymentError,
  type StorefrontPolicyConfig,
} from "@muschio/types";
import { BillingDocumentService } from "../src/services/billing-document.service";
import { renderBillingDocumentPdf } from "../src/services/billing-pdf.service";
import { GuestOrderAccessService } from "../src/services/guest-order-access.service";
import { NotificationService } from "../src/services/notification.service";
import { PaymentService } from "../src/services/payment.service";
import { SettingsService } from "../src/services/settings.service";

const TEST_POLICY: StorefrontPolicyConfig = {
  legalEntityNameEn: "Muschio Haute Parfumerie LLC",
  legalEntityNameAr: "مسكيو للعطور الراقية",
  companyTrn: "",
  returnWindowDays: 14,
  allowGuestCancellationBeforeDispatch: true,
  allowGuestReturnsAfterDelivery: true,
  guestSessionExpiryHours: 48,
  guestEmailLinkExpiryHours: 168,
  guestOtpExpiryMinutes: 15,
  maxReturnEvidenceImages: 6,
  supportPhone: "+971 54 373 1674",
  supportEmail: "concierge@muschio.ae",
  version: 1,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Payment error sanitization (PAYMENTS_ENABLED=false)", () => {
  it("never exposes env variable names in public reasons while keeping internalReasons for server logs", () => {
    const avail = resolvePaymentAvailability({
      settings: { ...DEFAULT_PAYMENT_SETTINGS, stripeEnabled: true, cardEnabled: true },
      deploymentPaymentsEnabled: false,
      stripeCredentialsConfigured: true,
      stripeMode: "TEST",
    });

    expect(avail.effective.CREDIT_CARD).toBe(false);
    expect(avail.reasons.CREDIT_CARD).toContain("Online card payments are temporarily unavailable");
    expect(avail.reasons.CREDIT_CARD).not.toMatch(/PAYMENTS_ENABLED|deployment safeguard/i);
    expect(avail.internalReasons?.CREDIT_CARD).toContain("PAYMENTS_ENABLED=false");
  });

  it("maps internal or paused errors to customer-friendly EN/AR copy", () => {
    const rawInternal = "Online payments are paused at deployment safeguard level (PAYMENTS_ENABLED=false).";
    const enMsg = toCustomerPaymentError({
      code: "PAYMENTS_UNAVAILABLE",
      message: rawInternal,
      locale: "en",
    });
    const arMsg = toCustomerPaymentError({
      code: "PAYMENTS_UNAVAILABLE",
      message: rawInternal,
      locale: "ar",
    });

    expect(enMsg).toContain("temporarily unavailable");
    expect(enMsg).toContain("WhatsApp Support");
    expect(enMsg).not.toMatch(/PAYMENTS_ENABLED|deployment safeguard/i);
    expect(arMsg).toContain("غير متاح مؤقتاً");
    expect(arMsg).not.toMatch(/PAYMENTS_ENABLED|deployment safeguard/i);
  });

  it("logs internal reason server-side and throws sanitized ApiError when PAYMENTS_ENABLED=false", async () => {
    vi.stubEnv("PAYMENTS_ENABLED", "false");
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", ["sk", "test", "unitTestPlaceholder123456"].join("_"));
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", ["whsec", "unitTestPlaceholder123456"].join("_"));
    vi.spyOn(SettingsService, "getPaymentSettings").mockResolvedValue({
      ...DEFAULT_PAYMENT_SETTINGS,
      stripeEnabled: true,
      cardEnabled: true,
      stripeEnvironmentMode: "TEST",
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => { });

    await expect(PaymentService.assertMethodAvailableAsync("CREDIT_CARD")).rejects.toMatchObject({
      statusCode: 503,
      code: "PAYMENTS_UNAVAILABLE",
    });

    try {
      await PaymentService.assertMethodAvailableAsync("CREDIT_CARD");
    } catch (err: any) {
      expect(String(err.message)).not.toMatch(/PAYMENTS_ENABLED|deployment safeguard/i);
    }

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("PAYMENTS_ENABLED=false"));
  });
});

describe("Shared order pricing summary, discounts, receipts & emails", () => {
  const discountedOrder = {
    id: "ord-disc-1",
    orderNumber: "MSC-2026-753374",
    status: "PAID",
    currency: "AED",
    subtotal: 1400,
    discountAmount: 140,
    discountCode: "SIDE10",
    discountLabelEn: "Winter Offer",
    discountLabelAr: "عرض الشتاء",
    discountType: "PERCENTAGE",
    shippingAmount: 0,
    taxAmount: 60,
    taxRatePercent: 5,
    taxInclusive: true,
    totalAmount: 1260,
    paymentMethod: "CREDIT_CARD",
    paymentStatus: "CAPTURED",
    customerEmail: "client@example.com",
    appliedPromotions: [
      {
        code: "SIDE10",
        nameEn: "Winter Offer",
        nameAr: "عرض الشتاء",
        type: "PERCENTAGE",
        discountAmount: 140,
      },
    ],
    shippingAddress: {
      fullName: "Nora Al Hashimi",
      city: "Dubai",
      countryCode: "AE",
    },
    items: [
      {
        id: "it-1",
        sku: "INI-SE-90",
        productNameEn: "INITIO Side Effect EDP 90ml",
        productNameAr: "إنيشيو سايد إفكت 90 مل",
        brandName: "INITIO",
        sizeLabel: "90ml",
        quantity: 1,
        unitPrice: 1400,
        originalUnitPrice: 1550,
        totalPrice: 1400,
        originalTotalPrice: 1550,
      },
    ],
    payments: [{ provider: "CREDIT_CARD", status: "CAPTURED", gatewayReference: "pi_test_1234" }],
    createdAt: "2026-12-30T10:00:00.000Z",
  };

  const unpaidCodOrder = {
    id: "ord-cod-1",
    orderNumber: "MSC-2026-753374",
    status: "PENDING",
    currency: "AED",
    subtotal: 1400,
    discountAmount: 0,
    shippingAmount: 0,
    taxAmount: 66.67,
    totalAmount: 1400,
    paymentMethod: "CASH_ON_DELIVERY",
    paymentStatus: "INITIATED",
    customerEmail: "client@example.com",
    shippingAddress: {
      fullName: "Nora Al Hashimi",
      city: "Dubai",
      countryCode: "AE",
    },
    items: [
      {
        id: "it-1",
        sku: "INI-SE-90",
        productNameEn: "INITIO Side Effect EDP 90ml",
        productNameAr: "إنيشيو سايد إفكت 90 مل",
        brandName: "INITIO",
        sizeLabel: "90ml",
        quantity: 1,
        unitPrice: 1400,
        totalPrice: 1400,
      },
    ],
    payments: [{ provider: "CASH_ON_DELIVERY", status: "INITIATED", gatewayReference: "cod_MSC-2026-753374" }],
    createdAt: "2026-12-30T10:00:00.000Z",
  };

  it("computes consistent totals and discount labels using exact minor units", () => {
    const summary = computeOrderPricingSummary(discountedOrder);
    expect(summary.hasDiscount).toBe(true);
    expect(summary.discountCode).toBe("SIDE10");
    expect(summary.discount).toBe("140.00");
    expect(summary.tax).toBe("60.00");
    expect(summary.total).toBe("1260.00");
    expect(formatOrderDiscountLabel(summary, "en")).toBe("Discount (SIDE10 · Winter Offer)");
    expect(formatOrderDiscountLabel(summary, "ar")).toBe("الخصم (SIDE10 · عرض الشتاء)");
    expect(formatOrderMoney(summary.discount, summary.currency, { negative: true })).toBe("-AED 140.00");
    expect(formatOrderVatLabel(summary, "en")).toBe("VAT (5% included)");

    const itemPricing = computeOrderItemPricing(discountedOrder.items[0]);
    expect(itemPricing.isDiscounted).toBe(true);
    expect(itemPricing.originalUnitPrice).toBe("1550.00");
    expect(itemPricing.unitPrice).toBe("1400.00");
  });

  it("handles historical non-discounted orders gracefully without fake AED 0 discount rows", () => {
    const historical = {
      orderNumber: "MSC-2025-000010",
      status: "DELIVERED",
      currency: "AED",
      subtotal: 1400,
      totalAmount: 1400,
      items: [
        {
          id: "it-hist",
          productNameEn: "INITIO Side Effect EDP 90ml",
          productNameAr: "إنيشيو سايد إفكت 90 مل",
          quantity: 1,
          unitPrice: 1400,
          totalPrice: 1400,
        },
      ],
    };
    const summary = computeOrderPricingSummary(historical);
    expect(summary.hasDiscount).toBe(false);
    expect(summary.discountCode).toBeNull();

    const html = GuestOrderAccessService.renderReceiptHtml({
      order: historical,
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(html).not.toContain('class="summary-row summary-discount"');
    expect(html).not.toContain("Discount");
    expect(html).not.toContain("-AED 0.00");

    const emailHtml = NotificationService.renderTransactionalHtml({
      locale: "en",
      orderNumber: historical.orderNumber,
      customerName: "Client",
      title: "Order Delivered",
      stateBadge: "Delivered",
      body: "Delivered",
      nextStep: "Enjoy",
      ctaUrl: "https://www.muschio.ae/en/track",
      ctaLabel: "Track",
      pricingSummary: summary,
    });
    expect(emailHtml).toContain("Subtotal");
    expect(emailHtml).toContain("VAT (5% included)");
    expect(emailHtml).not.toContain("Discount (");
    expect(emailHtml).not.toContain("-AED 0.00");
  });

  it("renders matching discount breakdown and struck-through price in HTML receipt and confirmation email", () => {
    const summary = computeOrderPricingSummary(discountedOrder);
    const html = GuestOrderAccessService.renderReceiptHtml({
      order: discountedOrder,
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(html).toContain("Official Payment Receipt");
    expect(html).toContain("PAID");
    expect(html).toContain("Discount (SIDE10 · Winter Offer)");
    expect(html).toContain("-AED 140.00");
    expect(html).toContain("line-through");
    expect(html).toContain("AED 1,550.00");
    expect(html).toContain("VAT (5% included)");
    expect(html).toContain("@media (max-width: 600px)");
    expect(html).toContain("data-label=\"Unit Price\"");
    expect(html).toContain("data-label=\"Line Total\"");

    const multiDiscountHtml = GuestOrderAccessService.renderReceiptHtml({
      order: {
        ...discountedOrder,
        discountAmount: 190,
        totalAmount: 1210,
        appliedPromotions: [
          { code: "SIDE10", nameEn: "Winter Offer", nameAr: "عرض الشتاء", type: "PERCENTAGE", discountAmount: 140 },
          { code: null, nameEn: "Muschio Privilege Rewards", nameAr: "مكافآت مسكيو", type: "LOYALTY", discountAmount: 50 },
        ],
      },
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(multiDiscountHtml).toContain("Discount (SIDE10 · Winter Offer)");
    expect(multiDiscountHtml).toContain("-AED 140.00");
    expect(multiDiscountHtml).toContain("Discount (Muschio Privilege Rewards)");
    expect(multiDiscountHtml).toContain("-AED 50.00");

    const emailHtml = NotificationService.renderTransactionalHtml({
      locale: "en",
      orderNumber: discountedOrder.orderNumber,
      customerName: "Nora",
      title: "Payment Confirmed",
      stateBadge: "Payment Confirmed",
      body: "Thanks",
      nextStep: "Preparing",
      ctaUrl: "https://www.muschio.ae/en/track",
      ctaLabel: "Track Order",
      pricingSummary: summary,
    });
    expect(emailHtml).toContain("Discount (SIDE10 · Winter Offer)");
    expect(emailHtml).toContain("-AED 140.00");
    expect(emailHtml).toContain("AED 1,260.00");
    expect(emailHtml).toContain("VAT (5% included)");
  });

  it("distinguishes PAID receipt PDF from UNPAID/COD order summary PDF", async () => {
    const paidPdf = await BillingDocumentService.renderOrderReceiptPdf({
      order: discountedOrder,
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(paidPdf.isPaid).toBe(true);
    expect(paidPdf.filename).toBe("Muschio-Receipt-MSC-2026-753374.pdf");
    expect(paidPdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const codPdf = await BillingDocumentService.renderOrderReceiptPdf({
      order: unpaidCodOrder,
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(codPdf.isPaid).toBe(false);
    expect(codPdf.filename).toBe("Muschio-Order-Summary-MSC-2026-753374.pdf");
    expect(codPdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const codHtml = GuestOrderAccessService.renderReceiptHtml({
      order: unpaidCodOrder,
      policy: TEST_POLICY,
      locale: "en",
    });
    expect(codHtml).toContain("UNPAID / COD");
    expect(codHtml).toContain("Amount Due on Delivery");
    expect(codHtml).not.toContain("Official Payment Receipt");

    const arPdf = await renderBillingDocumentPdf({
      version: 1,
      documentType: "PAYMENT_RECEIPT",
      documentNumber: "RCP-MSC-2026-753374",
      isTaxCompliantInvoice: false,
      orderId: discountedOrder.id,
      orderNumber: discountedOrder.orderNumber,
      orderDate: discountedOrder.createdAt,
      issuedAt: discountedOrder.createdAt,
      locale: "ar",
      currency: "AED",
      merchant: {
        legalEntityNameEn: TEST_POLICY.legalEntityNameEn,
        legalEntityNameAr: TEST_POLICY.legalEntityNameAr,
        address: "Dubai, UAE",
        email: TEST_POLICY.supportEmail,
        phone: TEST_POLICY.supportPhone,
        trn: null,
        countryCode: "AE",
      },
      customer: { name: "Nora", addressLines: ["Dubai, AE"] },
      payment: { status: "CAPTURED", method: "CREDIT_CARD" },
      items: [
        {
          sku: "INI-SE-90",
          productNameEn: "INITIO Side Effect EDP 90ml",
          productNameAr: "إنيشيو سايد إفكت 90 مل",
          brandName: "INITIO",
          sizeLabel: "90ml",
          quantity: 1,
          unitPrice: "1400.00",
          originalUnitPrice: "1550.00",
          totalPrice: "1400.00",
          originalTotalPrice: "1550.00",
          taxRatePercent: "5.00",
          taxAmount: "66.67",
        },
      ],
      totals: {
        subtotal: "1400.00",
        discount: "140.00",
        discountCode: "SIDE10",
        discountLabelEn: "Winter Offer",
        discountLabelAr: "عرض الشتاء",
        discountType: "PERCENTAGE",
        shipping: "0.00",
        codFee: "0.00",
        taxRatePercent: "5",
        taxInclusive: true,
        tax: "60.00",
        total: "1260.00",
      },
      notes: null,
    });
    expect(arPdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  }, 15000);
});
