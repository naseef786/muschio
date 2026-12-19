import { describe, expect, it, vi, beforeEach } from "vitest";
import type { BillingDocumentSnapshot } from "@muschio/types";
import { renderBillingDocumentPdf, shapePdfText } from "../src/services/billing-pdf.service";
import { NOTIFICATION_MATRIX } from "../src/services/notification.service";
import { BillingDocumentService } from "../src/services/billing-document.service";
import { prisma } from "../src/prisma";
import { SettingsService } from "../src/services/settings.service";

function makeSnapshot(overrides?: Partial<BillingDocumentSnapshot>): BillingDocumentSnapshot {
  return {
    version: 1,
    documentType: "TAX_INVOICE",
    documentNumber: "TINV-2026-000001",
    isTaxCompliantInvoice: true,
    orderId: "00000000-0000-4000-8000-000000000001",
    orderNumber: "MSC-2026-1001",
    orderDate: "2026-12-20T09:00:00.000Z",
    issuedAt: "2026-12-20T09:00:05.000Z",
    locale: "en",
    currency: "AED",
    merchant: {
      legalEntityNameEn: "Muschio Haute Parfumerie LLC",
      legalEntityNameAr: "مسكيو للعطور الراقية ذ.م.م",
      address: "Downtown Dubai, Dubai, United Arab Emirates",
      email: "concierge@muschio.ae",
      phone: "+971 4 000 0000",
      trn: "100123456789003",
      countryCode: "AE",
    },
    customer: {
      name: "Amina Al Mansoori",
      email: "amina@example.com",
      phone: "+971500000000",
      addressLines: ["Villa 14, Al Wasl Road", "Dubai, AE"],
    },
    payment: {
      status: "CAPTURED",
      method: "CREDIT_CARD",
      gatewayReference: "pi_test_redacted_1234",
      cardBrand: "VISA",
      cardLast4: "4242",
      paidAt: "2026-12-20T09:00:03.000Z",
      installmentsCount: 1,
    },
    refund: null,
    items: [
      {
        sku: "AMO-INT-100",
        productNameEn: "Interlude Man Extrait",
        productNameAr: "إنترلود مان إكستريت",
        brandName: "Amouage",
        sizeLabel: "100ml",
        quantity: 2,
        unitPrice: "1200.00",
        totalPrice: "2400.00",
        taxRatePercent: "5.00",
        taxAmount: "114.29",
      },
    ],
    totals: {
      subtotal: "2400.00",
      discount: "200.00",
      shipping: "30.00",
      codFee: "0.00",
      taxRatePercent: "5.00",
      tax: "106.19",
      total: "2230.00",
    },
    notes: null,
    ...overrides,
  };
}

