"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  ReceiptText,
} from "lucide-react";

export type StepVisualState = "completed" | "current" | "upcoming" | "stopped";

export interface TrackerStepStates {
  placed: StepVisualState;
  preparing: StepVisualState;
  shipped: StepVisualState;
  delivered: StepVisualState;
}

export interface TrackerEventItem {
  id: string;
  milestoneKey?: string;
  status: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  timestamp: string | null;
  completed: boolean;
  carrier?: string | null;
  trackingNumber?: string | null;
}

export interface OrderDeliveryAgent {
  name: string;
  phone?: string | null;
  vehicle?: string | null;
  window?: string | null;
  outForDeliveryAt?: string | null;
}

export interface OrderProgressTrackerProps {
  status: string;
  currentStage?: string;
  stepStates?: TrackerStepStates | null;
  events?: TrackerEventItem[];
  carrier?: string | null;
  trackingNumber?: string | null;
  estimatedDelivery?: string | null;
  deliveryAgent?: OrderDeliveryAgent | null;
  paymentStatus?: string | null;
  refundTotal?: number;
  refundPending?: number;
  currency?: string;
  locale: "en" | "ar";
  compact?: boolean;
}

function deriveStepStates(statusRaw: string): TrackerStepStates {
  const status = String(statusRaw || "").toUpperCase();
  if (["CANCELLED", "REFUNDED", "PAYMENT_FAILED"].includes(status)) {
    return {
      placed: "completed",
      preparing: "stopped",
      shipped: "stopped",
      delivered: "stopped",
    };
  }
  if (status === "DELIVERED") {
    return {
      placed: "completed",
      preparing: "completed",
      shipped: "completed",
      delivered: "completed",
    };
  }
  if (status === "SHIPPED" || status === "PARTIALLY_SHIPPED") {
    return {
      placed: "completed",
      preparing: "completed",
      shipped: "current",
      delivered: "upcoming",
    };
  }
  if (status === "FULFILLING") {
    return {
      placed: "completed",
      preparing: "current",
      shipped: "upcoming",
      delivered: "upcoming",
    };
  }
  // PENDING, PAYMENT_PENDING, AUTHORIZED, PAID -> Order Placed is active; Preparing stays upcoming
  return {
    placed: "current",
    preparing: "upcoming",
    shipped: "upcoming",
    delivered: "upcoming",
  };
}

