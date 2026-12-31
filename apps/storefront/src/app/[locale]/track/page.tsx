"use client";

import React, { useState, useEffect, useCallback, use, useRef } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  StorefrontPolicyConfig,
  computeOrderItemPricing,
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
} from "@muschio/types";
import { muschioApi } from "../../../lib/api";
import { OrderBillingDocuments } from "../../../components/order-billing-documents";
import { OrderReceiptActions } from "../../../components/order-receipt-actions";
import { OrderProgressTracker } from "../../../components/order-progress-tracker";
import { customerCopy } from "../../../lib/customer-copy";
import { useSupportChat } from "../../../context/support-context";
import { PriceDisplay } from "@muschio/ui";
import { Link } from "../../../navigation";
import {
  Search,
  Truck,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  MapPin,
  Calendar,
  MessageSquare,
  AlertCircle,
  HelpCircle,
  Activity,
  RotateCcw,
  X,
  CheckCircle2,
  Mail,
  KeyRound,
} from "lucide-react";

export default function OrderTrackingPage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = use(props.params);

  const {
    locale
  } = params;

  const isAr = locale === "ar";
  const c = useCallback((en: string, ar: string) => customerCopy(en, ar, isAr), [isAr]);
  const { openSupportChat } = useSupportChat();

  const searchParams = useSearchParams();
  const initialRef = searchParams.get("ref") || searchParams.get("order") || "";
  const initialToken =
    searchParams.get("recovery") ||
    searchParams.get("access") ||
    searchParams.get("token") ||
    "";
  const [orderQuery, setOrderQuery] = useState(initialRef);
  const [policy, setPolicy] = useState<StorefrontPolicyConfig | null>(null);
  const [loading, setLoading] = useState(Boolean(initialToken || initialRef));
  const [orderData, setOrderData] = useState<any | null>(null);
  const [searchError, setSearchError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationReason, setVerificationReason] = useState<string | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryOtp, setRecoveryOtp] = useState("");
  const [recoveryStep, setRecoveryStep] = useState<"EMAIL" | "OTP">("EMAIL");
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [recentOrderRef, setRecentOrderRef] = useState<string | null>(null);
  const inFlightLookupRef = useRef<boolean>(false);
  const lookupTokenRef = useRef<string | undefined>(initialToken || undefined);

  useEffect(() => {
    void muschioApi.getPolicies().then((p) => {
      if (p) setPolicy(p);
    });
  }, []);

  // Return request modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState("Pristine Sealed Bottle (Changed Mind)");
  const [returnAction, setReturnAction] = useState<"REFUND" | "STORE_CREDIT" | "REPLACEMENT">("REFUND");
  const [returnNotes, setReturnNotes] = useState("");
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnEvidenceInput, setReturnEvidenceInput] = useState("");
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnSuccessData, setReturnSuccessData] = useState<any | null>(null);
  const [returnError, setReturnError] = useState("");

  // Customer Cancellation State
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelResultMsg, setCancelResultMsg] = useState("");
  const [cancelError, setCancelError] = useState("");

  const handleCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderData?.orderNumber || cancelSubmitting) return;
    setCancelSubmitting(true);
    setCancelError("");
    setCancelResultMsg("");
    try {
      const data = await muschioApi.cancelOrder({
        orderNumber: orderData.orderNumber,
        reason: cancelReason.trim() || "Customer cancellation request",
        token: lookupTokenRef.current,
      });
      const mode = data?.mode;
      const rStatus = (data as any)?.refundStatus;
      setCancelResultMsg(
        mode === "ALREADY_CANCELLED"
          ? c("This order is already cancelled.", "تم إلغاء هذا الطلب بالفعل.")
          : rStatus === "SUCCEEDED"
            ? c(
                "Your order has been cancelled, reserved stock has been released, and your refund has been completed.",
                "تم إلغاء طلبك وتحرير المخزون المحجوز، كما اكتملت عملية استرداد المبلغ.",
              )
            : rStatus === "PENDING" || rStatus === "PENDING_REFUND"
              ? c(
                  "Your order has been cancelled and reserved stock has been released. Your refund is pending and its status will update below.",
                  "تم إلغاء طلبك وتحرير المخزون المحجوز. عملية استرداد المبلغ قيد المعالجة وسيتم تحديث حالتها أدناه.",
                )
              : c(
                  "Your order has been cancelled and reserved stock has been released.",
                  "تم إلغاء طلبك وتحرير المخزون المحجوز.",
                ),
      );
      setShowCancelBox(false);
      setCancelReason("");
      await performLookup(orderData.orderNumber, true);
    } catch (err: any) {
      if (err?.code === "PREPARATION_STARTED" || err?.code === "ALREADY_DISPATCHED") {
        await performLookup(orderData.orderNumber, true);
        setShowCancelBox(false);
      }
      setCancelError(
        err?.code === "PREPARATION_STARTED"
          ? c(
              "Preparation has already started for this order, so online cancellation is no longer available. We refreshed your order status.",
              "بدأ تجهيز هذا الطلب بالفعل، لذلك لم يعد الإلغاء المباشر متاحاً. تم تحديث حالة الطلب.",
            )
          : err?.message || c("Could not cancel order.", "تعذر إلغاء الطلب."),
      );
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleRequestReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderData?.id || returnSubmitting) return;
    setReturnSubmitting(true);
    setReturnError("");

    try {
      const itemsPayload = Object.entries(returnQuantities)
        .filter(([, qty]) => Number(qty) > 0)
        .map(([orderItemId, quantity]) => ({ orderItemId, quantity: Number(quantity) }));

      if (itemsPayload.length === 0) {
        throw new Error(c("Select at least one item and quantity to return.", "اختر منتجاً واحداً على الأقل وكميته للاسترجاع."));
      }

      const evidenceImages = returnEvidenceInput
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));

      const data = await muschioApi.requestOrderReturn({
        orderId: orderData.id,
        orderNumber: orderData.orderNumber,
        token: lookupTokenRef.current,
        reason: returnReason,
        requestedAction: returnAction,
        items: itemsPayload,
        evidenceImages,
        notes: returnNotes.trim() || undefined,
      });

      if (data) {
        setReturnSuccessData(data);
        setReturnQuantities({});
        setReturnEvidenceInput("");
        setReturnNotes("");
        if (orderData?.orderNumber) {
          void performLookup(orderData.orderNumber, true);
        }
      }
    } catch (err: any) {
      setReturnError(
        err?.message ||
          c(
            "Unable to submit return request. Please contact our support team.",
            "تعذر تسجيل طلب الاسترجاع. يرجى التواصل مع خدمة العملاء.",
          ),
      );
    } finally {
      setReturnSubmitting(false);
    }
  };

  // Check localStorage for recent order reference
  useEffect(() => {
    try {
      const stored = localStorage.getItem("muschio_last_order") || localStorage.getItem("muschio_pending_order");
      if (stored) {
        if (stored.startsWith("MSC-") || stored.startsWith("ORD-")) {
          setRecentOrderRef(stored);
        } else {
          const parsed = JSON.parse(stored);
          if (parsed?.orderNumber) {
            setRecentOrderRef(parsed.orderNumber);
          }
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const performLookup = useCallback(
    async (ref: string, isSilent = false) => {
      const cleanRef = ref.trim();
      if (!cleanRef) return;
      if (isSilent && inFlightLookupRef.current) return;
      inFlightLookupRef.current = true;
      if (!isSilent) {
        setLoading(true);
        setSearchError("");
        setVerificationReason(null);
      } else {
        setIsSyncing(true);
      }

      try {
        const result = await muschioApi.fetchOrderStrict(cleanRef, {
          token: lookupTokenRef.current,
        });

        if (result && result.orderNumber) {
          setNeedsVerification(false);
          setOrderData((prev: any) => {
            if (prev) {
              const prevRets = (prev.returnRequests || []).map((r: any) => `${r.returnNumber}:${r.status}`).join(",");
              const nextRets = (result.returnRequests || []).map((r: any) => `${r.returnNumber}:${r.status}`).join(",");
              const prevRefund = Number(prev.refundSummary?.totalRefunded || 0);
              const nextRefund = Number(result.refundSummary?.totalRefunded || 0);
              if (prev.status !== result.status) {
                setStatusToast(
                  c(
                    `Live Update: Order status updated to "${result.status}".`,
                    `تحديث مباشر: تم تحديث حالة الطلب إلى "${result.status}".`,
                  ),
                );
                setTimeout(() => setStatusToast(null), 6000);
              } else if (prevRets !== nextRets || nextRefund !== prevRefund || (result.events?.length || 0) > (prev.events?.length || 0)) {
                setStatusToast(
                  c(
                    "Live Update: New order, return, or refund update recorded.",
                    "تحديث مباشر: تم تسجيل تحديث جديد على الطلب أو الاسترجاع أو الاسترداد.",
                  ),
                );
                setTimeout(() => setStatusToast(null), 6000);
              }
            }
            return result;
          });
          setSecondsAgo(0);
          try {
            localStorage.setItem("muschio_last_order", result.orderNumber);
          } catch {}
        }
      } catch (err: any) {
        if (!isSilent) {
          setOrderData(null);
          if (!err?.code || err.status >= 500) {
            setNeedsVerification(false);
            setSearchError(
              c(
                "We couldn't load your order right now. Please try again.",
                "تعذّر تحميل طلبك الآن. يُرجى المحاولة مرة أخرى.",
              ),
            );
            return;
          }
          const code = err.code;
          setNeedsVerification(true);
          setVerificationReason(code);
          if (code === "ORDER_LINK_EXPIRED" || code === "ORDER_LINK_REVOKED") {
            setSearchError(
              err?.message ||
                c(
                  "This access link has expired or is no longer active. Verify your order number and checkout email below to continue.",
                  "انتهت صلاحية رابط الوصول أو لم يعد نشطاً. تحقق من رقم الطلب والبريد الإلكتروني أدناه للمتابعة.",
                ),
            );
          } else if (code !== "SESSION_REQUIRED" && code !== "ORDER_NOT_FOUND") {
            setSearchError(
              err?.message ||
                c(
                  "Please verify your checkout email below to view this order.",
                  "يرجى التحقق من بريدك الإلكتروني المستخدم في الطلب لعرض التفاصيل.",
                ),
            );
          }
        }
      } finally {
        inFlightLookupRef.current = false;
        if (!isSilent) setLoading(false);
        setIsSyncing(false);
      }
    },
    [c],
  );

  // Initial lookup or secure token exchange on mount
  useEffect(() => {
    if (initialToken) {
      let cancelled = false;
      setLoading(true);
      muschioApi
        .exchangeOrderAccessToken({
          token: initialToken,
          orderNumber: initialRef || undefined,
        })
        .then((res) => {
          if (cancelled) return;
          if (res?.order) {
            setOrderData(res.order);
            setOrderQuery(res.order.orderNumber);
            setNeedsVerification(false);
            setSearchError("");
            lookupTokenRef.current = undefined;
          }
        })
        .catch((err: any) => {
          if (cancelled) return;
          const code = err?.code || "INVALID_ACCESS_LINK";
          setNeedsVerification(true);
          setVerificationReason(code);
          setSearchError(
            err?.message ||
              c(
                "This verification link is expired or already used. Verify with your order number and checkout email below.",
                "انتهت صلاحية هذا الرابط أو تم استخدامه بالفعل. تحقق برقم الطلب والبريد الإلكتروني أدناه.",
              ),
          );
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
            if (typeof window !== "undefined") {
              const clean = new URL(window.location.href);
              clean.searchParams.delete("token");
              clean.searchParams.delete("access");
              clean.searchParams.delete("recovery");
              if (initialRef && !clean.searchParams.get("order") && !clean.searchParams.get("ref")) {
                clean.searchParams.set("order", initialRef);
              }
              window.history.replaceState(null, "", `${clean.pathname}${clean.search}`);
            }
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (initialRef) {
      void performLookup(initialRef);
    }
    return undefined;
  }, [c, initialRef, initialToken, performLookup]);

  const handleRequestRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderQuery.trim() || !recoveryEmail.trim() || recoverySubmitting) return;
    setRecoverySubmitting(true);
    setRecoveryError("");
    setRecoveryNotice("");
    try {
      const res = await muschioApi.requestOrderRecovery({
        orderNumber: orderQuery.trim(),
        email: recoveryEmail.trim(),
        locale,
      });
      setRecoveryStep("OTP");
      setRecoveryNotice(
        c(
          `If an order matches those details, a 6-digit verification code and sign-in link have been sent (valid ${res.expiresInMinutes} min).`,
          `إذا كانت البيانات مطابقة، فقد أرسلنا رمز تحقق من 6 أرقام ورابط دخول إلى بريدك (صالح لمدة ${res.expiresInMinutes} دقيقة).`,
        ),
      );
    } catch (err: any) {
      setRecoveryError(err?.message || c("Unable to send verification code.", "تعذر إرسال رمز التحقق."));
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleVerifyRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderQuery.trim() || !recoveryEmail.trim() || !recoveryOtp.trim() || recoverySubmitting) return;
    setRecoverySubmitting(true);
    setRecoveryError("");
    try {
      const res = await muschioApi.verifyOrderRecovery({
        orderNumber: orderQuery.trim(),
        email: recoveryEmail.trim(),
        otp: recoveryOtp.trim(),
      });
      if (res?.order) {
        setOrderData(res.order);
        setOrderQuery(res.order.orderNumber);
      } else {
        await performLookup(orderQuery.trim(), false);
      }
      setNeedsVerification(false);
      setSearchError("");
      setRecoveryOtp("");
      setRecoveryStep("EMAIL");
      setRecoveryNotice("");
    } catch (err: any) {
      setRecoveryError(err?.message || c("Verification code is invalid or expired.", "رمز التحقق غير صحيح أو منتهي الصلاحية."));
    } finally {
      setRecoverySubmitting(false);
    }
  };

  // Real-Time Visibility-Aware Background Synchronization (<= 4s target + focus/online recovery)
  useEffect(() => {
    if (!orderData?.orderNumber) return;
    const currentRef = orderData.orderNumber;

    const syncTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void performLookup(currentRef, true);
      }
    }, 4000);

    const handleResume = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void performLookup(currentRef, true);
      }
    };

    window.addEventListener("focus", handleResume);
    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    const secondsTimer = setInterval(() => {
      setSecondsAgo((s) => s + 1);
    }, 1000);

    return () => {
      clearInterval(syncTimer);
      clearInterval(secondsTimer);
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [orderData?.orderNumber, performLookup]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderQuery.trim()) return;
    void performLookup(orderQuery);
  };

  const copyText = (text: string, type: "ref" | "tracking") => {
    navigator.clipboard.writeText(text);
    if (type === "ref") {
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } else {
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2000);
    }
  };

  // Timeline Step calculation
  const status = orderData?.status || "PENDING";
  const isClosedOrder = status === "CANCELLED" || status === "REFUNDED";

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-10 font-sans">
      {/* 1. Minimalist Luxury Breadcrumbs (Level Shoes Pattern) */}
      <nav aria-label="Breadcrumb" className="text-xs text-neutral-400 font-sans">
        <ol className="flex items-center gap-2 flex-wrap">
          <li>
            <Link href="/" className="hover:text-neutral-900 dark:hover:text-white transition-colors">
              {c("Home", "الرئيسية")}
            </Link>
          </li>
          <li className="text-neutral-300 dark:text-neutral-700">/</li>
          <li className="text-neutral-900 dark:text-white font-medium">
            {c("Order Tracking", "تتبع الطلب")}
          </li>
          {orderData?.orderNumber && (
            <>
              <li className="text-neutral-300 dark:text-neutral-700">/</li>
              <li className="font-mono text-neutral-500 truncate max-w-[200px]">
                {orderData.orderNumber}
              </li>
            </>
          )}
        </ol>
      </nav>

      {/* 2. Editorial Header */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 pb-6 space-y-2">
        <span className="text-xs uppercase tracking-[0.2em] font-medium text-neutral-400">
          {c("WHITE-GLOVE CONCIERGE TRACKER", "نظام تتبع الشحنات الفاخر")}
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl text-neutral-900 dark:text-white font-normal">
          {c("Track Your Order", "تتبع مسار شحنتك")}
        </h1>
        <p className="text-xs sm:text-sm text-neutral-500 max-w-2xl leading-relaxed">
          {c(
            "Enter your official order reference number to monitor real-time temperature-regulated transit and dispatch updates across the UAE.",
            "أدخل الرقم المرجعي لمتابعة التحديثات المباشرة ومسار التوصيل المبرد لشحنتك داخل الإمارات العربية المتحدة.",
          )}
        </p>
      </div>

      {/* 3. Luxury Order Lookup Search Form */}
      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm shadow-sm space-y-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100 mb-1.5">
                {c("Order Reference Number", "الرقم المرجعي للطلب")} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="e.g. MSC-2026-XXXXX"
                  className="w-full bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 p-3.5 ps-10 text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-900 dark:focus:border-white transition-colors rounded-sm"
                />
                <Search size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              </div>
            </div>

          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
              <HelpCircle size={14} className="text-neutral-500 shrink-0" />
              <span>
                {c(
                  "Found on your digital receipt, SMS, or WhatsApp order confirmation.",
                  "مذكور في رسالة تأكيد الطلب، البريد الإلكتروني أو رسائل واتساب.",
                )}
              </span>
            </div>

            <button
              type="submit"
              disabled={loading || !orderQuery.trim()}
              className="py-3 px-8 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs uppercase tracking-[0.16em] font-medium transition-all flex items-center justify-center gap-2 rounded-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-sm min-w-[170px]"
            >
              {loading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>{c("Searching…", "جاري البحث…")}</span>
                </>
              ) : (
                <>
                  <Search size={14} />
                  <span>{c("Track Order", "تتبع الطلب")}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Quick Recent Order Chip */}
        {recentOrderRef && recentOrderRef !== orderData?.orderNumber && (
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-xs">
            <span className="text-neutral-400">{c("Recent acquisition:", "آخر طلب لك:")}</span>
            <button
              type="button"
              onClick={() => {
                setOrderQuery(recentOrderRef);
                void performLookup(recentOrderRef);
              }}
              className="font-mono text-xs font-medium text-neutral-900 dark:text-white underline underline-offset-4 hover:opacity-80"
            >
              {recentOrderRef}
            </button>
          </div>
        )}

        {searchError && (
          <div className="p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs rounded-sm flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0" />
            <span>{searchError}</span>
          </div>
        )}

        {/* Independent Guest Email Verification Recovery Box */}
        {(needsVerification || (!orderData && !loading && !searchError)) && (
          <div
            data-testid="guest-recovery-panel"
            className="p-5 bg-[#FAFAFA] dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-sm space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                <KeyRound size={15} />
              </div>
              <div className="space-y-1">
                <h2 className="font-serif text-lg text-neutral-900 dark:text-white font-normal">
                  {verificationReason === "ORDER_LINK_EXPIRED" || verificationReason === "ORDER_LINK_REVOKED"
                    ? c("Verify Email to Renew Access", "تحقق من بريدك لتجديد الوصول")
                    : c("Verify With Your Checkout Email", "تحقق ببريدك الإلكتروني للوصول إلى الطلب")}
                </h2>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  {c(
                    "Accessing an order from a new device or without your checkout session? Enter your order number and checkout email to receive a 6-digit verification code and sign-in link.",
                    "هل تفتح الطلب من جهاز آخر؟ أدخل رقم الطلب والبريد الإلكتروني المستخدم عند الشراء لاستلام رمز تحقق من 6 أرقام ورابط دخول آمن.",
                  )}
                </p>
              </div>
            </div>

            {recoveryStep === "EMAIL" ? (
              <form onSubmit={handleRequestRecoveryCode} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                    {c("Order Number", "رقم الطلب")}
                  </label>
                  <input
                    type="text"
                    required
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    placeholder="MSC-2026-..."
                    data-testid="recovery-order-input"
                    className="w-full p-2.5 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-xs font-mono uppercase rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                    {c("Checkout Email", "البريد الإلكتروني للطلب")}
                  </label>
                  <input
                    type="email"
                    required
                    value={recoveryEmail}
                    onChange={(e) => setRecoveryEmail(e.target.value)}
                    placeholder="name@example.com"
                    data-testid="recovery-email-input"
                    className="w-full p-2.5 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-xs rounded-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={recoverySubmitting || !orderQuery.trim() || !recoveryEmail.trim()}
                  data-testid="recovery-send-otp-btn"
                  className="py-2.5 px-4 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-wider font-medium rounded-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail size={13} />
                  <span>
                    {recoverySubmitting
                      ? c("Sending…", "جاري الإرسال…")
                      : c("Send Verification Code", "إرسال رمز التحقق")}
                  </span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyRecoveryCode} className="space-y-3">
                {recoveryNotice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 rounded-sm">
                    {recoveryNotice}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-1">
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                      {c("6-Digit Verification Code", "رمز التحقق المكون من 6 أرقام")}
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={8}
                      value={recoveryOtp}
                      onChange={(e) => setRecoveryOtp(e.target.value)}
                      placeholder="123456"
                      data-testid="recovery-otp-input"
                      className="w-full p-2.5 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-sm font-mono tracking-widest rounded-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={recoverySubmitting || !recoveryOtp.trim()}
                    data-testid="recovery-verify-otp-btn"
                    className="py-2.5 px-5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-wider font-medium rounded-sm disabled:opacity-50"
                  >
                    {recoverySubmitting ? c("Verifying…", "جاري التحقق…") : c("Verify & View Order", "تأكيد وعرض الطلب")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryStep("EMAIL");
                      setRecoveryError("");
                    }}
                    className="py-2.5 px-3 border border-neutral-300 dark:border-neutral-700 text-xs rounded-sm"
                  >
                    {c("Change Email / Resend", "تغيير البريد / إعادة إرسال")}
                  </button>
                </div>
              </form>
            )}

            {recoveryError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{recoveryError}</p>
            )}
          </div>
        )}
      </div>

      {/* 4. Live Tracking Results View */}
      {orderData && (
        <div className="space-y-8 animate-fadeIn">
          {/* Status Change Toast */}
          {statusToast && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs rounded-sm flex items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
                <span className="font-medium">{statusToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusToast(null)}
                className="text-xs opacity-70 hover:opacity-100 p-1"
              >
                ✕
              </button>
            </div>
          )}

          {/* Active Returns & Reverse Logistics Cards */}
          {Array.isArray(orderData.returnRequests) && orderData.returnRequests.length > 0 && (
            <div id="returns" className="space-y-4">
              {orderData.returnRequests.map((ret: any) => {
                const retStatus = ret.status;
                const pickup = ret.pickup || {};
                const retStep =
                  retStatus === "COMPLETED"
                    ? 4
                    : retStatus === "RECEIVED_AT_WAREHOUSE" || retStatus === "INSPECTING"
                    ? 3
                    : retStatus === "IN_TRANSIT" || retStatus === "AUTHORIZED"
                    ? 2
                    : 1;

                const retSteps = [
                  { num: 1, titleEn: "RMA Initiated", titleAr: "تسجيل الطلب", descEn: "Return request logged", descAr: "تم تسجيل الطلب في النظام" },
                  { num: 2, titleEn: "Return Collection", titleAr: "استلام المرتجع", descEn: pickup.status === "FAILED_PICKUP" ? "Pickup attempt failed · reschedule" : pickup.status === "COLLECTED" ? "Parcel collected by courier" : "Pickup arrangement", descAr: pickup.status === "FAILED_PICKUP" ? "تعذر الاستلام · جاري إعادة الجدولة" : "تنسيق استلام الطرد" },
                  { num: 3, titleEn: "Warehouse Inspection", titleAr: "فحص المستودع", descEn: "Physical check & disposition", descAr: "فحص سلامة العبوة" },
                  { num: 4, titleEn: ret.requestedAction === "STORE_CREDIT" ? "Credit Issued" : "Refund Status", titleAr: ret.requestedAction === "STORE_CREDIT" ? "رصيد المتجر" : "حالة الاسترداد", descEn: ret.refundStatus || "Resolution finalized", descAr: "حالة التسوية المالية" },
                ];

                return (
                  <div key={ret.id} className="bg-gradient-to-br from-neutral-900 to-neutral-950 text-white border border-neutral-800 p-6 sm:p-8 rounded-sm space-y-5 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-amber-400 font-mono">
                          <RotateCcw size={14} />
                          <span className="uppercase tracking-widest font-semibold text-[10px]">
                            {c("RETURN & COLLECTION TRACKING", "تتبع الاسترجاع واستلام الطرد")}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-base sm:text-lg font-bold text-white">
                            {ret.returnNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(ret.returnNumber, "ref")}
                            className="p-1 rounded text-neutral-400 hover:text-white transition-colors"
                            title={c("Copy RMA reference", "نسخ رقم الاسترجاع")}
                          >
                            {copiedRef ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider font-semibold rounded-none border ${
                            retStatus === "COMPLETED"
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40"
                              : retStatus === "REJECTED"
                              ? "bg-rose-500/20 text-rose-400 border-rose-500/40"
                              : retStatus === "INSPECTING" || retStatus === "RECEIVED_AT_WAREHOUSE"
                              ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
                              : "bg-amber-500/20 text-amber-400 border-amber-500/40"
                          }`}
                        >
                          {retStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openSupportChat({
                              orderNumber: orderData.orderNumber,
                              returnRequestId: ret.id,
                              subject: `Return ${ret.returnNumber} Support`,
                            })
                          }
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 border border-white/15"
                        >
                          <MessageSquare size={12} />
                          <span>{c("Ask Support", "تواصل مع الدعم")}</span>
                        </button>
                      </div>
                    </div>

                    {retStatus !== "REJECTED" && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {retSteps.map((st) => {
                          const isDone = retStep >= st.num;
                          const isCurr = retStep === st.num;
                          return (
                            <div
                              key={st.num}
                              className={`p-3 border rounded-none text-start space-y-1 ${
                                isCurr
                                  ? "border-amber-400 bg-amber-400/10"
                                  : isDone
                                  ? "border-emerald-500/40 bg-emerald-500/10"
                                  : "border-neutral-800 bg-neutral-900/40 opacity-50"
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-mono font-bold">
                                <span>0{st.num}. {c(st.titleEn, st.titleAr)}</span>
                                {isDone && <Check size={13} className="text-emerald-400" />}
                              </div>
                              <p className="text-[11px] text-neutral-400 leading-snug">{c(st.descEn, st.descAr)}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Returned Items */}
                    {Array.isArray(ret.items) && ret.items.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {ret.items.map((rit: any) => (
                          <span key={rit.id} className="px-2.5 py-1 bg-neutral-900 border border-neutral-800 text-neutral-200 font-mono">
                            {c(rit.productNameEn || "Item", rit.productNameAr || rit.productNameEn || "منتج")} × {rit.quantity}
                            {rit.condition ? ` (${rit.condition})` : ""}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Customer-Visible Decision & Failed Pickup Note */}
                    {ret.customerDecisionNote && (
                      <div className="p-3 bg-neutral-900 border border-neutral-700 text-xs text-neutral-200">
                        {ret.customerDecisionNote}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-neutral-800 text-xs font-sans">
                      <div className="p-3 bg-neutral-900/80 border border-neutral-800 space-y-1">
                        <span className="text-[10px] uppercase font-mono text-neutral-400 block">
                          {c("RETURN PICKUP", "استلام المرتجع")}
                        </span>
                        <div className="font-semibold text-white">
                          {pickup.status || "NOT_SCHEDULED"}
                          {pickup.carrier ? ` · ${pickup.carrier}` : ""}
                        </div>
                        {pickup.scheduledWindow && (
                          <div className="text-[11px] text-neutral-300">
                            {c("Window:", "الموعد:")} {pickup.scheduledWindow}
                          </div>
                        )}
                        {pickup.address && (
                          <div className="text-[11px] text-neutral-400">{pickup.address}</div>
                        )}
                        {pickup.pickupReference && (
                          <div className="font-mono text-[11px] text-amber-400">Ref: {pickup.pickupReference}</div>
                        )}
                        {pickup.failedReason && (
                          <div className="text-[11px] text-rose-400">
                            {c("Failed pickup:", "تعذر الاستلام:")} {pickup.failedReason}
                            {pickup.rescheduledWindow ? ` → ${pickup.rescheduledWindow}` : ""}
                          </div>
                        )}
                      </div>

                      <div className="p-3 bg-neutral-900/80 border border-neutral-800 space-y-1">
                        <span className="text-[10px] uppercase font-mono text-neutral-400 block">
                          {c("REQUESTED RESOLUTION", "الإجراء المطلوب")}
                        </span>
                        <div className="font-semibold text-white">
                          {ret.requestedAction === "STORE_CREDIT"
                            ? c("Store Credit Voucher", "رصيد متجر")
                            : ret.requestedAction === "REPLACEMENT"
                            ? c("Replacement", "استبدال")
                            : c("Refund to Original Payment", "استرداد للبطاقة الأصلية")}
                        </div>
                        <div className="text-[11px] text-neutral-400">{ret.reason}</div>
                      </div>

                      <div className="p-3 bg-neutral-900/80 border border-neutral-800 space-y-1">
                        <span className="text-[10px] uppercase font-mono text-neutral-400 block">
                          {c("REFUND & VOUCHER STATUS", "حالة الاسترداد")}
                        </span>
                        <div className="font-semibold text-white">
                          {ret.refundStatus === "STORE_CREDIT_ISSUED" && ret.voucherCode ? (
                            <span className="text-emerald-400 font-mono">
                              {c("Voucher:", "القسيمة:")} {ret.voucherCode}
                            </span>
                          ) : ret.refundStatus === "SUCCEEDED" || ret.refundStatus === "MANUAL_CONFIRMED" ? (
                            <span className="text-emerald-400">
                              {c("Completed", "مكتمل")} ({Number(ret.refundAmount || 0).toFixed(2)} {orderData.currency || "AED"})
                            </span>
                          ) : ret.refundStatus === "PENDING" ? (
                            <span className="text-amber-400">{c("Refund Pending", "الاسترداد قيد المعالجة")}</span>
                          ) : ret.refundStatus === "FAILED" ? (
                            <span className="text-rose-400">{c("Refund Failed — Support Required", "فشل الاسترداد — تواصل مع الدعم")}</span>
                          ) : (
                            <span className="text-neutral-300">
                              {c("Awaiting Warehouse Inspection", "بانتظار الاستلام والفحص")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Order Header Summary Banner */}
          <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-5">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono tracking-widest text-neutral-400 block">
                  {c("ORDER REFERENCE", "الرقم المرجعي")}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-base sm:text-lg font-semibold text-neutral-900 dark:text-white">
                    {orderData.orderNumber}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400 hidden sm:inline">
                  {c(`Updated ${secondsAgo}s ago`, `تم التحديث منذ ${secondsAgo} ثانية`)}
                </span>
                <button
                    type="button"
                    onClick={() => copyText(orderData.orderNumber, "ref")}
                    className="p-1 rounded text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                    title={c("Copy reference", "نسخ الرقم المرجعي")}
                  >
                    {copiedRef ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Status Badge */}
                <span
                  className={`px-3 py-1.5 text-xs font-sans uppercase tracking-[0.12em] font-semibold rounded-none border ${
                    status === "DELIVERED"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                      : status === "SHIPPED"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800"
                        : ["FULFILLING", "PAID"].includes(status)
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                          : "bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700"
                  }`}
                >
                  {status === "REFUNDED"
                    ? c("REFUNDED", "تم رد المبلغ")
                    : status === "CANCELLED"
                      ? c("CANCELLED", "تم إلغاء الطلب")
                      : status === "DELIVERED"
                    ? c("DELIVERED", "تم التوصيل بنجاح")
                    : status === "SHIPPED"
                      ? c("DISPATCHED · IN TRANSIT", "تم الشحن · في الطريق إليك")
                      : status === "FULFILLING"
                        ? c("PREPARING ORDER", "جاري تجهيز وتغليف الطلب")
                        : status === "PAID"
                          ? c("ORDER CONFIRMED", "تم تأكيد الطلب بنجاح")
                          : c("ORDER PLACED", "تم استلام الطلب")}
                </span>

                <button
                  type="button"
                  onClick={() => void performLookup(orderData.orderNumber, false)}
                  disabled={isSyncing || loading}
                  className="p-2 text-neutral-400 hover:text-neutral-900 dark:hover:text-white border border-neutral-200 dark:border-neutral-800 rounded-sm transition-colors"
                  title={c("Refresh live status", "تحديث مباشر")}
                >
                  <RefreshCw size={14} className={isSyncing ? "animate-spin text-neutral-900 dark:text-white" : ""} />
                </button>
              </div>
            </div>

            {/* Unified Accessible Progress Tracker */}
            <OrderProgressTracker
              status={status}
              currentStage={orderData.currentStage}
              stepStates={orderData.stepStates}
              events={orderData.events || []}
              carrier={orderData.carrier}
              trackingNumber={orderData.trackingNumber}
              estimatedDelivery={orderData.estimatedDelivery}
              deliveryAgent={orderData.deliveryAgent || null}
              paymentStatus={orderData.paymentStatus}
              refundTotal={orderData.refundSummary?.totalRefunded || 0}
              refundPending={orderData.refundSummary?.pendingRefundAmount || 0}
              currency={orderData.currency || "AED"}
              locale={locale}
            />

            {/* Courier Dispatch, Schedule & Address (3 Cards) */}
            {!isClosedOrder && <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              {/* Carrier */}
              <div className="p-4 bg-[#FAFAFA] dark:bg-neutral-900/60 border border-neutral-100 dark:border-neutral-800 space-y-1 rounded-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Truck size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Climate Courier", "شركة الشحن المعتمدة")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1">
                  {orderData.carrier || "Muschio UAE Climate Courier"}
                </div>
                {orderData.trackingNumber && (
                  <div className="flex items-center gap-2 pt-1 font-mono text-xs text-neutral-900 dark:text-white">
                    <span>{orderData.trackingNumber}</span>
                    <span className="text-[10px] font-mono text-neutral-400 hidden sm:inline">
                  {c(`Updated ${secondsAgo}s ago`, `تم التحديث منذ ${secondsAgo} ثانية`)}
                </span>
                <button
                      type="button"
                      onClick={() => copyText(orderData.trackingNumber, "tracking")}
                      className="text-neutral-400 hover:text-neutral-900 dark:hover:text-white p-0.5"
                      title={c("Copy tracking code", "نسخ رقم الشحنة")}
                    >
                      {copiedTracking ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    </button>
                  </div>
                )}
                <div className="text-[10px] text-neutral-400 pt-0.5">
                  {c("Temperature-monitored sealed transit", "مسار مبرد ومحمي بختم المصنع")}
                </div>
              </div>

              {/* Handover Window */}
              <div className="p-4 bg-[#FAFAFA] dark:bg-neutral-900/60 border border-neutral-100 dark:border-neutral-800 space-y-1 rounded-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Calendar size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Estimated Handover", "الموعد المتوقع للتسليم")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1">
                  {orderData.estimatedDelivery
                    ? new Date(orderData.estimatedDelivery).toLocaleDateString(isAr ? "ar-AE" : "en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : c("Confirmed at dispatch", "يؤكد عند الشحن")}
                </div>
                <div className="text-[10px] text-neutral-400 pt-0.5">
                  {c("Express UAE dispatch", "شحن سريع داخل الإمارات")}
                </div>
              </div>

              {/* Destination */}
              <div className="p-4 bg-[#FAFAFA] dark:bg-neutral-900/60 border border-neutral-100 dark:border-neutral-800 space-y-1 rounded-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <MapPin size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Delivery Address", "عنوان وجهة التسليم")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1 truncate">
                  {orderData.shippingAddress
                    ? `${orderData.shippingAddress.city || "Dubai"}, ${orderData.shippingAddress.country || "United Arab Emirates"}`
                    : c("United Arab Emirates", "الإمارات العربية المتحدة")}
                </div>
                <div className="text-[10px] text-neutral-400 truncate pt-0.5">
                  {orderData.customerName || "Muschio Client"}
                </div>
              </div>
            </div>}
          </div>

          {/* 5. Acquired Creations Breakdown (Level Shoes Style Flacon Cards with Real Images) */}
          {Array.isArray(orderData.items) && orderData.items.length > 0 && (
            <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm space-y-5">
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-4">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 font-sans">
                  {c("ORDERED ITEMS", "القطع المطلوبة في هذا الطلب")}
                </span>
                <span className="text-xs text-neutral-400 font-mono">
                  {orderData.items.length}{" "}
                  {c(
                    orderData.items.length === 1 ? "Bottle" : "Bottles",
                    orderData.items.length === 1 ? "عطر" : "عطور",
                  )}
                </span>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {orderData.items.map((item: any) => {
                  const itemImage = item.image || "/product-placeholder.svg";
                  const itemSlug = item.slug;
                  const itemPricing = computeOrderItemPricing(item);
                  const itemCurrency = String(orderData.currency || "AED").toUpperCase();

                  return (
                    <div key={item.id} className="py-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        {/* 4:5 Flacon Image Canvas */}
                        <div className="relative w-16 h-20 bg-[#F8F8F8] dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shrink-0 overflow-hidden rounded-sm flex items-center justify-center">
                          <Image
                            src={itemImage}
                            alt={item.productNameEn || "Fragrance"}
                            fill
                            sizes="80px"
                            className="object-cover object-center"
                          />
                        </div>

                        <div className="min-w-0">
                          {item.brandName && (
                            <span className="text-[10px] uppercase font-sans tracking-widest text-neutral-400 block truncate">
                              {item.brandName}
                            </span>
                          )}
                          <h3 className="font-serif text-base text-neutral-900 dark:text-white truncate">
                            {itemSlug ? (
                              <Link
                                href={`/product/${itemSlug}`}
                                className="hover:underline underline-offset-4"
                              >
                                {c(item.productNameEn, item.productNameAr)}
                              </Link>
                            ) : (
                              c(item.productNameEn, item.productNameAr)
                            )}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-400 mt-1">
                            <span>{item.sizeLabel || "Standard Flacon"}</span>
                            <span>•</span>
                            <span className="font-mono text-neutral-600 dark:text-neutral-300">
                              Qty: {itemPricing.quantity}
                            </span>
                            {itemPricing.unitPriceNumber > 0 && (
                              <>
                                <span>•</span>
                                <span className="font-mono inline-flex items-center gap-1.5 flex-wrap text-neutral-500">
                                  {itemPricing.isDiscounted && itemPricing.originalUnitPrice && (
                                    <span className="line-through text-neutral-400">
                                      {formatOrderMoney(itemPricing.originalUnitPrice, itemCurrency)}
                                    </span>
                                  )}
                                  <span>
                                    {formatOrderMoney(itemPricing.unitPrice, itemCurrency)} {c("each", "للقطعة")}
                                  </span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-end font-mono text-xs sm:text-sm font-semibold text-neutral-900 dark:text-white shrink-0 flex flex-col items-end gap-0.5">
                        {itemPricing.isDiscounted && itemPricing.originalTotalPrice && (
                          <span className="text-xs font-normal line-through text-neutral-400">
                            {formatOrderMoney(itemPricing.originalTotalPrice, itemCurrency)}
                          </span>
                        )}
                        <PriceDisplay price={itemPricing.totalPriceNumber} locale={locale} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Receipt Summary Breakdown */}
              {(() => {
                const trackPricing = computeOrderPricingSummary(orderData);
                return (
                  <div
                    data-testid="track-receipt-summary"
                    className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5 text-xs text-neutral-500"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 block pb-1">
                      {c("RECEIPT SUMMARY", "ملخص الإيصال")}
                    </span>
                    <div className="flex items-start justify-between gap-3">
                      <span>{c("Subtotal", "المجموع الفرعي")}</span>
                      <PriceDisplay price={trackPricing.subtotalNumber} locale={locale} size="sm" />
                    </div>
                    {trackPricing.hasDiscount && (
                      <div
                        data-testid="track-discount-row"
                        className="flex items-start justify-between gap-3 text-emerald-700 dark:text-emerald-400"
                      >
                        <span>{formatOrderDiscountLabel(trackPricing, locale)}</span>
                        <span className="font-mono font-medium shrink-0">
                          {formatOrderMoney(trackPricing.discount, trackPricing.currency, { negative: true })}
                        </span>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-3">
                      <span>{c("Shipping", "الشحن")}</span>
                      {trackPricing.isFreeShipping ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {c("Free", "مجاني")}
                        </span>
                      ) : (
                        <PriceDisplay price={trackPricing.shippingNumber} locale={locale} size="sm" />
                      )}
                    </div>
                    {trackPricing.hasCodFee && (
                      <div className="flex items-start justify-between gap-3">
                        <span>{c("Cash on Delivery Fee", "رسوم الدفع عند الاستلام")}</span>
                        <PriceDisplay price={trackPricing.codFeeNumber} locale={locale} size="sm" />
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-3 text-[11px] text-neutral-400">
                      <span>{formatOrderVatLabel(trackPricing, locale)}</span>
                      <span className="font-mono shrink-0">
                        {formatOrderMoney(trackPricing.tax, trackPricing.currency)}
                      </span>
                    </div>
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-2 text-neutral-500">
                        <ShieldCheck size={16} className="text-neutral-900 dark:text-white shrink-0" />
                        <span>
                          {c(
                            "Order support and return requests are reviewed by our team",
                            "تتم مراجعة دعم الطلبات وطلبات الإرجاع من قبل فريقنا",
                          )}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-2 font-sans">
                        <span className="text-xs uppercase text-neutral-400 tracking-wider">
                          {trackPricing.isPaid
                            ? c("Total Paid:", "المجموع المدفوع:")
                            : c("Order Total:", "إجمالي الطلب:")}
                        </span>
                        <PriceDisplay price={trackPricing.totalNumber} locale={locale} size="lg" />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 6. Chronological Order Updates Feed */}
          {Array.isArray(orderData.events) && orderData.events.length > 0 && (
            <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm space-y-5">
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-4">
                <div className="flex items-center gap-2">
                  <Activity size={16} className="text-neutral-900 dark:text-white" />
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-900 dark:text-white">
                    {c("DISPATCH LOG & TIMELINE", "سجل التحديثات المباشرة")}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-neutral-400">
                  {orderData.events.length} {c("Milestones", "تحديثات")}
                </span>
              </div>

              <div className="space-y-3 pt-1">
                {orderData.events.map((evt: any, idx: number) => {
                  const isLatest = idx === 0;
                  const dateObj = new Date(evt.timestamp);
                  const formattedTime = dateObj.toLocaleTimeString(
                    locale === "ar" ? "ar-AE" : "en-AE",
                    { hour: "2-digit", minute: "2-digit" },
                  );
                  const formattedDate = dateObj.toLocaleDateString(
                    locale === "ar" ? "ar-AE" : "en-AE",
                    { month: "short", day: "numeric", year: "numeric" },
                  );

                  return (
                    <div
                      key={evt.id || idx}
                      className={`flex items-start gap-3.5 p-3.5 border transition-all rounded-sm ${
                        isLatest
                          ? "border-neutral-900 dark:border-white bg-[#FAFAFA] dark:bg-neutral-900/60"
                          : "border-neutral-100 dark:border-neutral-800/80 bg-transparent opacity-75"
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            isLatest
                              ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                              : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                          }`}
                        >
                          ✓
                        </div>
                      </div>

                      <div className="flex-1 space-y-0.5 text-start min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-neutral-900 dark:text-white">
                            {c(evt.titleEn, evt.titleAr)}
                          </h4>
                          <span className="text-[10px] font-mono text-neutral-400">
                            {formattedTime} · {formattedDate}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500 leading-relaxed">
                          {c(evt.descriptionEn, evt.descriptionAr)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Refund Summary Card */}
          {Array.isArray(orderData.refundSummary?.refunds) && orderData.refundSummary.refunds.length > 0 && (
            <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-900 dark:text-white block">
                    {c("REFUND SUMMARY", "ملخص المبالغ المستردة")}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {c("Total Refunded:", "إجمالي المسترد:")} {Number(orderData.refundSummary.totalRefunded || 0).toFixed(2)} {orderData.currency}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openSupportChat({ orderNumber: orderData.orderNumber, subject: `Refund Inquiry #${orderData.orderNumber}` })}
                  className="py-1.5 px-3 border border-neutral-300 dark:border-neutral-700 text-xs font-medium flex items-center gap-1.5 hover:border-neutral-900 dark:hover:border-white"
                >
                  <MessageSquare size={12} />
                  <span>{c("Ask Human Support", "استفسار من الدعم")}</span>
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {orderData.refundSummary.refunds.map((rf: any, idx: number) => (
                  <div key={idx} className="p-3 border border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                        {Number(rf.amount).toFixed(2)} {rf.currency}
                      </span>
                      <span className="mx-2 text-neutral-400">·</span>
                      <span className="font-mono text-neutral-600 dark:text-neutral-300">
                        {rf.status === "MANUAL_CONFIRMED"
                          ? c("Manual Refund Confirmed", "تم تأكيد الاسترداد يدوياً")
                          : rf.status}
                      </span>
                      {rf.reference && <span className="ms-2 font-mono text-[11px] text-neutral-400">({rf.reference})</span>}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {rf.createdAt ? new Date(rf.createdAt).toLocaleString(isAr ? "ar-AE" : "en-AE") : ""}
                      {rf.status === "FAILED" && (
                        <span className="block text-rose-600">{c("Refund did not settle. Contact support to retry.", "تعذر إتمام الاسترداد، يرجى التواصل مع الدعم.")}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. Action Footer, Cancellation & Human Support */}
          <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm space-y-4">
            {cancelResultMsg && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs">
                {cancelResultMsg}
              </div>
            )}
            {cancelError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                {cancelError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-start">
                <span className="text-[11px] uppercase font-semibold tracking-wider text-neutral-900 dark:text-white block">
                  {c("ORDER ACTIONS & HUMAN SUPPORT", "إدارة الطلب والدعم البشري")}
                </span>
                <p className="text-xs text-neutral-500">
                  {c(
                    "Manage cancellation before dispatch, request a return after delivery, or chat directly with our support team.",
                    "يمكنك طلب الإلغاء قبل الشحن أو تقديم طلب استرجاع بعد التوصيل أو التحدث مع فريق الدعم البشري.",
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {(orderData.cancellationEligibility
                  ? orderData.cancellationEligibility.canCancel
                  : (policy?.allowGuestCancellationBeforeDispatch !== false) &&
                    ["PENDING", "PAYMENT_PENDING", "PAYMENT_FAILED", "PAID", "AUTHORIZED"].includes(status)) && (
                  <button
                    type="button"
                    data-testid="track-cancel-toggle-btn"
                    onClick={() => setShowCancelBox((v) => !v)}
                    className="py-2.5 px-4 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium rounded-sm flex items-center gap-2 transition-colors"
                  >
                    <X size={13} />
                    <span>{c("Cancel Order", "إلغاء الطلب")}</span>
                  </button>
                )}

                {(policy?.allowGuestReturnsAfterDelivery !== false) && status === "DELIVERED" && (
                  <button
                    type="button"
                    data-testid="track-request-return-btn"
                    onClick={() => {
                      const defaults: Record<string, number> = {};
                      for (const it of orderData.items || []) {
                        defaults[it.id] = 1;
                      }
                      setReturnQuantities(defaults);
                      setShowReturnModal(true);
                      setReturnSuccessData(null);
                      setReturnError("");
                    }}
                    className="py-2.5 px-4 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white text-neutral-800 dark:text-neutral-200 text-xs font-medium rounded-sm flex items-center gap-2 transition-colors"
                  >
                    <RotateCcw size={13} />
                    <span>
                      {c(
                        `Request Return (${policy?.returnWindowDays ?? 14}-Day Window)`,
                        `طلب استرجاع (${policy?.returnWindowDays ?? 14} يوماً)`,
                      )}
                    </span>
                  </button>
                )}

                <div className="w-full space-y-2.5">
                  <OrderBillingDocuments
                    orderNumber={orderData.orderNumber}
                    paymentStatus={orderData.paymentStatus}
                    orderStatus={orderData.status}
                    locale={locale}
                    accessToken={searchParams.get("access") || searchParams.get("token")}
                  />
                  <OrderReceiptActions
                    orderNumber={orderData.orderNumber}
                    paymentStatus={orderData.paymentStatus}
                    orderStatus={orderData.status}
                    paymentMethod={orderData.paymentMethod || (orderData.payments?.[0]?.provider ?? null)}
                    locale={locale}
                    accessToken={searchParams.get("access") || searchParams.get("token")}
                    layout="inline"
                  />
                </div>

                <button
                  type="button"
                  data-testid="track-ask-support-btn"
                  onClick={() =>
                    openSupportChat({
                      orderNumber: orderData.orderNumber,
                      guestEmail: orderData.customerEmail || undefined,
                    })
                  }
                  className="py-2.5 px-4 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs font-medium rounded-sm flex items-center gap-2 transition-colors shadow-sm"
                >
                  <MessageSquare size={13} />
                  <span>{c("Ask Human Support", "محادثة الدعم البشري")}</span>
                </button>
              </div>
            </div>

            {showCancelBox && (
              <form onSubmit={handleCancelOrder} className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                <div className="p-3 rounded-sm bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                  {orderData.paymentStatus === "CAPTURED"
                    ? c(
                        `Please confirm cancellation of order ${orderData.orderNumber}. Because payment of ${Number(orderData.totalAmount || 0).toFixed(2)} ${orderData.currency || "AED"} has been confirmed, a refund will be initiated or queued and reserved items will be released.`,
                        `يرجى تأكيد إلغاء الطلب ${orderData.orderNumber}. نظراً لتأكيد دفع مبلغ ${Number(orderData.totalAmount || 0).toFixed(2)} ${orderData.currency || "AED"}، سيتم بدء أو جدولة عملية الاسترداد وتحرير المخزون المحجوز.`,
                      )
                    : c(
                        `Please confirm cancellation of order ${orderData.orderNumber}. No payment has been captured, and reserved items will be released immediately.`,
                        `يرجى تأكيد إلغاء الطلب ${orderData.orderNumber}. لم يتم تحصيل أي مبلغ وسيتم تحرير المخزون المحجوز فوراً.`,
                      )}
                </div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                  {c("Reason for Cancellation", "سبب إلغاء الطلب")}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder={c("Optional reason...", "السبب (اختياري)...")}
                    className="flex-1 p-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={cancelSubmitting}
                    data-testid="track-confirm-cancel-btn"
                    className="py-2.5 px-5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium uppercase tracking-wider disabled:opacity-50"
                  >
                    {cancelSubmitting ? c("Cancelling...", "جاري الإلغاء...") : c("Confirm Cancel Order", "تأكيد إلغاء الطلب")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 8. Return Request Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-2xl p-4 sm:p-7 space-y-5 text-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-neutral-100 dark:border-neutral-800 pb-4">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono tracking-widest text-neutral-400">
                  {c("RETURN REQUEST REVIEW", "مراجعة طلب الإرجاع")}
                </span>
                <h3 className="font-serif text-xl text-neutral-900 dark:text-white">
                  {c("Request Order Return (RMA)", "طلب استرجاع عطر")}
                </h3>
                <p className="text-xs text-neutral-500 font-mono">
                  {c("Order:", "رقم الطلب:")} {orderData?.orderNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded-md"
              >
                <X size={18} />
              </button>
            </div>

            {returnSuccessData ? (
              <div className="py-6 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                  <CheckCircle2 size={24} />
                </div>
                <div className="space-y-1">
                  <h4 className="font-serif text-lg text-neutral-900 dark:text-white">
                    {c("Return Request Registered", "تم تسجيل طلب الاسترجاع بنجاح")}
                  </h4>
                  <p className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                    {c("RMA Tracking:", "رمز المتابعة:")} {returnSuccessData.returnNumber || "RET-PENDING"}
                  </p>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
                  {c(
                    "Our Dubai Atelier team has received your request. A temperature-regulated courier will contact you within 24 hours to schedule the collection of your sealed creation.",
                    "تلقى فريقنا الفني طلبك بنجاح. سيقوم مندوب التوصيل المعتمد بالتواصل معكم خلال 24 ساعة لتنسيق استلام العطر في عبوته الأصلية المختومة.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setShowReturnModal(false)}
                  className="py-2 px-6 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-wider font-medium rounded-sm"
                >
                  {c("Close Window", "إغلاق")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleRequestReturn} className="space-y-4">
                {returnError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded">
                    {returnError}
                  </div>
                )}

                {/* Per-item and quantity selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                    {c("Select Items & Quantities", "اختر المنتجات والكمية")}
                  </label>
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {(orderData?.items || []).map((item: any) => {
                      const priorQty = (orderData.returnRequests || [])
                        .filter((r: any) => r.status !== "REJECTED")
                        .flatMap((r: any) => r.items || [])
                        .filter((ri: any) => ri.orderItemId === item.id)
                        .reduce((s: number, ri: any) => s + Number(ri.quantity || 0), 0);
                      const maxReturnable = Math.max(0, Number(item.quantity || 1) - priorQty);
                      const selectedQty = returnQuantities[item.id] ?? 0;

                      return (
                        <div key={item.id} className="p-2.5 border border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-neutral-900 flex items-center justify-between gap-3 text-xs">
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={maxReturnable <= 0}
                              checked={selectedQty > 0}
                              onChange={(e) =>
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.checked ? Math.min(1, maxReturnable) : 0,
                                }))
                              }
                            />
                            <span className="truncate font-medium text-neutral-900 dark:text-white">
                              {c(item.productNameEn, item.productNameAr)}
                            </span>
                            <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                              ({maxReturnable}/{item.quantity} {c("avail", "متاح")})
                            </span>
                          </label>
                          {maxReturnable > 0 && (
                            <input
                              type="number"
                              min={0}
                              max={maxReturnable}
                              value={selectedQty}
                              onChange={(e) =>
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, Math.min(maxReturnable, Number(e.target.value) || 0)),
                                }))
                              }
                              className="w-16 p-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-center font-mono text-xs"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                    {c("Return Reason", "سبب الاسترجاع")}
                  </label>
                  <select
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-2.5 text-xs text-neutral-900 dark:text-white rounded focus:outline-none"
                  >
                    <option value="Pristine Sealed Bottle (Changed Mind)">
                      {c("Pristine Sealed Bottle (Changed Mind)", "العبوة أصلية ومختومة (تغيير الرأي)")}
                    </option>
                    <option value="Defective Atomizer or Leakage">
                      {c("Defective Atomizer or Bottle Leakage", "خلل في الرشاش أو تسريب في الزجاجة")}
                    </option>
                    <option value="Incorrect Fragrance Received">
                      {c("Incorrect Fragrance Received", "استلام عطر مختلف عن الطلب")}
                    </option>
                    <option value="Olfactory Sensitivity or Gift Exchange">
                      {c("Olfactory Sensitivity / Gift Exchange", "حساسية عطرية / استبدال هدية")}
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                    {c("Preferred Action", "الإجراء المطلوب")}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: "REFUND", labelEn: "Refund to Card", labelAr: "استرداد للبطاقة" },
                      { id: "STORE_CREDIT", labelEn: "Store Credit", labelAr: "رصيد متجر" },
                      { id: "REPLACEMENT", labelEn: "Bottle Exchange", labelAr: "استبدال العطر" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setReturnAction(opt.id as any)}
                        className={`p-2 text-xs rounded border text-center transition-colors ${
                          returnAction === opt.id
                            ? "border-black dark:border-white bg-black dark:bg-white text-white dark:text-black font-semibold"
                            : "border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900"
                        }`}
                      >
                        {c(opt.labelEn, opt.labelAr)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                    {c("Additional Notes (Optional)", "ملاحظات إضافية (اختياري)")}
                  </label>
                  <textarea
                    rows={2}
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder={c(
                      "Details for our warehouse inspection station...",
                      "أي تفاصيل تود إضافتها لفريق الفحص في المستودع...",
                    )}
                    className="w-full bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-2.5 text-xs text-neutral-900 dark:text-white rounded focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                    {c("Supporting Image URLs (Optional)", "روابط صور توضيحية (اختياري)")}
                  </label>
                  <input
                    type="text"
                    value={returnEvidenceInput}
                    onChange={(e) => setReturnEvidenceInput(e.target.value)}
                    placeholder="https://... (comma-separated image URLs)"
                    className="w-full bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-2 text-xs font-mono text-neutral-900 dark:text-white rounded focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setShowReturnModal(false)}
                    disabled={returnSubmitting}
                    className="py-2 px-4 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs rounded hover:bg-neutral-50 dark:hover:bg-neutral-900"
                  >
                    {c("Cancel", "إلغاء")}
                  </button>
                  <button
                    type="submit"
                    disabled={returnSubmitting}
                    className="py-2 px-6 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium uppercase tracking-wider rounded flex items-center gap-2 hover:bg-neutral-800 dark:hover:bg-neutral-100 disabled:opacity-50"
                  >
                    {returnSubmitting ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>{c("Submitting RMA…", "جاري الإرسال…")}</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={13} />
                        <span>{c("Submit Return Request", "تأكيد طلب الاسترجاع")}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
