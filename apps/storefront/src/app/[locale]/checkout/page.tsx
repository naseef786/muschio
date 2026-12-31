"use client";

import { useCallback, useEffect, useState, use } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Link } from "../../../navigation";
import { useCart } from "../../../context/cart-context";
import { useAuth } from "../../../context/auth-context";
import { muschioApi, saveOrderAccessToken } from "../../../lib/api";
import { prepareCheckoutCart } from "../../../lib/checkout-cart";
import { customerCopy } from "../../../lib/customer-copy";
import { DeliveryPanel } from "../../../components/delivery-panel";
import { PriceDisplay } from "@muschio/ui";
import {
  StorefrontOrderSchema,
  isInternalPaymentErrorText,
  toCustomerPaymentError,
} from "@muschio/types";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  Sparkles,
  ShieldCheck,
  MapPin,
  Plus,
  Lock,
  Crown,
  CreditCard,
  Gift,
  Truck,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Trash2,
} from "lucide-react";

export default function CheckoutPage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = use(props.params);

  const {
    locale
  } = params;

  const ar = locale === "ar";
  const c = (en: string, arabic: string) => customerCopy(en, arabic, ar);
  const searchParams = useSearchParams();
  const isCancelled = searchParams.get("cancelled") === "true";
  const { items, subtotal, shipping: baseShipping, clearCart } = useCart();
  const [paymentMethod, setPaymentMethod] = useState<
    "CREDIT_CARD" | "APPLE_PAY" | "GOOGLE_PAY" | "CASH_ON_DELIVERY" | "TABBY" | "TAMARA"
  >("CASH_ON_DELIVERY");

  const [paymentAvailability, setPaymentAvailability] = useState<{
    loaded: boolean;
    methods: string[];
    preferredMethod: string | null;
    allDisabled: boolean;
    methodConfigs: Record<string, any>;
    codRules: { serviceChargeAed?: number; minOrderAed?: number | null; maxOrderAed?: number | null };
    suspendCheckoutReasonEn: string;
    suspendCheckoutReasonAr: string;
    reasons: Record<string, string>;
  }>({
    loaded: false,
    methods: [],
    preferredMethod: null,
    allDisabled: false,
    methodConfigs: {},
    codRules: { serviceChargeAed: 0 },
    suspendCheckoutReasonEn: "",
    suspendCheckoutReasonAr: "",
    reasons: {},
  });

  const cardPaymentsAvailable = paymentAvailability.loaded && paymentAvailability.methods.includes("CREDIT_CARD");
  const applePayAvailable = paymentAvailability.loaded && paymentAvailability.methods.includes("APPLE_PAY");
  const googlePayAvailable = paymentAvailability.loaded && paymentAvailability.methods.includes("GOOGLE_PAY");
  const codAvailable = paymentAvailability.loaded && paymentAvailability.methods.includes("CASH_ON_DELIVERY");

  const applyAvailabilitySnapshot = useCallback((res: Awaited<ReturnType<typeof muschioApi.getPaymentAvailability>>) => {
    if (!res || !Array.isArray(res.methods)) {
      // Fail closed when authoritative payment config cannot be reached
      setPaymentAvailability({
        loaded: true,
        methods: [],
        preferredMethod: null,
        allDisabled: true,
        methodConfigs: {},
        codRules: { serviceChargeAed: 0 },
        suspendCheckoutReasonEn: "",
        suspendCheckoutReasonAr: "",
        reasons: {},
      });
      return [] as string[];
    }
    const methods = res.methods;
    setPaymentAvailability({
      loaded: true,
      methods,
      preferredMethod: res.preferredMethod ?? null,
      allDisabled: Boolean(res.allDisabled || methods.length === 0),
      methodConfigs: res.methodConfigs || {},
      codRules: res.codRules || { serviceChargeAed: 0 },
      suspendCheckoutReasonEn: res.suspendCheckoutReasonEn || "",
      suspendCheckoutReasonAr: res.suspendCheckoutReasonAr || "",
      reasons: res.reasons || {},
    });
    setPaymentMethod((prev) => {
      if (methods.includes(prev)) return prev;
      if (res.preferredMethod && methods.includes(res.preferredMethod)) {
        return res.preferredMethod as any;
      }
      if (methods.includes("CREDIT_CARD")) return "CREDIT_CARD";
      if (methods.includes("CASH_ON_DELIVERY")) return "CASH_ON_DELIVERY";
      return (methods[0] as any) || "CASH_ON_DELIVERY";
    });
    return methods;
  }, []);

  // Browser-aware wallet availability (Apple Pay on Safari/iOS, Google Pay on Chrome/Android/Desktop non-Safari)
  const [walletSupport, setWalletSupport] = useState<{
    detected: boolean;
    applePay: boolean;
    googlePay: boolean;
  }>({ detected: false, applePay: false, googlePay: false });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = navigator.userAgent || "";
    const isIOS =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isSafari =
      /Safari/i.test(ua) &&
      !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua);
    let hasApplePayApi = false;
    try {
      hasApplePayApi = Boolean(
        window.isSecureContext &&
          (window as any).ApplePaySession &&
          typeof (window as any).ApplePaySession.canMakePayments === "function" &&
          (window as any).ApplePaySession.canMakePayments(),
      );
    } catch {
      hasApplePayApi = false;
    }

    const canUsePaymentRequest = typeof (window as any).PaymentRequest === "function";
    const applePay = hasApplePayApi && (isSafari || isIOS);
    const googlePay = window.isSecureContext && canUsePaymentRequest && !isSafari && !isIOS;
    setWalletSupport({ detected: true, applePay, googlePay });
  }, []);

  useEffect(() => {
    if (!walletSupport.detected) return;
    if (paymentMethod === "APPLE_PAY" && (!walletSupport.applePay || !applePayAvailable)) {
      setPaymentMethod(cardPaymentsAvailable ? "CREDIT_CARD" : "CASH_ON_DELIVERY");
    } else if (paymentMethod === "GOOGLE_PAY" && (!walletSupport.googlePay || !googlePayAvailable)) {
      setPaymentMethod(cardPaymentsAvailable ? "CREDIT_CARD" : "CASH_ON_DELIVERY");
    } else if (paymentMethod === "CREDIT_CARD" && paymentAvailability.loaded && !cardPaymentsAvailable) {
      setPaymentMethod("CASH_ON_DELIVERY");
    }
  }, [walletSupport, paymentMethod, paymentAvailability.loaded, cardPaymentsAvailable, applePayAvailable, googlePayAvailable]);

  // Voucher / Promotion State
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [promotionQuote, setPromotionQuote] = useState<{
    key: string;
    totalDiscount: number;
    freeShippingQualified?: boolean;
  } | null>(null);

  const handleExpressCheckout = (method: "APPLE_PAY" | "GOOGLE_PAY") => {
    setPaymentMethod(method);
    if (!form.fullName || !form.phone || !form.addressLine1) {
      const formEl = document.getElementById("checkout-form-section");
      if (formEl) {
        formEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    const formEl = document.querySelector("form");
    if (formEl) {
      formEl.requestSubmit();
    }
  };

  const {
    user,
    isLoggedIn,
    savedAddresses,
    saveAddress,
    deleteAddress,
    login,
    signup,
  } = useAuth();

  // Mobile Order Summary Accordion
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Mode: "GUEST" vs "LOGIN"
  const [checkoutMode, setCheckoutMode] = useState<"GUEST" | "LOGIN">(
    isLoggedIn ? "LOGIN" : "GUEST",
  );

  // Login form in checkout
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Address selection state
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    savedAddresses.find((a) => a.isDefault)?.id || savedAddresses[0]?.id || null,
  );
  const [isEnteringNewAddress, setIsEnteringNewAddress] = useState<boolean>(
    savedAddresses.length === 0,
  );
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [createAccountOnCheckout, setCreateAccountOnCheckout] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [applyCredits, setApplyCredits] = useState(false);

  // Shipping form state
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    addressLine1: "",
    city: "Dubai",
    stateOrEmirate: "Dubai",
    country: "AE" as const,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [delivery, setDelivery] = useState<{ id?: string; fee?: number }>({});
  const [pendingOrder, setPendingOrder] = useState<{
    orderNumber: string;
    orderId?: string;
    totalAmount?: number;
    status: string;
    fingerprint?: string;
    trackingToken?: string;
  } | null>(null);
  const [cancellingPending, setCancellingPending] = useState(false);
  const [resumingPending, setResumingPending] = useState(false);

  const syncPendingOrderState = useCallback(async () => {
    setLoading(false);
    if (typeof window === "undefined") return;

    let saved: any = null;
    try {
      const raw = localStorage.getItem("muschio_pending_order");
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = null;
    }

    const orderFromQuery = searchParams.get("order")?.trim();
    const targetOrderNumber =
      (typeof saved?.orderNumber === "string" && saved.orderNumber) || orderFromQuery || null;

    if (!targetOrderNumber) {
      setPendingOrder(null);
      return;
    }

    const trackingToken =
      typeof saved?.trackingToken === "string" ? saved.trackingToken : undefined;

    try {
      const existing = await muschioApi.getOrder(targetOrderNumber, { token: trackingToken });
      if (!existing) {
        setPendingOrder(null);
        return;
      }

      if (["PAID", "FULFILLING", "SHIPPED", "DELIVERED"].includes(existing.status)) {
        try {
          localStorage.removeItem("muschio_pending_order");
          sessionStorage.removeItem("muschio_checkout_attempt");
        } catch {
          // ignore
        }
        clearCart();
        window.location.assign(
          `${window.location.origin}/${locale}/order-confirmation/${encodeURIComponent(existing.orderNumber)}`,
        );
        return;
      }

      if (["CANCELLED", "REFUNDED"].includes(existing.status)) {
        try {
          localStorage.removeItem("muschio_pending_order");
        } catch {
          // ignore
        }
        setPendingOrder(null);
        return;
      }

      if (["PAYMENT_PENDING", "PENDING", "PAYMENT_FAILED"].includes(existing.status)) {
        setPendingOrder({
          orderNumber: existing.orderNumber,
          orderId: existing.id,
          totalAmount: Number(existing.totalAmount),
          status: existing.status,
          fingerprint: typeof saved?.fingerprint === "string" ? saved.fingerprint : undefined,
          trackingToken,
        });
      } else {
        setPendingOrder(null);
      }
    } catch {
      // Keep current state if transient network error
    }
  }, [clearCart, locale, searchParams]);

  useEffect(() => {
    void syncPendingOrderState();
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void syncPendingOrderState();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncPendingOrderState();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncPendingOrderState]);

  const handleResumePendingPayment = async () => {
    if (!pendingOrder?.orderId || resumingPending) return;
    setResumingPending(true);
    setError("");
    try {
      const origin = window.location.origin;
      const resumeMethod =
        paymentMethod === "CASH_ON_DELIVERY" ? "CREDIT_CARD" : paymentMethod;
      const session = await muschioApi.initiatePaymentSession(
        {
          orderId: pendingOrder.orderId,
          amount: Number(pendingOrder.totalAmount || estimatedTotal),
          currency: "AED",
          method: resumeMethod,
          returnUrl: `${origin}/${locale}/order-confirmation/${encodeURIComponent(pendingOrder.orderNumber)}?session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}/${locale}/checkout?cancelled=true&order=${encodeURIComponent(pendingOrder.orderNumber)}`,
          customerEmail: form.email || undefined,
          customerPhone: form.phone || undefined,
        },
        pendingOrder.orderNumber,
      );
      if (session?.redirectUrl) {
        window.location.assign(session.redirectUrl);
        return;
      }
      throw new Error("Unable to resume payment session");
    } catch (err: any) {
      if (err?.code === "ORDER_ALREADY_PAID") {
        try {
          localStorage.removeItem("muschio_pending_order");
          sessionStorage.removeItem("muschio_checkout_attempt");
        } catch {
          // ignore
        }
        clearCart();
        window.location.assign(
          `${window.location.origin}/${locale}/order-confirmation/${encodeURIComponent(pendingOrder.orderNumber)}`,
        );
        return;
      }
      setError(
        err?.code || err?.message
          ? toCustomerPaymentError({
              code: err?.code,
              message: err?.message,
              locale,
            })
          : c(
              "Unable to resume your payment session. You can cancel the pending order below and try again.",
              "تعذر استئناف جلسة الدفع. يمكنك إلغاء الطلب المعلق أدناه والمحاولة مرة أخرى.",
            ),
      );
    } finally {
      setResumingPending(false);
    }
  };

  const handleCancelPendingOrder = async () => {
    if (!pendingOrder || cancellingPending) return;
    setCancellingPending(true);
    setError("");
    try {
      await muschioApi.cancelOrder({
        orderNumber: pendingOrder.orderNumber,
        reason: "Customer returned from payment page to update order or payment method",
        token: pendingOrder.trackingToken,
      });
      try {
        localStorage.removeItem("muschio_pending_order");
        sessionStorage.removeItem("muschio_checkout_attempt");
      } catch {
        // ignore
      }
      setPendingOrder(null);
    } catch (err: any) {
      setError(
        err?.message ||
          c(
            "Could not cancel the pending order. Please try again.",
            "تعذر إلغاء الطلب المعلق. يرجى المحاولة مرة أخرى.",
          ),
      );
    } finally {
      setCancellingPending(false);
    }
  };

  const selectDelivery = useCallback(
    (id?: string, fee?: number) => setDelivery({ id, fee }),
    [],
  );

  // Populate form from selected address
  useEffect(() => {
    if (selectedAddressId && !isEnteringNewAddress) {
      const addr = savedAddresses.find((a) => a.id === selectedAddressId);
      if (addr) {
        setForm((prev) => ({
          ...prev,
          fullName: addr.fullName,
          phone: addr.phone,
          email: user?.email || addr.email || prev.email,
          addressLine1: addr.addressLine1,
          city: addr.city,
          stateOrEmirate: addr.stateOrEmirate,
          country: "AE" as const,
        }));
      }
    } else if (user) {
      setForm((prev) => {
        if (prev.email) return prev;
        return {
          ...prev,
          fullName: prev.fullName || user.name,
          email: user.email,
          phone: prev.phone || user.phone,
        };
      });
    }
  }, [selectedAddressId, isEnteringNewAddress, savedAddresses, user]);

  // Shipping calculation (server-authoritative: free shipping comes only from delivery rules or active FREE_SHIPPING promotions)
  const isGoldSillage = user?.tier === "GOLD_SILLAGE" || user?.tier === "ROYAL_AMBASSADOR";
  const shipping = delivery.fee ?? baseShipping;

  // Loyalty & Promotion calculations
  const maxAvailableCredits = user?.loyaltyCreditsAed || 0;
  const activeLoyaltyDiscount = applyCredits && isLoggedIn ? Math.min(subtotal, maxAvailableCredits) : 0;
  const promotionQuoteKey = JSON.stringify({
    items: items.map((item) => [item.variantId, item.quantity, item.price]),
    subtotal,
    loyaltyDiscount: activeLoyaltyDiscount,
    couponCode: appliedPromo?.code || null,
  });
  const currentPromotionQuote = promotionQuote?.key === promotionQuoteKey ? promotionQuote : null;
  const effectiveShipping = currentPromotionQuote?.freeShippingQualified ? 0 : shipping;
  const promoDiscount = currentPromotionQuote?.totalDiscount ?? appliedPromo?.discount ?? 0;
  const totalDiscount = Math.min(subtotal, Math.round((activeLoyaltyDiscount + promoDiscount) * 100) / 100);
  const netSubtotal = Math.max(0, Math.round((subtotal - totalDiscount) * 100) / 100);
  const codServiceCharge =
    paymentMethod === "CASH_ON_DELIVERY" &&
    codAvailable &&
    (paymentAvailability.codRules?.serviceChargeAed || 0) > 0
      ? Number(paymentAvailability.codRules.serviceChargeAed)
      : 0;
  const estimatedTotal = Math.max(
    0,
    Math.round((subtotal + effectiveShipping + codServiceCharge - totalDiscount) * 100) / 100,
  );

  useEffect(() => {
    if (!items.length) return;
    let active = true;
    muschioApi.quotePromotions({
      items: items.map((item) => ({
        productId: item.id,
        variantId: item.variantId,
        quantity: item.quantity,
        price: item.price,
      })),
      subtotal: Math.max(0, subtotal - activeLoyaltyDiscount),
      couponCode: appliedPromo?.code,
    }).then((quote) => {
      if (active && quote) {
        setPromotionQuote({
          key: promotionQuoteKey,
          totalDiscount: quote.totalDiscount,
          freeShippingQualified: Boolean(quote.freeShippingQualified),
        });
      }
    }).catch(() => {
      if (active) setPromotionQuote(null);
    });
    return () => { active = false; };
  }, [items, subtotal, activeLoyaltyDiscount, appliedPromo?.code, promotionQuoteKey]);

  useEffect(() => {
    let active = true;
    muschioApi
      .getPaymentAvailability({
        country: form.country,
        emirate: form.stateOrEmirate,
        subtotal: netSubtotal,
        deliveryServiceId: delivery.id,
      })
      .then((res) => {
        if (active) applyAvailabilitySnapshot(res);
      })
      .catch(() => {
        if (active) applyAvailabilitySnapshot(null);
      });
    return () => {
      active = false;
    };
  }, [form.country, form.stateOrEmirate, netSubtotal, delivery.id, applyAvailabilitySnapshot]);

  // Expected reward points to earn on this purchase based on active tier multiplier (1 pt per 10 AED spent)
  const tierMultiplier = user?.tierMultiplier || (isGoldSillage ? 1.5 : 1.0);
  const earnedPoints = Math.floor((subtotal / 10) * tierMultiplier);
  const earnedCredits = Math.floor(earnedPoints * 0.5);

  const fields = [
    ["fullName", c("Full Name", "الاسم الكامل"), "text", "name"],
    ["email", c("Email Address", "البريد الإلكتروني"), "email", "email"],
    ["phone", c("Phone (e.g. +971 50 123 4567)", "رقم الهاتف مع رمز الدولة"), "tel", "tel"],
    [
      "addressLine1",
      c("Street, Villa / Building & Unit", "الشارع ورقم الفيلا أو المبنى والشقة"),
      "text",
      "street-address",
    ],
    ["city", c("City", "المدينة"), "text", "address-level2"],
    [
      "stateOrEmirate",
      c("Emirate / Province", "الإمارة / المنطقة"),
      "text",
      "address-level1",
    ],
  ] as const;


  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      await login(loginEmail, loginPassword);
      setCheckoutMode("LOGIN");
    } catch {
      setLoginError(c("Unable to verify credentials.", "تعذر التحقق من البيانات."));
    } finally {
      setLoginLoading(false);
    }
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading || !items.length) return;
    setError("");
    if (!currentPromotionQuote) {
      setError(c("Your order total is still updating. Please wait a moment and try again.", "لا يزال إجمالي طلبك قيد التحديث. يرجى الانتظار قليلاً والمحاولة مرة أخرى."));
      return;
    }

    // Strict Field Validation
    const cleanName = (form.fullName || "").trim();
    const cleanEmail = (form.email || "").trim();
    const cleanPhone = (form.phone || "").trim();
    const cleanAddress = (form.addressLine1 || "").trim();
    const cleanCity = (form.city || "").trim();

    if (!cleanName || cleanName.length < 2) {
      setError(c("Please provide your full recipient name.", "يرجى إدخال اسم المستلم الكامل."));
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      setError(c("Please enter a valid email address to receive your luxury order confirmation.", "يرجى إدخال بريد إلكتروني صحيح لاستلام تفاصيل وتأكيد طلبك."));
      return;
    }
    if (!cleanPhone || cleanPhone.length < 7) {
      setError(c("Please enter a valid mobile number for white-glove courier delivery.", "يرجى إدخال رقم هاتف محمول صالح للتنسيق مع مندوب التوصيل."));
      return;
    }
    if (!cleanAddress || cleanAddress.length < 3) {
      setError(c("Please enter your delivery street, villa, or building details.", "يرجى إدخال تفاصيل العنوان (الشارع، الفيلا أو رقم المبنى)."));
      return;
    }
    if (!cleanCity) {
      setError(c("Please select or enter your city or emirate.", "يرجى تحديد المدينة أو الإمارة."));
      return;
    }

    // Revalidate latest server payment settings before creating an order or payment session
    const latestMethods = await muschioApi
      .getPaymentAvailability({
        country: form.country,
        emirate: form.stateOrEmirate,
        subtotal: netSubtotal,
        deliveryServiceId: delivery.id,
      })
      .then((res) => applyAvailabilitySnapshot(res))
      .catch(() => applyAvailabilitySnapshot(null));

    if (!latestMethods.length || !latestMethods.includes(paymentMethod)) {
      setError(
        latestMethods.length === 0
          ? c(
              "All checkout payment methods are currently unavailable. Your bag remains safely preserved.",
              "جميع وسائل الدفع غير متاحة حالياً. تم حفظ محتويات حقيبتك بأمان.",
            )
          : c(
              "Your selected payment method is no longer available. Please choose another active method below.",
              "وسيلة الدفع المختارة لم تعد متاحة. يرجى اختيار وسيلة دفع أخرى متاحة أدناه.",
            ),
      );
      return;
    }

    setLoading(true);

    try {
      const requestedLoyaltyCredits = applyCredits && isLoggedIn
        ? Math.min(subtotal, maxAvailableCredits)
        : 0;
      if (saveToProfile && isEnteringNewAddress && cleanName && cleanAddress) {
        saveAddress({
          fullName: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          country: form.country,
          city: cleanCity,
          stateOrEmirate: form.stateOrEmirate,
          addressLine1: cleanAddress,
          label: form.country === "AE" ? `${cleanCity || "Dubai"} Residence` : "UAE Delivery",
          isDefault: savedAddresses.length === 0,
        });
      }

      if (!isLoggedIn && createAccountOnCheckout && cleanEmail) {
        if (!/^(?=.*[A-Z])(?=.*\d).{8,}$/.test(newPassword)) {
          throw new Error(c(
            "Choose a password with at least 8 characters, one uppercase letter, and one number.",
            "يرجى اختيار كلمة مرور من ٨ أحرف على الأقل تتضمن حرفاً كبيراً ورقماً.",
          ));
        }
        await signup({
          name: cleanName || "Private Client",
          email: cleanEmail,
          phone: cleanPhone,
          password: newPassword,
        });
      }

      const signature = JSON.stringify(
        items.map((item) => ({ id: item.variantId, quantity: item.quantity })),
      );
      let attemptId = "";
      try {
        const storedAttempt = sessionStorage.getItem("muschio_checkout_attempt");
        if (storedAttempt) {
          const parsedAttempt = JSON.parse(storedAttempt);
          if (parsedAttempt?.signature === signature && typeof parsedAttempt.id === "string") {
            attemptId = parsedAttempt.id;
          }
        }
        if (!attemptId) {
          attemptId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          sessionStorage.setItem(
            "muschio_checkout_attempt",
            JSON.stringify({ signature, id: attemptId }),
          );
        }
      } catch {
        attemptId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      const sessionScope =
        user?.id ||
        (typeof window !== "undefined" ? localStorage.getItem("muschio_session_token") : null) ||
        "guest";
      const digest = sha256(
        new TextEncoder().encode(
          JSON.stringify({
            signature,
            form,
            deliveryId: delivery.id,
            paymentMethod,
            couponCode: appliedPromo?.code || null,
            loyaltyCredits: requestedLoyaltyCredits,
            customerId: sessionScope,
            attemptId,
          }),
        ),
      );
      const fingerprint = Array.from(digest)
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      const idempotencyKey = `chk-${fingerprint.slice(0, 32)}`;
      const saved = localStorage.getItem("muschio_pending_order");
      let order = null;
      let trackingToken: string | undefined;

      if (saved) {
        try {
          const pending = JSON.parse(saved);
          const pendingToken = typeof pending.trackingToken === "string" ? pending.trackingToken : undefined;
          if (
            pending.fingerprint === fingerprint &&
            typeof pending.orderNumber === "string"
          ) {
            trackingToken = pendingToken;
            order = await muschioApi.getOrder(pending.orderNumber, { token: trackingToken });
            if (order && !["PENDING", "PAYMENT_PENDING"].includes(order.status)) {
              throw new Error("Existing order cannot accept payment");
            }
          } else if (typeof pending.orderNumber === "string") {
            // Customer changed payment method, address, coupon, or items after returning from Stripe:
            // cancel the prior PAYMENT_PENDING order so its inventory and loyalty holds are released cleanly.
            const staleOrder = await muschioApi.getOrder(pending.orderNumber, { token: pendingToken }).catch(() => null);
            if (staleOrder && staleOrder.status === "PAYMENT_PENDING") {
              await muschioApi
                .cancelOrder({
                  orderNumber: staleOrder.orderNumber,
                  reason: "Replaced by updated checkout details",
                  token: pendingToken,
                })
                .catch(() => null);
            }
            localStorage.removeItem("muschio_pending_order");
            setPendingOrder(null);
          }
        } catch {
          order = null;
        }
      }

      if (!order) {
        const prepareServerCart = () => prepareCheckoutCart(
          items,
          muschioApi,
          c(
            "Your bag could not be synchronized for checkout. Please refresh and try again.",
            "تعذر مزامنة حقيبة التسوق لإتمام الطلب. يرجى تحديث الصفحة والمحاولة مرة أخرى.",
          ),
        );

        const checkoutPayload = {
          cartId: await prepareServerCart(),
          shippingAddress: {
            ...form,
            fullName: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            addressLine1: cleanAddress,
            city: cleanCity,
          },
          deliveryServiceId: delivery.id,
          paymentMethod: paymentMethod,
          currency: "AED" as const,
          customerId: user?.id,
          saveAddressToProfile: saveToProfile && isEnteringNewAddress,
          loyaltyCreditsRedeemed: requestedLoyaltyCredits,
          couponCode: appliedPromo?.code || undefined,
          idempotencyKey,
        };

        let result;
        try {
          result = await muschioApi.submitCheckout(checkoutPayload);
        } catch (checkoutError: any) {
          if (checkoutError?.code !== "EMPTY_CART") throw checkoutError;
          // A cart sync or session change can invalidate the cart between the
          // final read and checkout. Rebuild it once under the current session.
          result = await muschioApi.submitCheckout({
            ...checkoutPayload,
            cartId: await prepareServerCart(),
          });
        }

        if (!result) {
          setError(
            c(
              "Order creation could not be completed. Your bag is saved; please try again.",
              "تعذر إتمام إنشاء الطلب. حقيبتك محفوظة، يرجى المحاولة مرة أخرى.",
            ),
          );
          return;
        }

        const parsed = StorefrontOrderSchema.safeParse(result);
        if (!parsed.success) {
          console.warn("Checkout returned an invalid order response", parsed.error.flatten());
          setError(
            c(
              "We could not verify your order. Your bag is unchanged; please try again.",
              "تعذر التحقق من طلبك. لم تتغير حقيبتك، يرجى المحاولة مرة أخرى.",
            ),
          );
          return;
        }
        order = parsed.data;
        trackingToken = order.trackingToken;
        if (order.orderAccessToken) {
          saveOrderAccessToken(order.orderNumber, order.orderAccessToken);
        }

        localStorage.setItem(
          "muschio_pending_order",
          JSON.stringify({
            orderNumber: order.orderNumber,
            contactEmail: cleanEmail,
            fingerprint,
            signature,
            trackingToken,
          }),
        );
      }

      if (order.orderAccessToken) {
        saveOrderAccessToken(order.orderNumber, order.orderAccessToken);
      }

      const origin = window.location.origin;
      const confirmationUrl = `${origin}/${locale}/order-confirmation/${encodeURIComponent(order.orderNumber)}`;

      const persistOrderLocally = (orderNum: string, ord?: any) => {
        try {
          localStorage.setItem("muschio_last_order", orderNum);
          const raw = localStorage.getItem("muschio_recent_orders");
          const existing = raw ? JSON.parse(raw) : [];
          const entry = {
            id: ord?.id || `ord_${Date.now()}`,
            orderNumber: orderNum,
            createdAt: new Date().toISOString(),
            totalAmount: ord?.totalAmount ? Number(ord.totalAmount) : estimatedTotal,
            currency: "AED",
            status: ord?.status || "PENDING",
            items: items.map((i) => ({
              id: i.id || i.variantId,
              title: i.title,
              titleAr: i.titleAr,
              brand: i.brand,
              volume: i.volume || i.sizeLabel,
              price: i.price,
              quantity: i.quantity,
              image: i.image,
            })),
          };
          const updated = [entry, ...existing.filter((x: any) => x.orderNumber !== orderNum)].slice(0, 10);
          localStorage.setItem("muschio_recent_orders", JSON.stringify(updated));
        } catch {
          // ignore
        }
      };

      persistOrderLocally(order.orderNumber, order);
      try {
        localStorage.setItem("muschio_last_order_email", cleanEmail);
      } catch {
        // ignore storage restrictions
      }

      // 1. VIP Cash on Delivery (Available in UAE with Courier Inspection)
      if (paymentMethod === "CASH_ON_DELIVERY") {
        clearCart();
        localStorage.removeItem("muschio_pending_order");
        try {
          sessionStorage.removeItem("muschio_checkout_attempt");
        } catch { }
        window.location.assign(confirmationUrl);
        return;
      }

      // 2. Stripe Checkout (Credit/Debit Card, Apple Pay, Google Pay)
      try {
        const session = await muschioApi.initiatePaymentSession(
          {
            orderId: order.id,
            amount: Number(order.totalAmount),
            currency: "AED",
            method: paymentMethod,
            returnUrl: `${origin}/${locale}/order-confirmation/${encodeURIComponent(order.orderNumber)}?session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${origin}/${locale}/checkout?cancelled=true&order=${encodeURIComponent(order.orderNumber)}`,
            customerEmail: cleanEmail,
            customerPhone: cleanPhone,
          },
          order.orderNumber,
        );

        if (session && session.redirectUrl) {
          // Keep shopping bag in local storage in case user backs out, then redirect to Stripe
          window.location.assign(session.redirectUrl);
          return;
        }

        throw new Error("Unable to establish secure card session with Stripe");
      } catch (payErr: any) {
        if (payErr?.code === "ORDER_ALREADY_PAID") {
          clearCart();
          localStorage.removeItem("muschio_pending_order");
          try {
            sessionStorage.removeItem("muschio_checkout_attempt");
          } catch { }
          window.location.assign(confirmationUrl);
          return;
        }
        console.warn("Stripe Checkout initiation error:", payErr);
        setError(
          payErr?.code || payErr?.message
            ? toCustomerPaymentError({
                code: payErr?.code,
                message: payErr?.message,
                locale,
              })
            : c(
                "Secure card checkout could not be initiated. Your bag is saved. Please select Cash on Delivery or contact VIP concierge.",
                "تعذر الاتصال ببوابة الدفع بالبطاقة. حقيبتك محفوظة بالكامل. يرجى اختيار الدفع عند الاستلام أو التواصل مع خدمة العملاء.",
              ),
        );
        setLoading(false);
        return;
      }
    } catch (err: any) {
      console.warn("Checkout submission failed:", err);
      const rawDetail = typeof err?.message === "string" && err.message.trim() ? err.message.trim() : "";
      const safeDetail =
        rawDetail && !isInternalPaymentErrorText(rawDetail)
          ? rawDetail
          : rawDetail
            ? toCustomerPaymentError({ code: err?.code, message: rawDetail, locale })
            : "";
      setError(
        safeDetail ||
          c(
            "Checkout could not be completed. Your bag is saved. Please verify your details or select Cash on Delivery.",
            "تعذر إتمام الطلب. حقيبتك محفوظة. يرجى التحقق من بياناتك أو اختيار الدفع عند الاستلام.",
          ),
      );
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16 text-center space-y-6">
        <h1 className="font-serif text-3xl sm:text-4xl text-luxury-text">
          {c("Your shopping bag is empty", "حقيبتك فارغة")}
        </h1>
        <p className="text-xs text-luxury-muted max-w-sm mx-auto">
          {c(
            "Explore our olfactory vault to acquire rare extraits de parfum or build a discovery set.",
            "استكشف خزانة عطورنا لاقتناء أندر خلاصات العطور أو تصميم صندوق عينات استكشافية.",
          )}
        </p>
        <Link className="editorial-button inline-flex text-xs" href="/shop">
          {c("Explore Fragrance Vault", "استكشف خزانة العطور")}
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 py-4 sm:py-10 pb-44 sm:pb-32">
      {/* Checkout Minimal Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 sm:pb-6 mb-4 sm:mb-8 border-b border-luxury-border gap-2">
        <div>
          <span className="eyebrow text-accent block text-[10px] sm:text-xs tracking-[0.18em]">
            {c("HAUTE PARFUMERIE · 100% AUTHENTIC & SECURE", "دار العطور الراقية · إتمام الطلب الآمن")}
          </span>
          <h1 className="font-serif text-2xl sm:text-4xl text-luxury-text font-normal mt-0.5">
            {c("Checkout & Payment", "إتمام الشراء والدفع")}
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-luxury-muted">
          <Link href="/cart" className="hover:text-luxury-text underline">
            {c("← Return to Bag", "← العودة إلى الحقيبة")}
          </Link>
        </div>
      </div>

      {/* Pending / Cancelled Payment Session Notice (covers both ?cancelled=true and browser Back button) */}
      {(isCancelled || pendingOrder) && (
        <div className="mb-6 p-4 rounded-sm bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck size={16} className="shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">
                {pendingOrder
                  ? c(
                      `Payment Pending for Order ${pendingOrder.orderNumber}`,
                      `في انتظار إتمام الدفع للطلب ${pendingOrder.orderNumber}`,
                    )
                  : c("Previous Payment Session Cancelled", "تم إلغاء جلسة الدفع السابقة")}
              </p>
              <p className="text-[11px] mt-0.5 opacity-90 leading-relaxed">
                {pendingOrder
                  ? c(
                      "Your payment was not completed and your items are currently reserved. Resume payment now, or cancel this pending order to edit your bag or switch to Cash on Delivery.",
                      "لم تكتمل عملية الدفع، ولا تزال منتجاتك محجوزة لك. يمكنك استئناف الدفع الآن، أو إلغاء الطلب المعلق لتعديل حقيبتك أو التحويل إلى الدفع عند الاستلام.",
                    )
                  : c(
                      "Your bag and selections remain safely preserved. You can complete your transaction with another card, Apple Pay, or choose VIP Cash on Delivery.",
                      "تم الحفاظ على محتويات حقيبتك واختياراتك بأمان. يمكنك إتمام الشراء باستخدام بطاقة أخرى، أو Apple Pay، أو اختيار الدفع عند الاستلام.",
                    )}
              </p>
            </div>
          </div>
          {pendingOrder && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {pendingOrder.orderId && (
                <button
                  type="button"
                  onClick={() => void handleResumePendingPayment()}
                  disabled={resumingPending || cancellingPending}
                  className="px-3.5 py-2 rounded-sm bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium transition-colors disabled:opacity-50"
                >
                  {resumingPending
                    ? c("Opening Payment...", "جاري فتح الدفع...")
                    : c("Resume Payment", "استئناف الدفع")}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCancelPendingOrder()}
                disabled={cancellingPending || resumingPending}
                className="px-3.5 py-2 rounded-sm border border-amber-600/40 hover:bg-amber-500/10 text-[11px] font-medium transition-colors disabled:opacity-50"
              >
                {cancellingPending
                  ? c("Cancelling...", "جاري الإلغاء...")
                  : c("Cancel & Edit Order", "إلغاء وتعديل الطلب")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* EXPRESS 1-TAP CHECKOUT (Apple Pay on Safari/iOS, Google Pay on Chrome/Android/Desktop) */}
      {paymentAvailability.loaded && ((walletSupport.applePay && applePayAvailable) || (walletSupport.googlePay && googlePayAvailable)) && (
        <div className="mb-6 sm:mb-8 p-4 sm:p-5 border border-luxury-border bg-luxury-surface rounded-sm shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-sans uppercase tracking-[0.18em] text-accent font-medium">
              {c("Express 1-Tap Checkout", "الدفع الفوري بنقرة واحدة")}
            </span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-1">
              <ShieldCheck size={12} />
              {c("Instant & Encrypted", "مشفر ومضمون 100%")}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 ${
              walletSupport.applePay && walletSupport.googlePay ? "sm:grid-cols-2" : ""
            } gap-3`}
          >
            {/* Apple Pay Button (Safari / iOS only) */}
            {walletSupport.applePay && (
              <button
                type="button"
                onClick={() => handleExpressCheckout("APPLE_PAY")}
                className="w-full h-12 bg-black hover:bg-neutral-900 text-white rounded-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99] shadow-sm font-medium border border-black dark:border-neutral-700 cursor-pointer"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 170 170">
                  <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.58-7.7-11.64-13.98-5.35-8.27-9.52-17.58-12.51-27.93-2.99-10.35-4.49-20.5-4.49-30.46 0-14.63 3.6-26.78 10.8-36.46 7.2-9.68 16.32-14.61 27.36-14.78 4.7 0 9.77 1.25 15.22 3.75 5.45 2.5 9.38 3.84 11.78 4.02 2.01-.2 5.86-1.54 11.55-4.02 5.69-2.48 10.45-3.67 14.28-3.57 10.34.42 18.77 4.12 25.29 11.11 6.52 6.99 10.66 15.42 12.42 25.3-9.28 5.6-13.82 13.35-13.62 23.25.2 9.49 4.14 17.29 11.82 23.41 4.3 3.49 9.17 5.76 14.61 6.81-1.63 5.46-3.71 11.11-6.24 16.96zM119.22 31.81c0-7.39 2.65-14.16 7.95-20.31 5.3-6.15 11.77-10.27 19.41-12.36 1.04 7.42-.82 14.23-5.58 20.43-4.76 6.2-11.14 10.28-19.14 12.24-.76-.71-1.64-1.25-2.64-1.62-1.01-.38-2.01-.58-3.01-.61z" />
                </svg>
                <span className="text-sm font-sans tracking-wide">Pay</span>
              </button>
            )}

            {/* Google Pay Button (Non-Safari / Chrome / Android) */}
            {walletSupport.googlePay && (
              <button
                type="button"
                onClick={() => handleExpressCheckout("GOOGLE_PAY")}
                className="w-full h-12 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800 rounded-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99] shadow-sm font-medium cursor-pointer"
              >
                <span className="font-bold text-base text-blue-600">G</span>
                <span className="text-sm font-sans tracking-wide">Pay</span>
              </button>
            )}
          </div>

          <div className="relative my-4 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-luxury-border"></div>
            </div>
            <span className="relative px-3 bg-luxury-surface text-[10px] uppercase font-sans tracking-[0.2em] text-luxury-muted">
              {c("OR CONTINUE WITH STANDARD ORDER DETAILS", "أو تابع إدخال بيانات التوصيل أدناه")}
            </span>
          </div>
        </div>
      )}

      {/* MOBILE ACCORDION: Order Summary (Visible only on <lg screens) */}
      <div className="lg:hidden mb-5 border border-luxury-border bg-luxury-surface rounded-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen(!mobileSummaryOpen)}
          className="w-full px-4 py-3.5 flex items-center justify-between bg-luxury-surface hover:bg-luxury-surface2 transition-colors text-xs"
        >
          <div className="flex items-center gap-2 text-luxury-text font-medium">
            <ShoppingBag size={15} className="text-accent" />
            <span>
              {mobileSummaryOpen
                ? c("Hide Order Summary", "إخفاء تفاصيل الطلب")
                : c(`Show Order Summary (${items.length} items)`, `عرض تفاصيل الطلب (${items.length} عطور)`)}
            </span>
            {mobileSummaryOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          <div className="font-mono font-semibold text-luxury-text text-sm">
            AED {estimatedTotal.toLocaleString()}
          </div>
        </button>

        {mobileSummaryOpen && (
          <div className="p-4 border-t border-luxury-border bg-luxury-surface2 space-y-4">
            {/* Items list */}
            <div className="divide-y divide-luxury-border max-h-60 overflow-y-auto">
              {items.map((item) => (
                <div key={item.id} className="flex items-center gap-3 py-2.5">
                  <div className="relative w-12 h-14 bg-white border border-luxury-border rounded-sm overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={item.title}
                        fill
                        className="object-contain p-1"
                        sizes="48px"
                      />
                    ) : (
                      <Sparkles size={14} className="text-accent/40" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-sans uppercase tracking-wider text-accent truncate block">
                      {item.brand}
                    </span>
                    <p className="font-serif text-xs text-luxury-text truncate">
                      {ar ? item.titleAr : item.title}
                    </p>
                    <p className="text-[10px] text-luxury-muted font-mono">
                      {item.volume || item.sizeLabel} × {item.quantity}
                    </p>
                  </div>
                  <div className="font-mono text-xs font-semibold text-luxury-text text-end">
                    AED {(item.price * item.quantity).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>

            {/* Calculations breakdown */}
            <div className="pt-3 border-t border-luxury-border space-y-2 text-xs text-luxury-muted">
              <div className="flex justify-between">
                <span>{c("Subtotal", "المجموع الفرعي")}</span>
                <span className="font-mono text-luxury-text">AED {subtotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>{c("White-Glove UAE Courier", "الشحن السريع المبرد")}</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                  {effectiveShipping === 0 ? c("Free", "مجاني") : `AED ${effectiveShipping}`}
                </span>
              </div>
              {codServiceCharge > 0 && (
              <div className="flex justify-between items-center">
                <span>{c("Cash on Delivery Fee", "رسوم الدفع عند الاستلام")}</span>
                <PriceDisplay price={codServiceCharge} locale={locale} size="sm" />
              </div>
            )}

            {activeLoyaltyDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span>{c("Olfactory Loyalty Credit", "خصم رصيد الولاء")}</span>
                  <span className="font-mono">-AED {activeLoyaltyDiscount}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-luxury-border text-sm font-semibold text-luxury-text">
                <span>{c("Total Due", "المجموع النهائي")}</span>
                <span className="font-mono">AED {estimatedTotal.toLocaleString()}</span>
              </div>
              <p className="text-[10px] text-luxury-muted leading-tight font-mono">
                {c(
                  `Includes 5% UAE VAT (AED ${(estimatedTotal - estimatedTotal / 1.05).toFixed(2)})`,
                  `شامل 5% ضريبة القيمة المضافة (${(estimatedTotal - estimatedTotal / 1.05).toFixed(2)} د.إ)`
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* MAIN CHECKOUT FORM GRID */}
      <form id="checkout-form-section" onSubmit={submit} className="grid lg:grid-cols-12 gap-6 lg:gap-10 items-start">
        {/* LEFT COLUMN: Customer, Shipping, Delivery, Payment (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: Identification & Address Destination */}
          <section className="delivery-panel space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-luxury-border">
              <div className="flex items-center gap-2.5">
                <MapPin size={18} className="text-luxury-text" />
                <h2 className="font-serif text-lg sm:text-xl text-luxury-text font-normal m-0 p-0">
                  {c("1. Delivery Destination", "١. وجهة التوصيل الفاخر")}
                </h2>
              </div>
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsEnteringNewAddress(!isEnteringNewAddress)}
                  className="text-xs font-sans text-accent hover:underline flex items-center gap-1 font-medium"
                >
                  {isEnteringNewAddress ? (
                    <>
                      <MapPin size={13} />
                      <span>{c("Use Saved Address", "العناوين المحفوظة")}</span>
                    </>
                  ) : (
                    <>
                      <Plus size={13} />
                      <span>{c("Add New Address", "عنوان جديد")}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Guest vs Login Selector */}
            {!isLoggedIn ? (
              <div className="border border-luxury-border bg-luxury-surface rounded-sm overflow-hidden mb-4">
                <div className="grid grid-cols-2 text-center text-xs font-sans font-medium">
                  <button
                    type="button"
                    onClick={() => setCheckoutMode("GUEST")}
                    className={`py-3 px-3 transition-colors ${
                      checkoutMode === "GUEST"
                        ? "bg-luxury-text text-luxury-canvas font-semibold"
                        : "bg-luxury-surface2 text-luxury-muted hover:text-luxury-text"
                    }`}
                  >
                    {c("Guest Checkout", "متابعة كضيف")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutMode("LOGIN")}
                    className={`py-3 px-3 flex items-center justify-center gap-1.5 transition-colors ${
                      checkoutMode === "LOGIN"
                        ? "bg-luxury-text text-luxury-canvas font-semibold"
                        : "bg-luxury-surface2 text-luxury-muted hover:text-luxury-text"
                    }`}
                  >
                    <Crown size={13} className="text-accent" />
                    <span>{c("Sign In (5% Rewards)", "تسجيل الدخول")}</span>
                  </button>
                </div>

                {checkoutMode === "LOGIN" && (
                  <div className="p-4 sm:p-5 bg-luxury-surface border-t border-luxury-border space-y-3">
                    <p className="text-xs text-luxury-muted">
                      {c(
                        "Sign in to automatically apply your saved UAE addresses and earn 5% loyalty credit.",
                        "سجل الدخول لاستخدام عناوينك المحفوظة في الإمارات وكسب 5% رصيد ولاء.",
                      )}
                    </p>
                    <div className="space-y-3">
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="client@muschio.ae"
                        className="w-full h-11 px-3 text-base sm:text-xs rounded-sm border border-luxury-border bg-luxury-surface focus:border-luxury-text focus:outline-none"
                      />
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-11 px-3 text-base sm:text-xs rounded-sm border border-luxury-border bg-luxury-surface focus:border-luxury-text focus:outline-none"
                      />
                      {loginError && <p className="text-xs text-red-600">{loginError}</p>}
                      <button
                        type="button"
                        onClick={handleInlineLogin}
                        disabled={loginLoading}
                        className="editorial-button text-xs py-2.5 px-4"
                      >
                        {loginLoading ? c("Verifying…", "جارٍ التحقق…") : c("Sign In & Continue", "تسجيل الدخول")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Logged In VIP Banner */
              <div className="p-3.5 bg-accent/[0.04] border border-accent/30 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
                    <Crown size={15} />
                  </div>
                  <div>
                    <span className="font-serif text-sm font-medium text-luxury-text block">
                      {user?.name}
                    </span>
                    <span className="text-[11px] text-luxury-muted block">
                      {user?.email} · {c("Rewards Balance:", "رصيد المكافآت:")} <strong>AED {user?.loyaltyCreditsAed}</strong>
                    </span>
                  </div>
                </div>
                {maxAvailableCredits > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer text-xs bg-luxury-surface px-2.5 py-1.5 border border-luxury-border rounded-sm">
                    <input
                      type="checkbox"
                      checked={applyCredits}
                      onChange={(e) => setApplyCredits(e.target.checked)}
                      className="accent-black dark:accent-white"
                    />
                    <span>{c(`Redeem AED ${maxAvailableCredits}`, `خصم ${maxAvailableCredits} د.إ`)}</span>
                  </label>
                )}
              </div>
            )}

            {/* Saved Address Cards */}
            {savedAddresses.length > 0 && !isEnteringNewAddress && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => {
                  const isSelected = selectedAddressId === addr.id;
                  return (
                    <div
                      key={addr.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedAddressId(addr.id);
                        setForm((prev) => ({
                          ...prev,
                          fullName: addr.fullName,
                          phone: addr.phone,
                          email: user?.email || addr.email || prev.email,
                          addressLine1: addr.addressLine1,
                          city: addr.city,
                          stateOrEmirate: addr.stateOrEmirate,
                          country: "AE" as const,
                        }));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setSelectedAddressId(addr.id);
                        }
                      }}
                      className={`text-start p-3.5 border transition-all rounded-sm flex flex-col justify-between cursor-pointer relative group ${
                        isSelected
                          ? "border-luxury-text bg-luxury-surface2 shadow-sm"
                          : "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold text-xs text-luxury-text truncate">
                            {addr.label || addr.fullName}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isSelected && (
                              <span className="w-4 h-4 rounded-full bg-luxury-text text-luxury-canvas flex items-center justify-center text-[9px]">
                                ✓
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteAddress(addr.id);
                                if (selectedAddressId === addr.id) {
                                  const remaining = savedAddresses.filter((a) => a.id !== addr.id);
                                  if (remaining.length > 0 && remaining[0]) {
                                    setSelectedAddressId(remaining[0].id);
                                  } else {
                                    setSelectedAddressId(null);
                                    setIsEnteringNewAddress(true);
                                  }
                                }
                              }}
                              title={c("Remove address", "حذف العنوان")}
                              aria-label="Delete address"
                              className="text-luxury-muted hover:text-rose-600 transition-colors p-1 rounded hover:bg-black/5"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-luxury-muted truncate">
                          {addr.fullName} · {addr.phone}
                        </p>
                        <p className="text-xs text-luxury-text mt-1 leading-snug line-clamp-2">
                          {addr.addressLine1}, {addr.city}, {addr.country}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Manual Form Inputs */}
            {(isEnteringNewAddress || savedAddresses.length === 0) && (
              <div className="space-y-4 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {fields.map(([key, label, type, autocomplete]) => (
                    <div
                      key={key}
                      className={key === "addressLine1" ? "sm:col-span-2" : ""}
                    >
                      <label htmlFor={key} className="block text-xs font-medium text-luxury-text mb-1">
                        {label}
                      </label>
                      <input
                        id={key}
                        type={type}
                        autoComplete={autocomplete}
                        required
                        minLength={key === "phone" ? 8 : 2}
                        value={form[key]}
                        onChange={(event) =>
                          setForm({ ...form, [key]: event.target.value })
                        }
                        className="w-full h-11 sm:h-10 px-3 text-base sm:text-xs rounded-sm border border-luxury-border bg-luxury-surface text-luxury-text focus:border-luxury-text focus:outline-none transition-colors"
                      />
                    </div>
                  ))}

                  {/* Destination Country (UAE Default) */}
                  <div className="sm:col-span-2">
                    <label htmlFor="country" className="block text-xs font-medium text-luxury-text mb-1">
                      {c("Destination Country", "دولة التوصيل")}
                    </label>
                    <select
                      id="country"
                      autoComplete="country"
                      value={form.country}
                      onChange={() => {
                        setForm({ ...form, country: "AE" as const });
                        selectDelivery();
                      }}
                      className="w-full h-11 sm:h-10 px-3 text-base sm:text-xs rounded-sm border border-luxury-border bg-luxury-surface text-luxury-text focus:border-luxury-text focus:outline-none transition-colors"
                    >
                      {[
                        ["AE", c("United Arab Emirates (UAE)", "الإمارات العربية المتحدة")],
                      ].map(([value, name]) => (
                        <option value={value} key={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Save Address & Privilege Toggles */}
                <div className="pt-2 border-t border-luxury-border space-y-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs text-luxury-text">
                    <input
                      type="checkbox"
                      checked={saveToProfile}
                      onChange={(e) => setSaveToProfile(e.target.checked)}
                      className="accent-black dark:accent-white"
                    />
                    <span>
                      {c(
                        "Save this address to my Muschio Client Profile for future orders",
                        "احفظ هذا العنوان في ملفي لتسهيل الطلبات المستقبلية",
                      )}
                    </span>
                  </label>

                  {!isLoggedIn && (
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs text-accent">
                      <input
                        type="checkbox"
                        checked={createAccountOnCheckout}
                        onChange={(e) => setCreateAccountOnCheckout(e.target.checked)}
                        className="accent-black dark:accent-white"
                      />
                      <span>
                        {c(
                          `Activate Muschio Privilege membership & earn AED ${earnedCredits} in loyalty rewards`,
                          `انضم لعضوية مسكيو واكسب ${earnedCredits} د.إ كرصيد ولاء عطري مع هذا الطلب`,
                        )}
                      </span>
                    </label>
                  )}

                  {!isLoggedIn && createAccountOnCheckout && (
                    <div className="p-3 bg-luxury-surface2 border border-luxury-border rounded-sm mt-2">
                      <label className="block text-xs text-luxury-text font-medium mb-1">
                        {c("Choose a password for your account", "اختر كلمة مرور لحسابك")}
                      </label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full h-10 px-3 text-base sm:text-xs rounded-sm border border-luxury-border bg-luxury-surface text-luxury-text focus:border-luxury-text focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* STEP 2: Delivery Courier Selector */}
          <DeliveryPanel
            country={form.country}
            subtotal={subtotal}
            locale={locale}
            onSelect={selectDelivery}
          />

          {/* STEP 3: Payment Gateway Selector */}
          <section className="delivery-panel space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-luxury-border">
              <div className="flex items-center gap-2.5">
                <CreditCard size={18} className="text-luxury-text" />
                <h2 className="font-serif text-lg sm:text-xl text-luxury-text font-normal m-0 p-0">
                  {c("3. Payment Method", "٣. طريقة الدفع الآمن")}
                </h2>
              </div>
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400">
                <Lock size={12} />
                <span>{c("256-Bit SSL", "تشفير مصرفي آمن")}</span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {paymentAvailability.loaded && paymentAvailability.allDisabled && (
                <div
                  data-testid="all-payments-unavailable-notice"
                  className="p-4 rounded-sm bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs leading-relaxed"
                >
                  <p className="font-semibold">
                    {c(
                      "Checkout Payments Temporarily Suspended",
                      "بوابة إتمام الدفع متوقفة مؤقتاً",
                    )}
                  </p>
                  <p className="mt-1 text-[11px] opacity-90">
                    {ar
                      ? paymentAvailability.suspendCheckoutReasonAr ||
                        "جميع وسائل الدفع متوقفة حالياً. تبقى حقيبتك ومنتجاتك محفوظة بأمان حتى استئناف الدفع."
                      : paymentAvailability.suspendCheckoutReasonEn ||
                        "All payment methods are currently unavailable. Your shopping bag and selections remain saved while checkout is paused."}
                  </p>
                </div>
              )}

              {paymentAvailability.loaded && !cardPaymentsAvailable && (
                <div
                  data-testid="stripe-unavailable-notice"
                  className="p-3.5 rounded-sm bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs leading-relaxed"
                >
                  <p className="font-semibold">
                    {c(
                      "Online Card & Wallet Payments Temporarily Unavailable",
                      "الدفع الإلكتروني بالبطاقة والمحافظ الرقمية غير متاح حالياً",
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    {codAvailable
                      ? c(
                          "Our Stripe card gateway is awaiting activation or paused. No card charge or pending card order will be created. Please select Cash on Delivery below to place your order safely.",
                          "بوابة الدفع الإلكتروني متوقفة مؤقتاً. لن يتم خصم أي مبلغ أو حجز طلب بطاقة معلق. يرجى اختيار الدفع عند الاستلام أدناه لإتمام طلبك بأمان.",
                        )
                      : c(
                          "Online card payments are currently unavailable.",
                          "الدفع بالبطاقة الإلكترونية غير متاح حالياً.",
                        )}
                  </p>
                </div>
              )}

              {/* Option A: Credit / Debit Card */}
              <div
                style={{ order: paymentAvailability.methodConfigs?.CREDIT_CARD?.sortOrder ?? 1 }}
                onClick={() => {
                  if (cardPaymentsAvailable) setPaymentMethod("CREDIT_CARD");
                }}
                aria-disabled={!cardPaymentsAvailable}
                className={`p-3.5 sm:p-4 border rounded-sm transition-all ${
                  !cardPaymentsAvailable
                    ? "border-luxury-border/60 bg-luxury-surface/50 opacity-60 cursor-not-allowed"
                    : paymentMethod === "CREDIT_CARD"
                      ? "border-luxury-text bg-luxury-surface2 shadow-sm cursor-pointer"
                      : "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold cursor-pointer"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethodRadio"
                    value="CREDIT_CARD"
                    disabled={!cardPaymentsAvailable}
                    checked={paymentMethod === "CREDIT_CARD"}
                    onChange={() => {
                      if (cardPaymentsAvailable) setPaymentMethod("CREDIT_CARD");
                    }}
                    className="mt-1 accent-black dark:accent-white shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-luxury-text">
                        {ar
                          ? paymentAvailability.methodConfigs?.CREDIT_CARD?.labelAr || "البطاقة الائتمانية"
                          : paymentAvailability.methodConfigs?.CREDIT_CARD?.labelEn || "Credit / Debit Card"}
                      </span>
                      <div className="flex items-center gap-1.5 opacity-75">
                        {!cardPaymentsAvailable ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded">
                            {c("Unavailable", "غير متاح حالياً")}
                          </span>
                        ) : (
                          <>
                            <span className="text-[10px] font-mono px-1 py-0.2 bg-neutral-200/60 dark:bg-neutral-800 rounded">VISA</span>
                            <span className="text-[10px] font-mono px-1 py-0.2 bg-neutral-200/60 dark:bg-neutral-800 rounded">MC</span>
                            <span className="text-[10px] font-mono px-1 py-0.2 bg-neutral-200/60 dark:bg-neutral-800 rounded">AMEX</span>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-luxury-muted mt-0.5">
                      {cardPaymentsAvailable
                        ? c(
                            "Visa, Mastercard, American Express with 3D-Secure bank verification",
                            "فيزا، ماستركارد، أمريكان إكسبريس مع حماية مصرفية معتمدة",
                          )
                        : c(
                            "Card checkout is currently disabled until payment gateway activation.",
                            "الدفع بالبطاقة متوقف مؤقتاً لحين تفعيل بوابة الدفع.",
                          )}
                    </p>
                  </div>
                </div>

                {cardPaymentsAvailable && paymentMethod === "CREDIT_CARD" && (
                  <div className="mt-3 pt-3 border-t border-luxury-border space-y-2.5">
                    <div className="p-3 bg-neutral-900/5 dark:bg-white/5 border border-luxury-border/60 rounded-sm space-y-2.5">
                      <p className="text-[11px] text-luxury-muted leading-relaxed">
                        {c(
                          "When you proceed, you will be securely redirected to the official Stripe payment gateway to complete your card transaction with 3D Secure bank OTP verification and 256-bit encryption.",
                          "عند المتابعة، سيتم توجيهك بأمان إلى بوابة Stripe الرسمية لإتمام الدفع ببطاقتك مع التحقق المصرفي المعتمد (OTP) وحماية مشفرة 256-بت.",
                        )}
                      </p>
                      <div className="pt-2 border-t border-luxury-border/40 text-[10px] text-luxury-muted flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck size={13} />
                          {c("Zero Card Data Stored on Server", "لا يتم حفظ أي بيانات مصرفية على الخادم")}
                        </span>
                        <span className="font-mono opacity-75">3D Secure 2.0 · PCI-DSS</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Option B: Apple Pay (Safari / iOS only when online payments active) */}
              {walletSupport.applePay && applePayAvailable && (
                <div
                  style={{ order: paymentAvailability.methodConfigs?.APPLE_PAY?.sortOrder ?? 2 }}
                  onClick={() => setPaymentMethod("APPLE_PAY")}
                  className={`p-3.5 sm:p-4 border rounded-sm cursor-pointer transition-all ${
                    paymentMethod === "APPLE_PAY"
                      ? "border-luxury-text bg-luxury-surface2 shadow-sm"
                      : "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="paymentMethodRadio"
                      value="APPLE_PAY"
                      checked={paymentMethod === "APPLE_PAY"}
                      onChange={() => setPaymentMethod("APPLE_PAY")}
                      className="mt-1 accent-black dark:accent-white shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-luxury-text flex items-center gap-1.5">
                          <svg className="w-4 h-4 fill-current inline-block" viewBox="0 0 170 170">
                            <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.58-7.7-11.64-13.98-5.35-8.27-9.52-17.58-12.51-27.93-2.99-10.35-4.49-20.5-4.49-30.46 0-14.63 3.6-26.78 10.8-36.46 7.2-9.68 16.32-14.61 27.36-14.78 4.7 0 9.77 1.25 15.22 3.75 5.45 2.5 9.38 3.84 11.78 4.02 2.01-.2 5.86-1.54 11.55-4.02 5.69-2.48 10.45-3.67 14.28-3.57 10.34.42 18.77 4.12 25.29 11.11 6.52 6.99 10.66 15.42 12.42 25.3-9.28 5.6-13.82 13.35-13.62 23.25.2 9.49 4.14 17.29 11.82 23.41 4.3 3.49 9.17 5.76 14.61 6.81-1.63 5.46-3.71 11.11-6.24 16.96zM119.22 31.81c0-7.39 2.65-14.16 7.95-20.31 5.3-6.15 11.77-10.27 19.41-12.36 1.04 7.42-.82 14.23-5.58 20.43-4.76 6.2-11.14 10.28-19.14 12.24-.76-.71-1.64-1.25-2.64-1.62-1.01-.38-2.01-.58-3.01-.61z" />
                          </svg>
                          <span>Apple Pay</span>
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-luxury-text font-mono">
                          {c("Touch / Face ID", "الدفع البيومتري")}
                        </span>
                      </div>
                      <p className="text-[11px] text-luxury-muted mt-0.5">
                        {c("Authorize seamlessly using Touch ID, Face ID or Apple passcode.", "تأكيد الطلب الفوري بنقرة واحدة عبر بصمة الوجه أو الإصبع.")}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Option C: Google Pay (Non-Safari / Chrome / Android when online payments active) */}
              {walletSupport.googlePay && googlePayAvailable && (
                <div
                  style={{ order: paymentAvailability.methodConfigs?.GOOGLE_PAY?.sortOrder ?? 3 }}
                  onClick={() => setPaymentMethod("GOOGLE_PAY")}
                  className={`p-3.5 sm:p-4 border rounded-sm cursor-pointer transition-all ${
                    paymentMethod === "GOOGLE_PAY"
                      ? "border-luxury-text bg-luxury-surface2 shadow-sm"
                      : "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="paymentMethodRadio"
                      value="GOOGLE_PAY"
                      checked={paymentMethod === "GOOGLE_PAY"}
                      onChange={() => setPaymentMethod("GOOGLE_PAY")}
                      className="mt-1 accent-black dark:accent-white shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-luxury-text flex items-center gap-1.5">
                          <span className="font-bold">G</span>
                          <span>Pay</span>
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono">
                          {c("Instant 1-Tap", "نقرة واحدة")}
                        </span>
                      </div>
                      <p className="text-[11px] text-luxury-muted mt-0.5">
                        {c("Pay securely with cards saved in your Google Account.", "ادفع فوراً وبأمان عبر البطاقات المحفوظة في حساب جوجل.")}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Cash on Delivery / VIP Concierge (Only rendered when enabled & eligible) */}
              {codAvailable && (
              <div
                style={{ order: paymentAvailability.methodConfigs?.CASH_ON_DELIVERY?.sortOrder ?? 4 }}
                onClick={() => setPaymentMethod("CASH_ON_DELIVERY")}
                className={`p-3.5 sm:p-4 border rounded-sm cursor-pointer transition-all ${
                  paymentMethod === "CASH_ON_DELIVERY"
                    ? "border-luxury-text bg-luxury-surface2 shadow-sm"
                    : "border-luxury-border bg-luxury-surface hover:border-luxury-borderBold"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethodRadio"
                    value="CASH_ON_DELIVERY"
                    checked={paymentMethod === "CASH_ON_DELIVERY"}
                    onChange={() => setPaymentMethod("CASH_ON_DELIVERY")}
                    className="mt-1 accent-black dark:accent-white shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-luxury-text">
                        {ar
                          ? paymentAvailability.methodConfigs?.CASH_ON_DELIVERY?.labelAr || "الدفع عند الاستلام"
                          : paymentAvailability.methodConfigs?.CASH_ON_DELIVERY?.labelEn || "Cash on Delivery"}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-medium">
                        {c("Instant Confirmation", "تأكيد فوري")}
                      </span>
                    </div>
                    <p className="text-[11px] text-luxury-muted mt-0.5">
                      {ar
                        ? paymentAvailability.methodConfigs?.CASH_ON_DELIVERY?.descriptionAr ||
                          "ادفع عند استلام شحنتك عبر جهاز نقاط البيع أو نقداً عند باب منزلك."
                        : paymentAvailability.methodConfigs?.CASH_ON_DELIVERY?.descriptionEn ||
                          "Pay upon white-glove courier delivery via card terminal or cash at your doorstep."}
                    </p>
                  </div>
                </div>
              </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Order Summary & Primary Action Button (5 cols) */}
        <aside className="lg:col-span-5 delivery-panel lg:sticky lg:top-28 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-luxury-border">
            <h2 className="font-serif text-lg sm:text-xl text-luxury-text font-normal m-0 p-0">
              {c("Order Summary", "ملخص الطلب")}
            </h2>
            <span className="text-xs text-luxury-muted font-mono">
              {items.length} {c("items", "عطور")}
            </span>
          </div>

          {/* Desktop Items List */}
          <div className="divide-y divide-luxury-border max-h-72 overflow-y-auto">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-3 py-3">
                <div className="relative w-12 h-16 bg-white border border-luxury-border rounded-sm overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      className="object-contain p-1"
                      sizes="48px"
                    />
                  ) : (
                    <Sparkles size={14} className="text-accent/40" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-sans uppercase tracking-wider text-accent truncate block">
                    {item.brand}
                  </span>
                  <p className="font-serif text-xs text-luxury-text truncate">
                    {ar ? item.titleAr : item.title}
                  </p>
                  <p className="text-[11px] text-luxury-muted font-mono">
                    {item.volume || item.sizeLabel} × {item.quantity}
                  </p>
                </div>
                <div className="text-end shrink-0">
                  <PriceDisplay
                    price={item.price * item.quantity}
                    compareAtPrice={item.compareAtPrice ? item.compareAtPrice * item.quantity : null}
                    locale={locale}
                    size="sm"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Pricing calculations */}
          <div className="space-y-2.5 pt-3 border-t border-luxury-border text-xs text-luxury-muted">
            <div className="flex justify-between items-center">
              <span>{c("Subtotal", "المجموع الفرعي")}</span>
              <PriceDisplay price={subtotal} locale={locale} size="sm" />
            </div>
            <div className="flex justify-between items-center">
              <span>{c("White-Glove UAE Courier", "الشحن السريع المبرد")}</span>
              {effectiveShipping === 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {c("Complimentary", "مجاني")}
                </span>
              ) : (
                <PriceDisplay price={effectiveShipping} locale={locale} size="sm" />
              )}
            </div>

            {codServiceCharge > 0 && (
              <div className="flex justify-between items-center">
                <span>{c("Cash on Delivery Fee", "رسوم الدفع عند الاستلام")}</span>
                <PriceDisplay price={codServiceCharge} locale={locale} size="sm" />
              </div>
            )}

            {activeLoyaltyDiscount > 0 && (
              <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{c("Olfactory Loyalty Credit", "خصم رصيد الولاء")}</span>
                <span className="font-mono">-AED {activeLoyaltyDiscount}</span>
              </div>
            )}

            {promoDiscount > 0 && (
              <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{appliedPromo ? c(`Promotions (${appliedPromo.code})`, `العروض (${appliedPromo.code})`) : c("Promotion", "عرض ترويجي")}</span>
                <span className="font-mono">-AED {promoDiscount}</span>
              </div>
            )}
          </div>

          {/* Discovery Set Voucher / Promotion Code */}
          <div className="pt-3 border-t border-luxury-border">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-luxury-text block">
                {c("Discovery Voucher or Promo Code", "قسيمة استكشاف أو رمز ترويجي")}
              </label>
              {appliedPromo && (
                <button
                  type="button"
                  onClick={() => setAppliedPromo(null)}
                  className="text-[10px] text-rose-500 hover:underline cursor-pointer"
                >
                  {c("Remove", "إزالة")}
                </button>
              )}
            </div>
            {appliedPromo ? (
              <div className="p-2.5 rounded-sm bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
                <span className="font-mono font-semibold">{appliedPromo.code}</span>
                <span>-AED {appliedPromo.discount}</span>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. MSC-DISC-..."
                  value={promoCode}
                  onChange={(e) => {
                    setPromoCode(e.target.value);
                    setPromoError("");
                  }}
                  className="flex-1 h-9 px-3 text-xs uppercase font-mono rounded-sm border border-luxury-border bg-luxury-surface text-luxury-text focus:border-luxury-text focus:outline-none"
                />
                <button
                  type="button"
                  disabled={promoLoading || !promoCode.trim()}
                  onClick={async () => {
                    if (!promoCode.trim()) return;
                    setPromoLoading(true);
                    setPromoError("");
                    try {
                      const codeClean = promoCode.trim().toUpperCase();
                      const netBeforePromo = Math.max(0, subtotal - activeLoyaltyDiscount);
                      const verifyRes = await muschioApi.verifyVoucher(codeClean, netBeforePromo, user?.id);
                      const isPromoValid = Boolean(
                        verifyRes?.valid ||
                        (verifyRes?.code && (Boolean(verifyRes?.discountAmount) || Boolean(verifyRes?.discountPercent) || Boolean(verifyRes?.freeShipping)))
                      );
                      if (verifyRes && isPromoValid) {
                        let discount = 0;
                        if (verifyRes.discountAmount !== null && verifyRes.discountAmount !== undefined) {
                          discount = Number(verifyRes.discountAmount);
                        } else if (verifyRes.discountPercent) {
                          discount = Math.round(((netBeforePromo * Number(verifyRes.discountPercent)) / 100) * 100) / 100;
                        }
                        if (verifyRes.maxDiscountAmount && discount > 0) {
                          discount = Math.min(discount, Number(verifyRes.maxDiscountAmount));
                        }
                        discount = Math.min(netBeforePromo, Math.round(discount * 100) / 100);
                        if (discount <= 0 && !verifyRes.freeShipping) {
                          setPromoError(c("Code applied but yielded 0 AED discount", "تم التحقق من الرمز ولكن لم ينتج عنه خصم"));
                          return;
                        }
                        setAppliedPromo({
                          code: codeClean,
                          discount,
                        });
                        setPromoCode("");
                      } else {
                        setPromoError(
                          verifyRes?.message ||
                          verifyRes?.reason ||
                          c("Invalid, expired, or non-eligible coupon or voucher code", "رمز القسيمة أو الخصم غير صالح أو منتهي الصلاحية")
                        );
                      }
                    } catch {
                      setPromoError(c("Failed to verify voucher", "تعذر التحقق من القسيمة"));
                    } finally {
                      setPromoLoading(false);
                    }
                  }}
                  className="px-3 h-9 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-xs rounded-sm hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer font-medium"
                >
                  {promoLoading ? "..." : c("Apply", "تطبيق")}
                </button>
              </div>
            )}
            {promoError && (
              <p className="text-[11px] text-rose-500 mt-1">{promoError}</p>
            )}
          </div>

          {/* Order Total Box */}
          <div className="flex justify-between items-baseline border-t border-luxury-border pt-4">
            <div>
              <span className="text-xs uppercase tracking-wider font-sans font-semibold text-luxury-text block">
                {c("Order Total", "المجموع الكلي")}
              </span>
              <span className="text-[10px] text-luxury-muted block">
                {c("UAE VAT included", "شامل ضريبة القيمة المضافة")}
              </span>
              <span className="text-[9px] font-mono text-luxury-muted block mt-0.5">
                {c(
                  `Includes 5% UAE VAT (AED ${(estimatedTotal - estimatedTotal / 1.05).toFixed(2)})`,
                  `شامل 5% ضريبة القيمة المضافة (${(estimatedTotal - estimatedTotal / 1.05).toFixed(2)} د.إ)`
                )}
              </span>
            </div>
            <div className="text-end">
              <PriceDisplay price={estimatedTotal} locale={locale} size="lg" />
            </div>
          </div>

          {/* Loyalty Reward Credit Badge */}
          <div className="p-3 bg-luxury-surface2 border border-luxury-border rounded-sm flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Gift size={14} className="text-accent" />
              <span className="text-luxury-text font-medium">
                {c("Olfactory Loyalty Rewards", "مكافأة الولاء لهذا الطلب")}
              </span>
            </div>
            <span className="font-mono text-accent font-semibold">
              +AED {earnedCredits}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="text-red-700 dark:text-red-300 text-xs p-3 bg-red-500/10 border border-red-500/20 rounded-sm"
            >
              {error}
            </div>
          )}

          {/* Submit Action Button */}
          <button
            type="submit"
            disabled={loading || paymentAvailability.allDisabled}
            className="editorial-button w-full text-xs sm:text-sm py-4 flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.99] disabled:opacity-50"
          >
            {paymentAvailability.allDisabled ? (
              <span>{c("Payments Currently Unavailable", "وسائل الدفع متوقفة حالياً")}</span>
            ) : loading ? (
              <span>{c("Securing order…", "جارٍ تأكيد الطلب…")}</span>
            ) : paymentMethod === "CASH_ON_DELIVERY" ? (
              <>
                <Truck size={16} />
                <span>
                  {c(
                    `Confirm VIP Order (Pay on Delivery) · AED ${estimatedTotal.toLocaleString()}`,
                    `تأكيد الطلب (الدفع عند الاستلام) · ${estimatedTotal.toLocaleString()} د.إ`
                  )}
                </span>
              </>
            ) : paymentMethod === "APPLE_PAY" ? (
              <>
                <svg className="w-4 h-4 fill-current inline-block" viewBox="0 0 170 170">
                  <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.58-7.7-11.64-13.98-5.35-8.27-9.52-17.58-12.51-27.93-2.99-10.35-4.49-20.5-4.49-30.46 0-14.63 3.6-26.78 10.8-36.46 7.2-9.68 16.32-14.61 27.36-14.78 4.7 0 9.77 1.25 15.22 3.75 5.45 2.5 9.38 3.84 11.78 4.02 2.01-.2 5.86-1.54 11.55-4.02 5.69-2.48 10.45-3.67 14.28-3.57 10.34.42 18.77 4.12 25.29 11.11 6.52 6.99 10.66 15.42 12.42 25.3-9.28 5.6-13.82 13.35-13.62 23.25.2 9.49 4.14 17.29 11.82 23.41 4.3 3.49 9.17 5.76 14.61 6.81-1.63 5.46-3.71 11.11-6.24 16.96zM119.22 31.81c0-7.39 2.65-14.16 7.95-20.31 5.3-6.15 11.77-10.27 19.41-12.36 1.04 7.42-.82 14.23-5.58 20.43-4.76 6.2-11.14 10.28-19.14 12.24-.76-.71-1.64-1.25-2.64-1.62-1.01-.38-2.01-.58-3.01-.61z" />
                </svg>
                <span>
                  {c(
                    `Pay with Apple Pay · AED ${estimatedTotal.toLocaleString()}`,
                    `الدفع الفوري عبر Apple Pay · ${estimatedTotal.toLocaleString()} د.إ`
                  )}
                </span>
              </>
            ) : paymentMethod === "GOOGLE_PAY" ? (
              <>
                <span className="font-bold text-sm">G</span>
                <span>
                  {c(
                    `Pay with Google Pay · AED ${estimatedTotal.toLocaleString()}`,
                    `الدفع الفوري عبر Google Pay · ${estimatedTotal.toLocaleString()} د.إ`
                  )}
                </span>
              </>
            ) : (
              <>
                <CreditCard size={16} />
                <span>
                  {c(
                    `Authorize & Pay with Card · AED ${estimatedTotal.toLocaleString()}`,
                    `الدفع الفوري بالبطاقة · ${estimatedTotal.toLocaleString()} د.إ`
                  )}
                </span>
              </>
            )}
          </button>

          {/* Trust Guarantees */}
          <div className="space-y-2 pt-2 text-[11px] text-luxury-muted">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-600" />
                <span>{c("100% Authentic Fragrances", "عطور أصلية ومضمونة 100%")}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Lock size={13} className="text-accent" />
                <span>{c("256-Bit SSL Encryption", "تشفير مصرفي آمن")}</span>
              </span>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
