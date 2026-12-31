export type BillingDocumentType =
  | "ORDER_INVOICE"
  | "TAX_INVOICE"
  | "PAYMENT_RECEIPT"
  | "CREDIT_NOTE";

export type BillingDocumentStatus = "ISSUED" | "BLOCKED" | "VOID";

export interface BillingDocumentSummary {
  id: string;
  documentNumber: string;
  documentType: BillingDocumentType;
  status: BillingDocumentStatus;
  orderId: string;
  orderNumber: string;
  paymentId?: string | null;
  refundReference?: string | null;
  originalDocumentId?: string | null;
  originalDocumentNumber?: string | null;
  currency: string;
  subtotalAmount: number;
  discountAmount: number;
  shippingAmount: number;
  codFeeAmount: number;
  taxAmount: number;
  totalAmount: number;
  paymentStatus: string;
  paymentMethod?: string | null;
  locale: "en" | "ar";
  blockerCode?: string | null;
  blockerMessage?: string | null;
  pdfSha256?: string | null;
  issuedAt: string;
  hasPdf: boolean;
  downloadUrl: string;
  previewUrl: string;
}

export interface BillingDocumentLineItem {
  sku: string;
  productNameEn: string;
  productNameAr: string;
  brandName: string;
  sizeLabel: string;
  quantity: number;
  unitPrice: string;
  originalUnitPrice?: string | null;
  totalPrice: string;
  originalTotalPrice?: string | null;
  taxRatePercent: string;
  taxAmount: string;
}

export interface BillingDocumentSnapshot {
  version: 1;
  documentType: BillingDocumentType;
  documentNumber: string;
  isTaxCompliantInvoice: boolean;
  orderId: string;
  orderNumber: string;
  orderDate: string;
  issuedAt: string;
  locale: "en" | "ar";
  currency: string;
  merchant: {
    legalEntityNameEn: string;
    legalEntityNameAr: string;
    address: string;
    email: string;
    phone?: string | null;
    trn?: string | null;
    countryCode: string;
  };
  customer: {
    name: string;
    email?: string | null;
    phone?: string | null;
    addressLines: string[];
  };
  payment: {
    status: string;
    method: string;
    gatewayReference?: string | null;
    cardBrand?: string | null;
    cardLast4?: string | null;
    paidAt?: string | null;
    installmentsCount?: number | null;
  };
  refund?: {
    reference?: string | null;
    reason?: string | null;
    method?: string | null;
    voucherCode?: string | null;
    refundedAt?: string | null;
    originalDocumentNumber?: string | null;
  } | null;
  items: BillingDocumentLineItem[];
  totals: {
    subtotal: string;
    discount: string;
    discountCode?: string | null;
    discountLabelEn?: string | null;
    discountLabelAr?: string | null;
    discountType?: string | null;
    appliedDiscounts?: Array<{
      code?: string | null;
      labelEn?: string | null;
      labelAr?: string | null;
      type?: string | null;
      amount: string;
    }>;
    shipping: string;
    codFee: string;
    taxRatePercent: string;
    taxInclusive?: boolean;
    tax: string;
    total: string;
  };
  notes?: string | null;
}

export interface BillingComplianceBlocker {
  code: string;
  severity: "BLOCKER" | "WARNING" | "INFO";
  messageEn: string;
  messageAr: string;
  remediationEn: string;
}