function formatDate(iso: string | null | undefined, locale: "en" | "ar"): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(locale === "ar" ? "ar-AE" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OrderProgressTracker({
  status,
  stepStates: providedStates,
  events = [],
  carrier,
  trackingNumber,
  estimatedDelivery,
  deliveryAgent,
  paymentStatus,
  refundTotal = 0,
  refundPending = 0,
  currency = "AED",
  locale,
  compact = false,
}: OrderProgressTrackerProps) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => (isAr ? ar : en);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const normalizedStatus = String(status || "PENDING").toUpperCase();
  const isCancelled = normalizedStatus === "CANCELLED";
  const isRefunded = normalizedStatus === "REFUNDED";
  const isPaymentFailed = normalizedStatus === "PAYMENT_FAILED";
  const isPaidWaiting = normalizedStatus === "PAID";
  const isStopped = isCancelled || isRefunded || isPaymentFailed;

  const states = providedStates || deriveStepStates(normalizedStatus);

  const steps: Array<{
    key: keyof TrackerStepStates;
    labelEn: string;
    labelAr: string;
    descEn: string;
    descAr: string;
    icon: React.ReactNode;
    timestamp: string | null;
  }> = [
    {
      key: "placed",
      labelEn: "Order Placed",
      labelAr: "تم استلام الطلب",
      descEn: isPaidWaiting ? "Order confirmed & paid" : "We received your order",
      descAr: isPaidWaiting ? "تم تأكيد الطلب والدفع" : "تم استلام طلبك بنجاح",
      icon: <ReceiptText className="w-4 h-4" aria-hidden="true" />,
      timestamp:
        events.find((e) => e.milestoneKey === "PLACED" || e.status === "PENDING")?.timestamp || null,
    },
    {
      key: "preparing",
      labelEn: "Preparing",
      labelAr: "جاري التجهيز",
      descEn: isStopped ? "Stopped" : "Packing your order",
      descAr: isStopped ? "توقفت المرحلة" : "تجهيز وتغليف طلبك",
      icon: <Package className="w-4 h-4" aria-hidden="true" />,
      timestamp:
        events.find((e) => e.milestoneKey === "PREPARING" || e.status === "FULFILLING")
          ?.timestamp || null,
    },
    {
      key: "shipped",
      labelEn: "Shipped",
      labelAr: "تم الشحن",
      descEn: isStopped ? "Stopped" : carrier ? `With ${carrier}` : "On the way to you",
      descAr: isStopped ? "توقفت المرحلة" : carrier ? `مع ${carrier}` : "الشحنة في الطريق إليك",
      icon: <Truck className="w-4 h-4" aria-hidden="true" />,
      timestamp:
        events.find((e) => e.milestoneKey === "SHIPPED" || e.status === "SHIPPED")?.timestamp ||
        null,
    },
    {
      key: "delivered",
      labelEn: "Delivered",
      labelAr: "تم التوصيل",
      descEn: isStopped ? "Stopped" : "Order delivered",
      descAr: isStopped ? "توقفت المرحلة" : "تم تسليم الطلب",
      icon: <CheckCircle2 className="w-4 h-4" aria-hidden="true" />,
      timestamp:
        events.find((e) => e.milestoneKey === "DELIVERED" || e.status === "DELIVERED")
          ?.timestamp || null,
    },
  ];

  const completedIndex = (() => {
    if (states.delivered === "completed") return 3;
    if (states.shipped === "current" || states.shipped === "completed") return 2;
    if (states.preparing === "current" || states.preparing === "completed") return 1;
    return 0;
  })();

  const progressPercent = (completedIndex / (steps.length - 1)) * 100;

  // Latest confirmed update with a real timestamp (or last completed event)
  const latestUpdate = [...events]
    .filter((e) => e.completed)
    .sort((a, b) => {
      if (a.timestamp && b.timestamp) {
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      }
      return a.timestamp ? -1 : b.timestamp ? 1 : 0;
    })[0];

  const handleCopyTracking = async () => {
    if (!trackingNumber) return;
    try {
      await navigator.clipboard.writeText(trackingNumber);
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <section
      aria-label={c("Order progress", "تقدم الطلب")}
      dir={isAr ? "rtl" : "ltr"}
      className="w-full rounded-sm border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-4 sm:p-6 space-y-5"
    >
      {/* Status Banner for Cancelled / Refunded / Payment Failed / Paid Awaiting Preparation */}
      {isStopped && (
        <div
          role="status"
          className="flex items-start gap-3 p-3.5 rounded-sm border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-red-900 dark:text-red-200"
        >
          <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm leading-relaxed">
            <p className="font-semibold">
              {isCancelled
                ? c("Order cancelled", "تم إلغاء الطلب")
                : isRefunded
                  ? c("Order refunded", "تم استرداد قيمة الطلب")
                  : c("Payment could not be completed", "تعذر إتمام الدفع")}
            </p>
            <p className="text-xs opacity-90">
              {isCancelled
                ? refundTotal > 0
                  ? c(
                      `This order will not ship. Refund completed: ${refundTotal.toFixed(2)} ${currency}.`,
                      `لن يتم شحن هذا الطلب. تم استرداد مبلغ ${refundTotal.toFixed(2)} ${currency}.`,
                    )
                  : refundPending > 0 || paymentStatus === "CAPTURED"
                    ? c(
                        "This order will not ship. Your refund is pending and its status will update here.",
                        "لن يتم شحن هذا الطلب. عملية الاسترداد قيد المعالجة وسيتم تحديث حالتها هنا.",
                      )
                    : c(
                        "This order will not ship and no payment was captured.",
                        "لن يتم شحن هذا الطلب ولم يتم خصم أي مبلغ.",
                      )
                : isRefunded
                  ? c(
                      `Refund completed: ${refundTotal > 0 ? `${refundTotal.toFixed(2)} ${currency}` : "Processed"}.`,
                      `تم إكمال الاسترداد${refundTotal > 0 ? `: ${refundTotal.toFixed(2)} ${currency}` : ""}.`,
                    )
                  : c(
                      "Please check your payment method or place a new order.",
                      "يرجى التحقق من طريقة الدفع أو إعادة المحاولة.",
                    )}
            </p>
          </div>
        </div>
      )}

      {!isStopped && isPaidWaiting && (
        <div
          role="status"
          className="flex items-start gap-3 p-3.5 rounded-sm border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-950 dark:text-emerald-200"
        >
          <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm leading-relaxed">
            {c(
              "Payment confirmed — waiting to start preparing your order. You can still cancel before preparation begins.",
              "تم تأكيد الدفع — بانتظار بدء تجهيز طلبك. لا يزال بإمكانك إلغاء الطلب قبل بدء التجهيز.",
            )}
          </p>
        </div>
      )}

      {/* Horizontal (Desktop) / Vertical (Mobile) Progress Stepper */}
      <div className="relative">
        {/* Horizontal connecting rail (desktop) */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute top-5 start-[12.5%] end-[12.5%] h-[2px] bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden"
        >
          {!isStopped && (
            <div
              className="h-full bg-neutral-950 dark:bg-white transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          )}
        </div>

        <ol className="flex flex-col md:grid md:grid-cols-4 gap-0 md:gap-3 relative z-10 list-none m-0 p-0">
          {steps.map((step, index) => {
            const state = states[step.key];
            const isCompleted = state === "completed";
            const isCurrent = state === "current";
            const isStepStopped = state === "stopped";
            const isLast = index === steps.length - 1;
            const formattedTs = formatDate(step.timestamp, locale);

            const srState = isCompleted
              ? c("Completed", "مكتملة")
              : isCurrent
                ? c("Current step", "المرحلة الحالية")
                : isStepStopped
                  ? c("Stopped", "متوقفة")
                  : c("Upcoming", "قادمة");

            return (
              <li
                key={step.key}
                aria-current={isCurrent ? "step" : undefined}
                className={`relative flex md:flex-col items-start md:items-center gap-3.5 md:gap-2.5 md:text-center ${
                  !isLast ? "pb-6 md:pb-0" : ""
                }`}
              >
                {/* Vertical connecting rail (mobile) */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`md:hidden absolute start-[19px] top-10 bottom-0 w-[2px] ${
                      isCompleted && !isStopped
                        ? "bg-neutral-950 dark:bg-white"
                        : "bg-neutral-200 dark:bg-neutral-800"
                    }`}
                  />
                )}

                {/* Node */}
                <div
                  className={`relative shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-all border-2 ${
                    isCompleted
                      ? "bg-neutral-950 border-neutral-950 text-white dark:bg-white dark:border-white dark:text-neutral-950"
                      : isCurrent
                        ? "bg-white dark:bg-neutral-900 border-neutral-950 dark:border-white text-neutral-950 dark:text-white ring-4 ring-neutral-950/10 dark:ring-white/15"
                        : isStepStopped
                          ? "bg-neutral-100 dark:bg-neutral-900 border-dashed border-neutral-300 dark:border-neutral-700 text-neutral-400 dark:text-neutral-600"
                          : "bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-700 text-neutral-400 dark:text-neutral-500"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                  ) : isStepStopped ? (
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    step.icon
                  )}
                </div>

                {/* Label & details */}
                <div className="min-w-0 flex-1 pt-0.5 md:pt-0">
                  <p
                    className={`text-sm font-semibold leading-snug ${
                      isCurrent
                        ? "text-neutral-950 dark:text-white"
                        : isCompleted
                          ? "text-neutral-900 dark:text-neutral-100"
                          : isStepStopped
                            ? "text-neutral-400 dark:text-neutral-600 line-through"
                            : "text-neutral-500 dark:text-neutral-400"
                    }`}
                  >
                    {c(step.labelEn, step.labelAr)}
                    <span className="sr-only"> — {srState}</span>
                  </p>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed">
                    {c(step.descEn, step.descAr)}
                  </p>
                  {formattedTs && !isStepStopped && (
                    <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-1">
                      {formattedTs}
                    </p>
                  )}
                  {isCurrent && (
                    <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                      {c("Current stage", "المرحلة الحالية")}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Active Delivery Agent Card (shown ONLY while OUT_FOR_DELIVERY; hidden after delivery) */}
      {deliveryAgent && !isStopped && normalizedStatus !== "DELIVERED" && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-sm border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/25 text-blue-950 dark:text-blue-100"
        >
          <div className="space-y-0.5 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              {c("Out for delivery", "خارج للتوصيل اليوم")}
            </p>
            <p className="font-semibold">
              {c("Delivery agent:", "مندوب التوصيل:")} {deliveryAgent.name}
            </p>
            <p className="text-xs opacity-90">
              {[
                deliveryAgent.vehicle ? `${c("Vehicle:", "المركبة:")} ${deliveryAgent.vehicle}` : "",
                deliveryAgent.window ? `${c("Window:", "الوقت المتوقع:")} ${deliveryAgent.window}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {deliveryAgent.phone && (
            <a
              href={`tel:${deliveryAgent.phone.replace(/[^\d+]/g, "")}`}
              className="inline-flex items-center justify-center px-3.5 py-2 rounded-sm bg-blue-900 dark:bg-blue-100 text-white dark:text-blue-950 text-xs font-semibold hover:opacity-90 transition-opacity shrink-0"
            >
              {c(`Call ${deliveryAgent.phone}`, `اتصل: ${deliveryAgent.phone}`)}
            </a>
          )}
        </div>
      )}

      {/* Latest Confirmed Update & Courier Tracking Summary */}
      {!compact && (latestUpdate || trackingNumber || estimatedDelivery) && (
        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          {latestUpdate && (
            <div className="rounded-sm bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 p-3 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {c("Latest confirmed update", "آخر تحديث مؤكد")}
              </p>
              <p className="font-medium text-neutral-900 dark:text-white">
                {c(latestUpdate.titleEn, latestUpdate.titleAr)}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {c(latestUpdate.descriptionEn, latestUpdate.descriptionAr)}
              </p>
              {formatDate(latestUpdate.timestamp, locale) && (
                <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  {formatDate(latestUpdate.timestamp, locale)}
                </p>
              )}
            </div>
          )}

          {(trackingNumber || carrier || estimatedDelivery) && (
            <div className="rounded-sm bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {c("Shipping & tracking", "الشحن والتتبع")}
              </p>
              {carrier && (
                <p className="text-xs text-neutral-700 dark:text-neutral-300">
                  <span className="font-medium">{c("Courier:", "شركة الشحن:")}</span> {carrier}
                </p>
              )}
              {trackingNumber && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-semibold text-neutral-950 dark:text-white">
                    {trackingNumber}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyTracking}
                    aria-label={c("Copy tracking number", "نسخ رقم التتبع")}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 dark:focus-visible:ring-white transition-colors"
                  >
                    {copiedTracking ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        <span>{c("Copied", "تم النسخ")}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>{c("Copy", "نسخ")}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
              {estimatedDelivery && !isStopped && normalizedStatus !== "DELIVERED" && (
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {c("Estimated delivery:", "التوصيل المتوقع:")}{" "}
                  {new Date(estimatedDelivery).toLocaleDateString(isAr ? "ar-AE" : "en-GB", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