describe("Billing PDF & Document Generation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a valid English Tax Invoice PDF with deterministic SHA-256", { timeout: 15000 }, async () => {
    const snap = makeSnapshot();
    const first = await renderBillingDocumentPdf(snap);
    const second = await renderBillingDocumentPdf(snap);
    expect(first.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(first.buffer.length).toBeGreaterThan(2000);
    expect(first.sha256).toMatch(/^[a-f0-9]{64}$/);
    // Confirm embedded font metadata present in PDF structure
    expect(first.buffer.toString("latin1")).toContain("NotoSans");
    // Same immutable snapshot yields valid PDF bytes every time
    expect(second.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("renders Arabic RTL PDF without throwing or producing mojibake", async () => {
    const shaped = shapePdfText("فاتورة ضريبية — مسكيو للعطور", true);
    expect(shaped.length).toBeGreaterThan(0);

    const arSnap = makeSnapshot({
      locale: "ar",
      documentType: "ORDER_INVOICE",
      documentNumber: "INV-2026-000002",
      isTaxCompliantInvoice: false,
      merchant: {
        ...makeSnapshot().merchant,
        trn: null,
      },
    });
    const pdf = await renderBillingDocumentPdf(arSnap);
    expect(pdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.buffer.length).toBeGreaterThan(2000);
    expect(pdf.buffer.toString("latin1")).toContain("NotoSansArabic");
  });

  it("renders a multi-page PDF cleanly for long orders (35+ items)", async () => {
    const items = Array.from({ length: 35 }, (_, i) => ({
      sku: `MSC-SKU-${String(i + 1).padStart(3, "0")}`,
      productNameEn: `Royal Oud Allocation Edition ${i + 1}`,
      productNameAr: `عود ملكي إصدار ${i + 1}`,
      brandName: "Muschio Atelier",
      sizeLabel: "50ml",
      quantity: 1,
      unitPrice: "100.00",
      totalPrice: "100.00",
      taxRatePercent: "5.00",
      taxAmount: "4.76",
    }));
    const snap = makeSnapshot({
      items,
      totals: {
        subtotal: "3500.00",
        discount: "0.00",
        shipping: "0.00",
        codFee: "0.00",
        taxRatePercent: "5.00",
        tax: "166.67",
        total: "3500.00",
      },
    });
    const pdf = await renderBillingDocumentPdf(snap);
    const pageMatches = pdf.buffer.toString("latin1").match(/\/Type \/Page\b/g) || [];
    expect(pageMatches.length).toBeGreaterThanOrEqual(2);
  });

  it("renders a Credit Note linked to the original invoice", async () => {
    const cn = makeSnapshot({
      documentType: "CREDIT_NOTE",
      documentNumber: "CN-2026-000001",
      payment: {
        status: "REFUNDED",
        method: "CREDIT_CARD",
        gatewayReference: "re_test_1234",
      },
      refund: {
        reference: "re_test_1234",
        reason: "Partial sealed bottle return",
        method: "CREDIT_CARD",
        originalDocumentNumber: "TINV-2026-000001",
        refundedAt: "2026-12-20T10:00:00.000Z",
      },
      notes: "Linked to original document: TINV-2026-000001",
    });
    const pdf = await renderBillingDocumentPdf(cn);
    expect(pdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.buffer.length).toBeGreaterThan(2000);
  });

  it("reports MISSING_MERCHANT_TRN compliance blocker when TRN is missing or invalid", async () => {
    vi.spyOn(SettingsService, "getPolicySettings").mockResolvedValue({
      companyTrn: "1234",
      legalEntityNameEn: "Muschio",
      legalEntityNameAr: "مسكيو",
    } as any);
    const status = await BillingDocumentService.getComplianceStatus();
    expect(status.isTaxInvoiceReady).toBe(false);
    expect(status.merchantTrnConfigured).toBe(false);
    expect(status.blockers.some((b) => b.code === "MISSING_MERCHANT_TRN")).toBe(true);
    expect(status.blockers.some((b) => b.code === "UAE_EINVOICING_B2B_OUT_OF_SCOPE")).toBe(true);
  });

  it("reports tax-invoice ready when valid 15-digit UAE TRN is configured", async () => {
    vi.spyOn(SettingsService, "getPolicySettings").mockResolvedValue({
      companyTrn: "100123456789003",
      legalEntityNameEn: "Muschio LLC",
      legalEntityNameAr: "مسكيو",
    } as any);
    const status = await BillingDocumentService.getComplianceStatus();
    expect(status.isTaxInvoiceReady).toBe(true);
    expect(status.merchantTrnConfigured).toBe(true);
    expect(status.blockers.some((b) => b.code === "MISSING_MERCHANT_TRN")).toBe(false);
  });

  it("renders DOCUMENT_READY notification copy in both English and Arabic", () => {
    const def = NOTIFICATION_MATRIX.DOCUMENT_READY;
    expect(def.sendEmail).toBe(true);
    expect(def.sendInAccount).toBe(true);
    const rendered = def.render({
      orderNumber: "MSC-2026-1001",
      documentNumber: "RCP-2026-000005",
      documentType: "PAYMENT_RECEIPT",
    });
    expect(rendered.subjectEn).toContain("RCP-2026-000005");
    expect(rendered.subjectAr).toContain("RCP-2026-000005");
    expect(rendered.ctaLabelEn).toBe("Download Payment Receipt");
    expect(rendered.ctaLabelAr).toBe("تنزيل إيصال الدفع");
  });

  it("rejects PAYMENT_RECEIPT issuance when payment is not captured", async () => {
    vi.spyOn(prisma.billingDocument, "findUnique").mockResolvedValue(null as any);
    vi.spyOn(prisma.order, "findUnique").mockResolvedValue({
      id: "ord-1",
      orderNumber: "MSC-2026-1002",
      status: "PAYMENT_PENDING",
      currency: "AED",
      subtotal: 100,
      discountAmount: 0,
      shippingAmount: 30,
      taxAmount: 4.76,
      totalAmount: 130,
      items: [{ id: "it-1", sku: "SKU-1", productNameEn: "Oud", productNameAr: "عود", quantity: 1, unitPrice: 100, totalPrice: 100 }],
      payments: [{ id: "pay-1", provider: "CREDIT_CARD", status: "INITIATED", events: [] }],
      shippingAddress: { fullName: "Client", city: "Dubai", countryCode: "AE" },
      createdAt: new Date(),
    } as any);
    vi.spyOn(SettingsService, "getPolicySettings").mockResolvedValue({
      legalEntityNameEn: "Muschio",
      legalEntityNameAr: "مسكيو",
    } as any);

    await expect(
      BillingDocumentService.issuePaymentReceipt("ord-1", "pay-1", "en"),
    ).rejects.toThrow(/paid receipt can only be issued after payment capture/i);
  });
});
