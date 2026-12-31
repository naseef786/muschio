"use client";

import { useCallback, useEffect, useRef, useState, use } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  StorefrontOrder,
  StorefrontPolicyConfig,
  computeOrderItemPricing,
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
  toCustomerPaymentError,
} from "@muschio/types";
import { PriceDisplay } from "@muschio/ui";
import { Link } from "../../../../navigation";
import { muschioApi } from "../../../../lib/api";
import { OrderBillingDocuments } from "../../../../components/order-billing-documents";
import { OrderReceiptActions } from "../../../../components/order-receipt-actions";
import { OrderProgressTracker } from "../../../../components/order-progress-tracker";
import { customerCopy } from "../../../../lib/customer-copy";
import { useCart } from "../../../../context/cart-context";
import { useAuth } from "../../../../context/auth-context";
import {
  CheckCircle2,
  Clock,
  Truck,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  Copy,
  Check,
  Mail,
  MessageSquare,
  Lock,
  AlertCircle,
  ExternalLink,
  MapPin,
  Calendar,
  ShoppingBag,
  X,
} from "lucide-react";

export default function OrderStatusPage(
  props: {
    params: Promise<{ locale: "en" | "ar"; orderNumber: string }>;
  }
) {
  const params = use(props.params);

  const {
    locale,
    orderNumber
  } = params;

  const isAr = locale === "ar";
  const c = useCallback((en: string, ar: string) => customerCopy(en, ar, isAr), [isAr]);
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const urlAccessToken = searchParams.get("access") || searchParams.get("token") || undefined;
  const [order, setOrder] = useState<StorefrontOrder | null>(null);
  const [policy, setPolicy] = useState<StorefrontPolicyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessFailureCode, setAccessFailureCode] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");
  const [copied, setCopied] = useState(false);
  const { clearCart } = useCart();
  const { isLoggedIn, openAuthModal } = useAuth();

  const [processingCard, setProcessingCard] = useState(false);
  const [paymentErrorHighlight, setPaymentErrorHighlight] = useState(false);
  const paymentErrorRef = useRef<HTMLDivElement | null>(null);
  const [paymentVerificationPending, setPaymentVerificationPending] = useState(Boolean(sessionId));
  const [paymentStillSettling, setPaymentStillSettling] = useState(false);
  const verifiedSessionRef = useRef<string | null>(null);

  const revealPaymentError = useCallback((message: string) => {
    setPaymentError(message);
    setPaymentErrorHighlight(true);
    window.setTimeout(() => {
      const el = paymentErrorRef.current;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
    }, 60);
    window.setTimeout(() => {
      setPaymentErrorHighlight(false);
    }, 2600);
  }, []);

  useEffect(() => {
    void muschioApi.getPolicies().then((p) => {
      if (p) setPolicy(p);
    });
  }, []);

  // Exchange and scrub any explicit URL access/tracking token into HttpOnly cookie immediately
  useEffect(() => {
    if (!urlAccessToken) return;
    let cancelled = false;
    async function exchangeLink() {
      try {
        const res = await muschioApi.exchangeOrderAccessToken({
          token: urlAccessToken!,
          orderNumber,
        });
        if (!cancelled && res?.order) {
          setOrder(res.order);
          setAccessFailureCode(null);
          setLoading(false);
        }
      } catch (err: any) {
        if (!cancelled && err?.code) {
          setAccessFailureCode(err.code);
        }
      } finally {
        if (!cancelled && typeof window !== "undefined") {
          const clean = new URL(window.location.href);
          clean.searchParams.delete("token");
          clean.searchParams.delete("access");
          window.history.replaceState(null, "", `${clean.pathname}${clean.search}`);
        }
      }
    }
    void exchangeLink();
    return () => {
      cancelled = true;
    };
  }, [orderNumber, urlAccessToken]);

  // Automatic Stripe Checkout Session Verification (handles instant capture and webhook-delayed settlement)
  useEffect(() => {
    if (!sessionId || verifiedSessionRef.current === sessionId) return;
    let isCancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    async function verifyStripePayment() {
      try {
        const res = await muschioApi.verifyPaymentSession(sessionId!);
        if (isCancelled) return;
        if (res?.order) {
          setOrder(res.order);
          setAccessFailureCode(null);
        }
        if (res?.paid && res?.order) {
          verifiedSessionRef.current = sessionId;
          setPaymentStillSettling(false);
          setPaymentError("");
          try {
            clearCart();
            localStorage.removeItem("muschio_pending_order");
          } catch { }
          setPaymentSuccess(
            c(
              "Payment confirmed via Stripe. Your order is now being prepared.",
              "تم تأكيد الدفع بنجاح عبر Stripe، وطلبك قيد التجهيز الآن.",
            ),
          );
          setPaymentVerificationPending(false);
          return;
        }

        if (res?.paymentState === "EXPIRED" || res?.paymentState === "FAILED") {
          verifiedSessionRef.current = sessionId;
          setPaymentStillSettling(false);
          revealPaymentError(
            c(
              "Your payment was not completed or expired. You can retry payment below.",
              "لم تكتمل عملية الدفع أو انتهت صلاحيتها. يمكنك إعادة المحاولة أدناه.",
            ),
          );
          setPaymentVerificationPending(false);
          return;
        }

        attempts += 1;
        setPaymentStillSettling(true);
        setPaymentVerificationPending(false);
        if (attempts < 12 && !isCancelled) {
          pollTimer = setTimeout(() => {
            void verifyStripePayment();
          }, 2500);
        }
      } catch (err) {
        console.warn("Stripe session verification error:", err);
        if (!isCancelled) setPaymentVerificationPending(false);
      }
    }

    void verifyStripePayment();
    return () => {
      isCancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [sessionId, clearCart, c, revealPaymentError]);

  const handleLaunchStripeCheckout = async () => {
    if (!order || processingCard) return;
    setProcessingCard(true);
    setPaymentError("");
    setPaymentErrorHighlight(false);
    try {
      const origin = window.location.origin;
      const chosenMethod =
        order.paymentMethod &&
        ["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY"].includes(order.paymentMethod)
          ? order.paymentMethod
          : "CREDIT_CARD";
      const session = await muschioApi.initiatePaymentSession({
        orderId: order.id,
        amount: Number(order.totalAmount),
        currency: order.currency || "AED",
        method: chosenMethod,
        returnUrl: `${origin}/${locale}/order-confirmation/${encodeURIComponent(order.orderNumber)}?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/${locale}/order-confirmation/${encodeURIComponent(order.orderNumber)}`,
        customerEmail: order.customerEmail || order.shippingAddress?.email || (order as any).customer?.email,
        customerPhone: order.customerPhone || order.shippingAddress?.phone || (order as any).customer?.phone,
      });

      if (session && session.redirectUrl) {
        window.location.assign(session.redirectUrl);
        return;
      }
      throw new Error(c("Failed to launch secure payment session", "تعذر بدء جلسة الدفع الآمن"));
    } catch (err: any) {
      revealPaymentError(
        toCustomerPaymentError({
          code: err?.code,
          message: err?.message,
          locale,
        }),
      );
    } finally {
      setProcessingCard(false);
    }
  };

  const refresh = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const result = await muschioApi.fetchOrderStrict(orderNumber, {
          token: urlAccessToken,
        });
        if (result) {
          setOrder(result);
          setAccessFailureCode(null);
        }
      } catch (err: any) {
        if (!isSilent) {
          setAccessFailureCode(err?.code || "ORDER_NOT_FOUND");
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [orderNumber, urlAccessToken],
  );

  useEffect(() => {
    if (orderNumber && !sessionId && !urlAccessToken) {
      try {
        localStorage.setItem("muschio_last_order", orderNumber);
      } catch { }
      void refresh(false);
    }
  }, [orderNumber, refresh, sessionId, urlAccessToken]);

  useEffect(() => {
    if (orderNumber && sessionId && !paymentVerificationPending) {
      void refresh(true);
      setLoading(false);
    }
  }, [orderNumber, paymentVerificationPending, refresh, sessionId]);

  // Real-time automatic background synchronization every 3.5 seconds
  const hasOrderLoaded = Boolean(order);
  const currentOrderStatus = order?.status;
  useEffect(() => {
    if (!orderNumber || !hasOrderLoaded) return;
    const isTerminal = currentOrderStatus === "DELIVERED" || currentOrderStatus === "CANCELLED";
    if (isTerminal) return;

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refresh(true);
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [orderNumber, hasOrderLoaded, currentOrderStatus, refresh]);

  const status = order?.status || "PENDING";
  const isPaid =
    order?.paymentStatus === "CAPTURED" ||
    ["PAID", "FULFILLING", "SHIPPED", "DELIVERED"].includes(status);
  const cancelled = status === "CANCELLED" || status === "PAYMENT_FAILED";

  const copyOrderNumber = () => {
    if (!order) return;
    navigator.clipboard.writeText(order.orderNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    if (!isPaid || !order) return;
    try {
      clearCart();
      localStorage.removeItem("muschio_pending_order");
      localStorage.setItem("muschio_last_order", order.orderNumber);
    } catch { }
  }, [isPaid, order, clearCart]);

  useEffect(() => {
    if (!cancelled || !order) return;
    try {
      localStorage.removeItem("muschio_pending_order");
    } catch { }
  }, [cancelled, order]);

  const whatsappInquiryUrl =
    "https://wa.me/971543731674?text=" +
    encodeURIComponent(
      isAr
        ? `مرحباً بمستشار مسكيو، أود الاستفسار عن طلبي رقم: ${order?.orderNumber || orderNumber}`
        : `Hello Muschio Concierge, I would like to inquire regarding my order #${order?.orderNumber || orderNumber}`,
    );

  const pricing = computeOrderPricingSummary(order || {});
  const emailNotifState = order?.notificationStatus?.state || "NOT_QUEUED";
  const emailSentOk = emailNotifState === "DELIVERED" || emailNotifState === "PROVIDER_ACCEPTED";
  const emailQueued = emailNotifState === "QUEUED" || emailNotifState === "SENDING";

  return (
    <div className="w-full min-w-0 max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-8 font-sans">
      {/* 1. Minimalist Luxury Breadcrumbs (Level Shoes Pattern) */}
      <nav aria-label="Breadcrumb" className="text-xs text-neutral-400 font-sans">
        <ol className="flex items-center gap-2 flex-wrap">
          <li>
            <Link href="/" className="hover:text-neutral-900 dark:hover:text-white transition-colors">
              {c("Home", "الرئيسية")}
            </Link>
          </li>
          <li className="text-neutral-300 dark:text-neutral-700">/</li>
          <li>
            <Link href="/track" className="hover:text-neutral-900 dark:hover:text-white transition-colors">
              {c("Track", "تتبع الطلبات")}
            </Link>
          </li>
          <li className="text-neutral-300 dark:text-neutral-700">/</li>
          <li className="text-neutral-900 dark:text-white font-medium">
            {c("Order Confirmation", "تأكيد الطلب")}
          </li>
          {order?.orderNumber && (
            <>
              <li className="text-neutral-300 dark:text-neutral-700">/</li>
              <li className="font-mono text-neutral-500 truncate max-w-[200px]">
                {order.orderNumber}
              </li>
            </>
          )}
        </ol>
      </nav>

      {/* 2. Editorial Header Banner */}
      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="text-[10px] uppercase font-mono tracking-widest text-neutral-400">
              {c("HAUTE PARFUMERIE · OFFICIAL CLIENT RECEIPT", "دار العطور الراقية · إيصال العميل المعتمد")}
            </span>
            {order && <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
              {c("LIVE SYNC ACTIVE", "تحديث مباشر نشط")}
            </span>}
          </div>

          {order && (
            <div className="flex min-w-0 max-w-full items-center gap-2 bg-[#FAFAFA] dark:bg-neutral-900 px-3 py-1.5 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[11px] font-sans font-medium text-neutral-400">
                {c("Ref:", "الرقم المرجعي:")}
              </span>
              <span className="min-w-0 truncate font-mono text-xs text-neutral-900 dark:text-white font-semibold">
                {order.orderNumber}
              </span>
              <button
                type="button"
                onClick={copyOrderNumber}
                aria-label="Copy order reference"
                className="text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors p-0.5"
                title={c("Copy reference", "نسخ الرقم المرجعي")}
              >
                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              </button>
            </div>
          )}
        </div>

        <div className="flex min-w-0 items-start gap-4 pt-1">
          {loading ? (
            <div className="w-10 h-10 rounded-full border border-neutral-200 dark:border-neutral-700 flex items-center justify-center shrink-0 animate-spin">
              <RefreshCw size={18} className="text-neutral-500" />
            </div>
          ) : isPaid ? (
            <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 size={20} />
            </div>
          ) : cancelled ? (
            <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex items-center justify-center shrink-0 text-rose-600">
              <Clock size={20} />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center justify-center shrink-0 text-amber-600">
              <Clock size={20} />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <h1 className="font-serif text-2xl sm:text-3xl text-neutral-900 dark:text-white font-normal">
              {loading
                ? c("Checking your order…", "جاري مراجعة طلبك…")
                : !order
                  ? c("We couldn't open this order.", "تعذر فتح هذا الطلب.")
                  : cancelled
                    ? c("This order was cancelled.", "تم إلغاء هذا الطلب.")
                    : status === "DELIVERED"
                      ? c("Order Delivered Successfully!", "تم تسليم طلبك بنجاح!")
                      : status === "SHIPPED"
                        ? c("Your Order Has Been Dispatched!", "طلبك تم شحنه وهو في الطريق إليك!")
                        : status === "FULFILLING"
                          ? c("We Are Preparing Your Fragrances", "جاري تجهيز وتغليف طلبك")
                          : isPaid
                            ? c("Thank you! Your order is confirmed.", "شكراً لك! تم تأكيد طلبك بنجاح.")
                            : c("Order Placed Successfully", "تم استلام طلبك بنجاح")}
            </h1>
            <p className="max-w-prose text-xs sm:text-sm text-neutral-500 leading-relaxed">
              {!loading && !order
                ? accessFailureCode === "ORDER_LINK_EXPIRED" || accessFailureCode === "ORDER_LINK_REVOKED"
                  ? c(
                    "Your access link has expired or is no longer active. Verify your order number and checkout email below to regain instant access.",
                    "انتهت صلاحية رابط الوصول أو لم يعد نشطاً. تحقق من رقم الطلب والبريد الإلكتروني أدناه لاستعادة الوصول فوراً.",
                  )
                  : c(
                    "Verify your order number and checkout email on the Order Lookup page to open this order from any device.",
                    "تحقق من رقم الطلب والبريد الإلكتروني في صفحة تتبع الطلبات لفتح تفاصيل طلبك من أي جهاز.",
                  )
                : paymentStillSettling && !isPaid
                  ? c(
                    "Your payment is being finalized with Stripe. This page updates automatically once confirmation arrives.",
                    "جاري تأكيد دفعتك عبر Stripe. سيتم تحديث هذه الصفحة تلقائياً فور اكتمال التأكيد.",
                  )
                : isPaid
                ? c(
                  "We have received your payment and our team is preparing your bottles for temperature-regulated delivery.",
                  "تم استلام الدفعة بنجاح ونقوم الآن بتجهيز طلبك للتوصيل المبرد.",
                )
                : c(
                  "We have received your order details and will notify you at every delivery step.",
                  "تم تسجيل طلبك بنجاح وسنوافيك بالتحديثات المباشرة عند كل مرحلة.",
                )}
            </p>
            {!loading && !order && (
              <div className="pt-3 flex flex-wrap gap-3">
                <Link
                  href={`/track?order=${encodeURIComponent(orderNumber)}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-wider font-medium rounded-sm"
                >
                  <span>{c("Verify Order Number & Email", "التحقق برقم الطلب والبريد الإلكتروني")}</span>
                  <ArrowRight size={13} className="rtl:rotate-180" />
                </Link>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-wider font-medium text-neutral-800 dark:text-neutral-200 rounded-sm"
                >
                  <span>{c("Go to My Orders", "الانتقال إلى طلباتي")}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Success notification banner */}
      {paymentSuccess && (
        <div className="p-4 border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-xs rounded-sm flex items-center gap-2.5 shadow-sm">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span className="min-w-0">{paymentSuccess}</span>
        </div>
      )}

      {/* Guest Post-Purchase Account Creation Banner */}
      {!isLoggedIn && order && (
        <div className="p-5 sm:p-6 border border-accent/40 bg-luxury-surface2 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="eyebrow text-accent">
              {c("SAVE THIS ORDER TO YOUR PROFILE", "احفظ هذا الطلب في حسابك")}
            </span>
            <h3 className="font-serif text-lg sm:text-xl text-luxury-text font-normal">
              {c("Create your account in one step", "أنشئ حسابك بخطوة واحدة")}
            </h3>
            <p className="text-xs text-luxury-muted leading-relaxed">
              {c(
                "Use the details from this order to track shipments anytime, save your UAE address, earn 5% rewards, and sync your wishlist.",
                "استخدم بيانات هذا الطلب لتتبع الشحنات في أي وقت، وحفظ عنوانك في الإمارات، وكسب ٥٪ نقاط مكافآت، ومزامنة المفضلة.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openAuthModal({
                mode: "SIGNUP",
                name: order.shippingAddress?.fullName || "",
                email: order.customerEmail || "",
                phone: order.shippingAddress?.phone || "",
                title: c("Save Order & Create Account", "حفظ الطلب وإنشاء حساب"),
                subtitle: c(
                  `Your order #${order.orderNumber} and delivery address will automatically link to your profile.`,
                  `سيتم ربط طلبك #${order.orderNumber} وعنوان التوصيل تلقائياً بحسابك.`,
                ),
                redirectTo: "/account",
              })
            }
            className="editorial-button text-xs py-2.5 px-5 shrink-0"
          >
            {c("Create Account Now", "إنشاء الحساب الآن")}
          </button>
        </div>
      )}

      {/* Notification Status & Concierge Notice */}
      {order && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center gap-3.5 rounded-sm">
          <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-800 dark:text-neutral-200 shrink-0">
            <Mail size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-neutral-900 dark:text-white">
              {emailSentOk
                ? c("Confirmation Email Sent", "تم إرسال بريد التأكيد")
                : emailQueued
                  ? c("Confirmation Email Queued", "رسالة التأكيد قيد الإرسال")
                  : c("Confirmation Email Pending / Skipped", "إشعار البريد غير مكتمل حالياً")}
            </div>
            <div className="text-[11px] text-neutral-400 truncate">
              {emailSentOk && (order.notificationStatus?.recipientEmail || order.customerEmail)
                ? `${c("Sent to", "أُرسل إلى")} ${order.notificationStatus?.recipientEmail || order.customerEmail}`
                : emailQueued
                  ? c("Your confirmation email is queued for dispatch.", "رسالة التأكيد في طابور الإرسال الآن.")
                  : c(
                      "Download your receipt below or view live status anytime in Track Order.",
                      "يمكنك تنزيل الإيصال أدناه أو متابعة الطلب مباشرة في أي وقت.",
                    )}
            </div>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3.5 rounded-sm">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#128C7E]/10 border border-[#128C7E]/30 flex items-center justify-center text-[#128C7E] shrink-0">
              <MessageSquare size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                {c("WhatsApp Tracking Updates", "تحديثات الشحن عبر واتساب")}
              </div>
              <div className="text-[11px] text-neutral-400 truncate">
                {c("Direct alerts sent to your mobile", "تحديثات المسار تصل إلى رقم هاتفك")}
              </div>
            </div>
          </div>
          <a
            href={whatsappInquiryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-[#128C7E] hover:bg-[#0c6b60] text-white text-[11px] font-medium rounded-sm flex items-center gap-1 shrink-0 transition-colors"
          >
            <span>{c("Open Chat", "محادثة")}</span>
            <ArrowRight size={11} className="rtl:rotate-180" />
          </a>
        </div>
      </div>}

      {/* 3. Level Shoes Style Connected Progress Stepper */}
      {order && <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm shadow-sm">
        <div className="flex flex-col items-start gap-3 mb-5 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs uppercase font-sans tracking-[0.16em] font-medium text-neutral-400">
            {c("FULFILLMENT PROGRESS", "مراحل تنفيذ وتسليم الطلب")}
          </span>
          <Link
            href={`/track?order=${encodeURIComponent(order?.orderNumber || orderNumber)}`}
            className="text-xs font-sans text-neutral-900 dark:text-white hover:underline underline-offset-4 flex items-center gap-1.5 font-medium"
          >
            <span>{c("Open Live Tracker", "فتح شاشة التتبع المباشر")}</span>
            <ExternalLink size={12} />
          </Link>
        </div>

        <OrderProgressTracker
          status={order?.status || status}
          currentStage={(order as any)?.currentStage}
          stepStates={(order as any)?.stepStates}
          events={(order as any)?.events || []}
          carrier={order?.carrier}
          trackingNumber={order?.trackingNumber}
          estimatedDelivery={(order as any)?.estimatedDelivery}
          deliveryAgent={(order as any)?.deliveryAgent || null}
          paymentStatus={order?.paymentStatus}
          refundTotal={(order as any)?.refundSummary?.totalRefunded || 0}
          refundPending={(order as any)?.refundSummary?.pendingRefundAmount || 0}
          currency={order?.currency || "AED"}
          locale={locale}
        />
      </div>}

      {/* 4. Order Items Breakdown & Financial Summary */}
      {order && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          {/* Left Column (7 cols): Items List + Dispatch Logistics */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 rounded-sm shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-4">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 font-sans">
                  {c("ORDERED ITEMS", "القطع المطلوبة في هذا الطلب")}
                </span>
                <span className="text-xs text-neutral-400 font-mono">
                  {order.items.length}{" "}
                  {c(
                    order.items.length === 1 ? "Bottle" : "Bottles",
                    order.items.length === 1 ? "عطر" : "عطور",
                  )}
                </span>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {order.items.map((item) => {
                  const itemImage = item.image || "/product-placeholder.svg";
                  const itemSlug = item.slug;
                  const itemPricing = computeOrderItemPricing(item);

                  return (
                    <div key={item.id} className="py-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <div className="flex w-full min-w-0 items-start gap-3 sm:gap-4">
                        {/* 4:5 Flacon Image Canvas (Level Shoes Style) */}
                        <div className="relative w-16 h-20 bg-[#F8F8F8] dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shrink-0 overflow-hidden rounded-sm flex items-center justify-center">
                          <Image
                            src={itemImage}
                            alt={item.productNameEn || "Fragrance Flacon"}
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
                          <h2 className="break-words font-serif text-base text-neutral-900 dark:text-white">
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
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400 mt-1">
                            <span>{item.sizeLabel || "Standard Flacon"}</span>
                            <span>•</span>
                            <span className="font-mono text-neutral-600 dark:text-neutral-300">
                              Qty: {itemPricing.quantity}
                            </span>
                            {itemPricing.unitPriceNumber > 0 ? (
                              <>
                                <span>•</span>
                                <span className="font-mono text-neutral-500 inline-flex items-center gap-1.5 flex-wrap">
                                  {itemPricing.isDiscounted && itemPricing.originalUnitPrice && (
                                    <span className="line-through text-neutral-400">
                                      {formatOrderMoney(itemPricing.originalUnitPrice, pricing.currency)}
                                    </span>
                                  )}
                                  <span>
                                    {formatOrderMoney(itemPricing.unitPrice, pricing.currency)} {c("each", "للقطعة")}
                                  </span>
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="self-end text-end font-mono text-sm font-semibold text-neutral-900 dark:text-white shrink-0 sm:self-auto flex flex-col items-end gap-0.5">
                        {itemPricing.isDiscounted && itemPricing.originalTotalPrice && (
                          <span className="text-xs font-normal line-through text-neutral-400">
                            {formatOrderMoney(itemPricing.originalTotalPrice, pricing.currency)}
                          </span>
                        )}
                        <PriceDisplay price={itemPricing.totalPriceNumber} locale={locale} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Guarantees Footer */}
              <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-xs text-neutral-500">
                <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
                <span>
                  {c(
                    "Need help after delivery? Submit a return request for review by our team.",
                    "هل تحتاج إلى مساعدة بعد التوصيل؟ قدّم طلب إرجاع ليراجعه فريقنا.",
                  )}
                </span>
              </div>
            </div>

            {/* Courier Dispatch, Schedule & Address (3 Cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Carrier */}
              <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1 rounded-sm shadow-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Truck size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Climate Courier", "شركة الشحن")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1">
                  {order.carrier || "Muschio UAE Climate Courier"}
                </div>
                {order.trackingNumber && (
                  <div className="flex items-center gap-1.5 pt-1 font-mono text-xs text-neutral-900 dark:text-white">
                    <span>{order.trackingNumber}</span>
                  </div>
                )}
                <div className="text-[10px] text-neutral-400 pt-0.5">
                  {c("Temperature-regulated sealed transit", "مسار مبرد ومحمي بختم المصنع")}
                </div>
              </div>

              {/* Handover Window */}
              <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1 rounded-sm shadow-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Calendar size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Estimated Handover", "الموعد المتوقع")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1">
                  {order.estimatedDelivery
                    ? new Date(order.estimatedDelivery).toLocaleDateString(isAr ? "ar-AE" : "en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                    : c("Confirmed at dispatch", "يؤكد عند الشحن")}
                </div>
                <div className="text-[10px] text-neutral-400 pt-0.5">
                  {c("White-Glove UAE Delivery", "توصيل فاخر للباب")}
                </div>
              </div>

              {/* Destination */}
              <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1 rounded-sm shadow-sm">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <MapPin size={14} className="text-neutral-900 dark:text-white" />
                  <span className="uppercase tracking-wider text-[10px] font-semibold">
                    {c("Destination", "عنوان التوصيل")}
                  </span>
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white pt-1 truncate">
                  {order.shippingAddress
                    ? `${order.shippingAddress.city || "Dubai"}, ${order.shippingAddress.country || "United Arab Emirates"}`
                    : c("United Arab Emirates", "الإمارات العربية المتحدة")}
                </div>
                <div className="text-[10px] text-neutral-400 truncate pt-0.5">
                  {order.customerName || "Muschio Client"}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): Receipt Summary & VIP Concierge */}
          <div className="lg:col-span-5 space-y-6">
            <div
              className={`bg-white dark:bg-neutral-950 border p-6 sm:p-8 rounded-sm shadow-sm space-y-4 transition-all duration-300 ${
                paymentErrorHighlight
                  ? "border-rose-500 ring-2 ring-rose-500/25"
                  : "border-neutral-200 dark:border-neutral-800"
              }`}
            >
              <span className="text-xs uppercase tracking-[0.16em] font-semibold text-neutral-500 font-sans block border-b border-neutral-100 dark:border-neutral-800 pb-3">
                {c("RECEIPT SUMMARY", "ملخص الإيصال")}
              </span>

              <div className="space-y-3 break-words text-xs text-neutral-500">
                <div className="flex items-start justify-between gap-3">
                  <span>{c("Subtotal", "المجموع الفرعي")}</span>
                  <PriceDisplay price={pricing.subtotalNumber} locale={locale} size="sm" />
                </div>
                {pricing.hasDiscount && (
                  <div
                    data-testid="receipt-discount-row"
                    className="flex items-start justify-between gap-3 text-emerald-700 dark:text-emerald-400"
                  >
                    <span>{formatOrderDiscountLabel(pricing, locale)}</span>
                    <span className="font-mono font-medium shrink-0">
                      {formatOrderMoney(pricing.discount, pricing.currency, { negative: true })}
                    </span>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <span>{c("Shipping", "الشحن")}</span>
                  {pricing.isFreeShipping ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {c("Free", "مجاني")}
                    </span>
                  ) : (
                    <PriceDisplay price={pricing.shippingNumber} locale={locale} size="sm" />
                  )}
                </div>
                {pricing.hasCodFee && (
                  <div className="flex items-start justify-between gap-3">
                    <span>{c("Cash on Delivery Fee", "رسوم الدفع عند الاستلام")}</span>
                    <PriceDisplay price={pricing.codFeeNumber} locale={locale} size="sm" />
                  </div>
                )}
                <div className="flex items-start justify-between gap-3 text-[11px] text-neutral-400">
                  <span>{formatOrderVatLabel(pricing, locale)}</span>
                  <span className="font-mono shrink-0">
                    {formatOrderMoney(pricing.tax, pricing.currency)}
                  </span>
                </div>
              </div>

              <div className="border-t border-neutral-100 dark:border-neutral-800 pt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs uppercase tracking-wider font-sans font-medium text-neutral-900 dark:text-white block">
                    {isPaid ? c("Total Settled", "المجموع المدفوع") : c("Total Due", "المجموع المطلوب")}
                  </span>
                  <span className="text-[10px] text-neutral-400 block">
                    {pricing.taxInclusive
                      ? c("VAT & Custom Duties Included", "شامل ضريبة القيمة المضافة والرسوم")
                      : c("VAT shown separately", "تُضاف ضريبة القيمة المضافة")}
                  </span>
                  {policy?.companyTrn && (
                    <span className="text-[9px] font-mono text-neutral-400 block mt-0.5">
                      {c(`TRN: ${policy.companyTrn}`, `الرقم الضريبي: ${policy.companyTrn}`)}
                    </span>
                  )}
                </div>
                <PriceDisplay price={pricing.totalNumber} locale={locale} />
              </div>

              {/* Status badge */}
              <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5 text-xs">
                <span className="text-neutral-400">{c("Payment Status", "حالة الدفع")}:</span>
                <span
                  className={`min-w-0 max-w-full px-2.5 py-1 text-end text-[11px] font-sans uppercase tracking-wider font-semibold rounded-none border break-words ${isPaid
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                      : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                    }`}
                >
                  {isPaid
                    ? c("Captured & Verified", "مؤكد ومسجل")
                    : c("Pay on Delivery / Pending", "الدفع عند الاستلام / بانتظار التأكيد")}
                </span>
              </div>

              {/* Payment Clearance & Settlement Dossier */}
              {(() => {
                const primaryPayment = ((order as any).payments && (order as any).payments[0]) || null;
                const paymentDetails = (order as any).paymentDetails || null;
                const provider = paymentDetails?.provider || primaryPayment?.provider || order.paymentMethod || (isPaid ? "CREDIT_CARD" : "CASH_ON_DELIVERY");
                const isCod = provider === "CASH_ON_DELIVERY";
                const isTabby = provider === "TABBY";
                const isTamara = provider === "TAMARA";
                const cardBrand = paymentDetails?.brand || null;
                const cardLast4 = paymentDetails?.last4 || null;
                const cardHolder = paymentDetails?.cardHolder || order.customerName || null;
                const transactionId = paymentDetails?.gatewayReference || primaryPayment?.gatewayReference || null;

                return (
                  <div className="mt-3 min-w-0 p-3 rounded-sm bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2 break-words">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px]">
                      <span className="text-neutral-500 font-sans">{c("Settlement Method", "طريقة الدفع")}:</span>
                      <span className="min-w-0 text-end font-mono text-neutral-900 dark:text-white font-medium break-words">
                        {isCod
                          ? c("Cash on Delivery (COD)", "الدفع عند الاستلام نقداً")
                          : isTabby
                            ? c("Tabby · 4 Interest-Free Payments", "تابي · 4 دفعات بدون فوائد")
                            : isTamara
                              ? c("Tamara · 4 Interest-Free Payments", "تمارا · 4 دفعات بدون فوائد")
                              : c("Credit Card (3D Secure)", "بطاقة مصرفية معتمدة")}
                      </span>
                    </div>

                    {isPaid && !isCod && (cardBrand || cardLast4) && (
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px] pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800">
                        <span className="text-neutral-500 font-sans">{c("Card Acquired", "البطاقة المستخدمة")}:</span>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono">
                          {cardBrand && (
                            <span className={`text-[10px] px-1 py-0.5 rounded text-white font-bold ${cardBrand === "VISA" ? "bg-blue-600" : cardBrand === "MASTERCARD" ? "bg-red-600" : "bg-neutral-700"
                              }`}>
                              {cardBrand}
                            </span>
                          )}
                          {cardLast4 && (
                            <span className="text-neutral-900 dark:text-white font-semibold">
                              •••• •••• •••• {cardLast4}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {(isTabby || isTamara) && (
                      <div className="flex items-start justify-between gap-3 text-[11px] pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800">
                        <span className="text-neutral-500 font-sans">{c("Installment Breakdown", "جدول الدفعات")}:</span>
                        <span className="font-mono text-neutral-900 dark:text-white font-semibold">
                          4 × AED {(Number(order.totalAmount) / 4).toFixed(2)}
                        </span>
                      </div>
                    )}

                    {isCod && (
                      <div className="flex items-start justify-between gap-3 text-[11px] pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800">
                        <span className="text-neutral-500 font-sans">{c("Payment Due", "المبلغ المطلوب")}:</span>
                        <span className="font-mono text-neutral-900 dark:text-white font-semibold">
                          AED {Number(order.totalAmount).toLocaleString()} {c("at Doorstep", "عند الاستلام")}
                        </span>
                      </div>
                    )}

                    {cardHolder && (
                      <div className="flex items-start justify-between gap-3 text-[11px] pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800">
                        <span className="text-neutral-500 font-sans">{c("Recipient / Client", "اسم المستلم")}:</span>
                        <span className="text-neutral-800 dark:text-neutral-200 font-medium truncate max-w-[170px]">
                          {cardHolder}
                        </span>
                      </div>
                    )}

                    {transactionId && (
                      <div className="flex items-start justify-between gap-3 text-[10px] pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800">
                        <span className="text-neutral-400 font-sans">{c("Reference", "الرقم المرجعي")}:</span>
                        <span className="font-mono text-neutral-500 truncate max-w-[160px]" title={transactionId}>
                          {transactionId}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Pay Now Button if Unpaid */}
              {order && !isPaid && !cancelled && (
                <div className="pt-2 space-y-2.5">
                  <button
                    type="button"
                    disabled={processingCard}
                    onClick={handleLaunchStripeCheckout}
                    data-testid="pay-with-stripe-btn"
                    className="w-full py-3 px-4 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs uppercase tracking-[0.16em] font-medium transition-all flex items-center justify-center gap-2 rounded-sm shadow-sm disabled:opacity-50 min-h-[44px]"
                  >
                    <Lock size={14} className="text-accent shrink-0" />
                    <span>
                      {processingCard
                        ? c("Connecting to Stripe…", "جارٍ الاتصال بـ Stripe…")
                        : c("Pay with Card / Apple Pay (Stripe)", "الدفع بالبطاقة أو Apple Pay (عبر Stripe)")}
                    </span>
                  </button>

                  {paymentError && (
                    <div
                      ref={paymentErrorRef}
                      role="alert"
                      aria-live="assertive"
                      tabIndex={-1}
                      data-testid="payment-error-alert"
                      className={`p-3.5 border rounded-sm bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-xs leading-relaxed space-y-2.5 outline-none transition-all duration-300 ${
                        paymentErrorHighlight
                          ? "border-rose-500 ring-2 ring-rose-500/30"
                          : "border-rose-300 dark:border-rose-800"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                          <span className="break-words">{paymentError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentError("");
                            setPaymentErrorHighlight(false);
                          }}
                          aria-label={c("Dismiss payment error", "إغلاق تنبيه الدفع")}
                          className="p-0.5 text-rose-600/80 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white shrink-0"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 ps-6">
                        <a
                          href={whatsappInquiryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="payment-error-whatsapp-link"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#128C7E] hover:bg-[#0c6b60] text-white text-[11px] font-medium rounded-sm transition-colors"
                        >
                          <MessageSquare size={12} />
                          <span>{c("Contact WhatsApp Support", "تواصل مع دعم واتساب")}</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {paymentError && (isPaid || cancelled) && (
                <div
                  ref={paymentErrorRef}
                  role="alert"
                  aria-live="assertive"
                  tabIndex={-1}
                  data-testid="payment-error-alert"
                  className="p-3.5 border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-xs rounded-sm flex items-start justify-between gap-2.5 leading-relaxed outline-none"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <span className="break-words">{paymentError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentError("");
                      setPaymentErrorHighlight(false);
                    }}
                    aria-label={c("Dismiss payment error", "إغلاق تنبيه الدفع")}
                    className="p-0.5 text-rose-600/80 hover:text-rose-900 dark:text-rose-300 shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* VIP Concierge Support Card */}
            <div className="bg-[#FAFAFA] dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-sm space-y-3 shadow-sm">
              <span className="text-[10px] font-sans font-semibold uppercase tracking-[0.18em] text-neutral-400 block">
                {c("VIP OLFACTORY CONCIERGE", "المساعد العطري الخاص")}
              </span>
              <p className="text-xs text-neutral-500 leading-relaxed">
                {c(
                  "Need custom gift wrapping, private courier delivery scheduling, or batch certification? Our team is available directly.",
                  "هل ترغب بتغليف خاص للإهداء أو جدولة موعد التسليم؟ فريقنا في خدمتك على مدار الساعة.",
                )}
              </p>
              <div className="pt-2 flex flex-col gap-2">
                <a
                  href={whatsappInquiryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#128C7E] hover:bg-[#0c6b60] text-white text-xs font-medium rounded-sm transition-colors"
                >
                  <MessageSquare size={14} />
                  <span>{c("WhatsApp Concierge Support", "محادثة المستشار عبر واتساب")}</span>
                  <ArrowRight size={13} className="rtl:rotate-180" />
                </a>
              </div>
            </div>

            {/* Download & Print Receipt Actions */}
            <div className="space-y-2.5">
              <OrderBillingDocuments
                orderNumber={order.orderNumber}
                paymentStatus={order.paymentStatus}
                orderStatus={order.status}
                locale={locale}
                accessToken={searchParams.get("access") || searchParams.get("token")}
              />
              <OrderReceiptActions
                orderNumber={order.orderNumber}
                paymentStatus={order.paymentStatus}
                orderStatus={order.status}
                paymentMethod={order.paymentMethod || ((order as any).payments?.[0]?.provider ?? null)}
                locale={locale}
                accessToken={searchParams.get("access") || searchParams.get("token")}
                layout="grid"
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom Action CTAs */}
      {order && <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void refresh(false)}
            disabled={loading}
            className="py-2.5 px-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-white text-xs text-neutral-800 dark:text-neutral-200 uppercase tracking-wider font-medium inline-flex items-center gap-2 rounded-sm transition-colors"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span>{c("Refresh Order Status", "تحديث حالة الطلب")}</span>
          </button>

          <Link
            href={`/track?order=${encodeURIComponent(order?.orderNumber || orderNumber)}`}
            className="py-2.5 px-4 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs uppercase tracking-wider font-medium inline-flex items-center gap-2 rounded-sm transition-colors"
          >
            <Truck size={13} />
            <span>{c("Live Tracking Page", "صفحة التتبع المباشر")}</span>
          </Link>
          {((order as any)?.cancellationEligibility
            ? (order as any).cancellationEligibility.canCancel
            : policy?.allowGuestCancellationBeforeDispatch !== false &&
              ["PENDING", "PAYMENT_PENDING", "PAYMENT_FAILED", "PAID", "AUTHORIZED"].includes(order.status)) && (
              <Link
                href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
                className="py-2.5 px-4 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs uppercase tracking-wider font-medium inline-flex items-center gap-2 rounded-sm transition-colors"
              >
                <span>{c("Cancel Order", "إلغاء الطلب")}</span>
              </Link>
            )}
        </div>

        <Link
          href="/shop"
          className="text-xs uppercase tracking-wider font-semibold text-neutral-900 dark:text-white hover:underline underline-offset-4 inline-flex items-center gap-1.5"
        >
          <ShoppingBag size={14} />
          <span>{c("Explore More Fragrances", "استكشاف المزيد من العطور")}</span>
          <span>↗</span>
        </Link>
      </div>}
    </div>
  );
}
