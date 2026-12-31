"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { muschioApi } from "@/lib/api";

interface OrderBillingDocumentsProps {
  orderNumber: string;
  paymentStatus?: string | null;
  orderStatus?: string | null;
  locale: "en" | "ar";
  accessToken?: string | null;
}

export function OrderBillingDocuments({
  orderNumber,
  paymentStatus,
  orderStatus,
  locale,
  accessToken,
}: OrderBillingDocumentsProps) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => (isAr ? ar : en);

  const [documents, setDocuments] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    muschioApi
      .getOrderDocuments(orderNumber, { token: accessToken })
      .then((res) => {
        if (!active) return;
        setDocuments(Array.isArray(res?.documents) ? res.documents : []);
      })
      .catch(() => {
        if (!active) return;
        setDocuments([]);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [orderNumber, accessToken, paymentStatus, orderStatus]);

  const issuedDocs = documents.filter((d) => d.status === "ISSUED");
  const isPaid =
    paymentStatus === "CAPTURED" ||
    paymentStatus === "PARTIALLY_REFUNDED" ||
    paymentStatus === "REFUNDED" ||
    ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "REFUNDED"].includes(
      String(orderStatus || ""),
    );

  const labelForDoc = (type: string) => {
    switch (type) {
      case "PAYMENT_RECEIPT":
        return c("Download Receipt", "تنزيل الإيصال");
      case "CREDIT_NOTE":
        return c("Download Credit Note", "تنزيل الإشعار الدائن");
      case "TAX_INVOICE":
        return c("Download Tax Invoice", "تنزيل الفاتورة الضريبية");
      default:
        return c("Download Invoice", "تنزيل الفاتورة");
    }
  };

  if (!loaded) {
    return (
      <div className="pt-3 text-xs text-muted-foreground">
        {c("Checking invoice and receipt availability…", "جاري التحقق من الفاتورة والإيصال…")}
      </div>
    );
  }

  if (issuedDocs.length === 0) {
    return (
      <div
        data-testid="billing-documents-preparing"
        className="mt-3 p-3 border border-border/60 bg-muted/20 text-xs text-muted-foreground leading-relaxed"
      >
        <p className="font-medium text-foreground mb-1 flex items-center gap-1.5">
          <FileText size={13} />
          {c("Invoices & Receipts", "الفواتير والإيصالات")}
        </p>
        <p>
          {isPaid
            ? c(
                "Your PDF receipt and invoice are being prepared. You can download them here or from Track Order once ready, and we will also email them to you.",
                "جاري تجهيز الفاتورة والإيصال بصيغة PDF. يمكنك تنزيلهما هنا أو من صفحة تتبع الطلب فور جاهزيتهما، كما سنرسلهما عبر البريد الإلكتروني.",
              )
            : c(
                "Official paid receipts are issued after payment is confirmed. You can view or download your Order Summary below anytime.",
                "يتم إصدار إيصالات الدفع الرسمية بعد تأكيد السداد. يمكنك عرض أو تنزيل ملخص الطلب أدناه في أي وقت.",
              )}
        </p>
      </div>
    );
  }

  return (
    <div data-testid="billing-documents-list" className="mt-3 space-y-2">
      {issuedDocs.map((doc) => (
        <div
          key={doc.id}
          className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-border/60 bg-background text-xs"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="font-mono text-[11px] font-medium text-foreground truncate">
              {doc.documentNumber}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {doc.documentType === "PAYMENT_RECEIPT"
                ? c("Paid Receipt (PDF)", "إيصال دفع (PDF)")
                : doc.documentType === "CREDIT_NOTE"
                  ? c("Credit Note (PDF)", "إشعار دائن (PDF)")
                  : doc.documentType === "TAX_INVOICE"
                    ? c("Tax Invoice (PDF)", "فاتورة ضريبية (PDF)")
                    : c("Order Invoice (PDF)", "فاتورة طلب (PDF)")}
              {" · "}
              {Number(doc.totalAmount).toFixed(2)} {doc.currency}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={muschioApi.getOrderDocumentPdfUrl(orderNumber, doc.id, {
                token: accessToken,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-border text-foreground text-[11px] font-medium hover:border-foreground transition-colors"
            >
              <FileText size={12} />
              <span>{c("View", "عرض")}</span>
            </a>
            <a
              href={muschioApi.getOrderDocumentPdfUrl(orderNumber, doc.id, {
                download: true,
                token: accessToken,
              })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-foreground bg-foreground text-background text-[11px] font-medium hover:opacity-90 transition-opacity"
            >
              <Download size={12} />
              <span>{labelForDoc(doc.documentType)}</span>
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}
