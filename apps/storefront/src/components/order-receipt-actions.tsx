"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Printer,
  RefreshCw,
} from "lucide-react";
import { muschioApi } from "@/lib/api";

interface OrderReceiptActionsProps {
  orderNumber: string;
  paymentStatus?: string | null;
  orderStatus?: string | null;
  paymentMethod?: string | null;
  locale: "en" | "ar";
  accessToken?: string | null;
  layout?: "grid" | "inline";
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|Snapchat|Line\/|MicroMessenger|Twitter|LinkedInApp/i.test(
    ua,
  );
}

export function OrderReceiptActions({
  orderNumber,
  paymentStatus,
  orderStatus,
  paymentMethod,
  locale,
  accessToken,
  layout = "grid",
}: OrderReceiptActionsProps) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => (isAr ? ar : en);

  const [inAppBrowser, setInAppBrowser] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setInAppBrowser(detectInAppBrowser());
  }, []);

  const normPayStatus = String(paymentStatus || "").toUpperCase();
  const normOrderStatus = String(orderStatus || "").toUpperCase();
  const isCod =
    String(paymentMethod || "").toUpperCase() === "CASH_ON_DELIVERY" ||
    String(paymentMethod || "").toUpperCase() === "COD";
  const isPaid =
    normPayStatus === "CAPTURED" ||
    normPayStatus === "PARTIALLY_REFUNDED" ||
    normPayStatus === "REFUNDED" ||
    ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "REFUNDED"].includes(
      normOrderStatus,
    );

  const downloadUrl = muschioApi.getOrderReceiptUrl(orderNumber, {
    locale,
    download: true,
    format: "pdf",
    token: accessToken,
  });
  const viewPdfUrl = muschioApi.getOrderReceiptUrl(orderNumber, {
    locale,
    format: "pdf",
    token: accessToken,
  });
  const printableHtmlUrl = muschioApi.getOrderReceiptUrl(orderNumber, {
    locale,
    format: "html",
    token: accessToken,
  });
  const checkUrl = muschioApi.getOrderReceiptUrl(orderNumber, {
    locale,
    format: "pdf",
    token: accessToken,
    check: true,
  });

  const handleDownloadClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (downloading) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setActionError("");
    setDownloading(true);
    try {
      const res = await fetch(checkUrl, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        let message = c(
          "We couldn't prepare your document right now. Please refresh or verify your order access.",
          "تعذر تجهيز المستند حالياً. يرجى تحديث الصفحة أو التحقق من الوصول إلى طلبك.",
        );
        if (res.status === 401 || res.status === 403) {
          message = c(
            "Your access session expired or doesn't match this order. Please verify your email in Track Order to download this PDF.",
            "انتهت صلاحية الجلسة أو لا تملك صلاحية الوصول لهذا الطلب. يرجى التحقق من بريدك في صفحة تتبع الطلب لتنزيل ملف PDF.",
          );
        }
        setActionError(message);
        return;
      }
      // Navigate directly to the real HTTPS PDF endpoint (never blob: URLs)
      window.location.assign(downloadUrl);
    } catch {
      setActionError(
        c(
          "Network error while preparing your PDF. Please check your connection and try again.",
          "خطأ في الاتصال أثناء تجهيز ملف PDF. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.",
        ),
      );
    } finally {
      setTimeout(() => setDownloading(false), 600);
    }
  };

  const handleCopyLink = async () => {
    try {
      const absoluteUrl =
        typeof window !== "undefined"
          ? new URL(viewPdfUrl, window.location.origin).toString()
          : viewPdfUrl;
      await navigator.clipboard.writeText(absoluteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setActionError(
        c(
          "Could not copy link automatically. Use the Printable View link below or open this page in Safari/Chrome.",
          "تعذر نسخ الرابط تلقائياً. افتح النسخة القابلة للطباعة أدناه أو افتح الصفحة في Safari أو Chrome.",
        ),
      );
    }
  };

  const downloadLabel = isPaid
    ? c("Download Receipt (PDF)", "تنزيل الإيصال (PDF)")
    : c("Download Order Summary (PDF)", "تنزيل ملخص الطلب (PDF)");
  const viewLabel = isPaid
    ? c("View & Print Receipt", "عرض وطباعة الإيصال")
    : c("View Order Summary", "عرض ملخص الطلب");

  return (
    <div className="space-y-2.5 w-full" data-testid="order-receipt-actions">
      {!isPaid && (
        <div
          data-testid="receipt-unpaid-status"
          className="flex items-start gap-2 px-3 py-2 border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 text-[11px] text-amber-900 dark:text-amber-200 rounded-sm leading-relaxed"
        >
          <FileText size={13} className="shrink-0 mt-0.5" />
          <span>
            {isCod
              ? c(
                  "Paid receipt: available once payment is confirmed on delivery. Below is your unpaid COD Order Summary / Invoice.",
                  "إيصال الدفع: يُصدر بعد تأكيد السداد عند الاستلام. يمكنك أدناه عرض أو تنزيل ملخص/فاتورة الطلب غير المدفوع.",
                )
              : c(
                  "Paid receipt: available once payment is confirmed. Below is your Order Summary / Invoice.",
                  "إيصال الدفع: يُصدر بعد تأكيد السداد. يمكنك أدناه عرض أو تنزيل ملخص/فاتورة الطلب.",
                )}
          </span>
        </div>
      )}

      <div
        className={
          layout === "grid"
            ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            : "flex flex-wrap items-center gap-2.5"
        }
      >
        <a
          href={downloadUrl}
          onClick={handleDownloadClick}
          data-testid="order-download-receipt-link"
          aria-busy={downloading}
          className="w-full sm:w-auto py-2.5 px-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white text-xs text-neutral-800 dark:text-neutral-200 font-sans font-medium flex items-center justify-center gap-2 rounded-sm transition-colors min-h-[42px]"
        >
          {downloading ? (
            <RefreshCw size={13} className="animate-spin shrink-0" />
          ) : (
            <Download size={13} className="shrink-0" />
          )}
          <span>
            {downloading ? c("Preparing PDF…", "جاري تجهيز PDF…") : downloadLabel}
          </span>
        </a>

        <a
          href={inAppBrowser ? printableHtmlUrl : viewPdfUrl}
          target={inAppBrowser ? undefined : "_blank"}
          rel={inAppBrowser ? undefined : "noopener noreferrer"}
          data-testid="order-view-receipt-link"
          className="w-full sm:w-auto py-2.5 px-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white text-xs text-neutral-800 dark:text-neutral-200 font-sans font-medium flex items-center justify-center gap-2 rounded-sm transition-colors min-h-[42px]"
        >
          <Printer size={13} className="shrink-0" />
          <span>{viewLabel}</span>
        </a>
      </div>

      {actionError && (
        <div
          role="alert"
          data-testid="order-receipt-error"
          className="p-2.5 border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs rounded-sm flex items-start gap-2 leading-relaxed"
        >
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>{actionError}</p>
            <a
              href={printableHtmlUrl}
              className="inline-flex items-center gap-1 underline underline-offset-4 font-medium"
            >
              <span>{c("Open printable HTML version", "فتح النسخة القابلة للطباعة")}</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {inAppBrowser && (
        <div
          data-testid="webview-download-helper"
          className="p-3 border border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-neutral-900/60 text-[11px] text-neutral-600 dark:text-neutral-300 rounded-sm space-y-2 leading-relaxed"
        >
          <p>
            {c(
              "In-app browsers (like Instagram) may block PDF downloads and printing. Open this link in Safari or Chrome to save or print.",
              "قد تمنع متصفحات التطبيقات (مثل إنستغرام) تنزيل ملفات PDF أو الطباعة. افتح الرابط في Safari أو Chrome للحفظ أو الطباعة.",
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 rounded-sm"
            >
              {copiedLink ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>
                {copiedLink
                  ? c("PDF Link Copied", "تم نسخ الرابط")
                  : c("Copy PDF Link", "نسخ رابط PDF")}
              </span>
            </button>
            <a
              href={printableHtmlUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 rounded-sm"
            >
              <ExternalLink size={12} />
              <span>{c("Open Printable View", "فتح عرض الطباعة")}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
