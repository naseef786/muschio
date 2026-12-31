import crypto from "crypto";
import { Prisma } from "@prisma/client";
import {
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
  type OrderPricingInput,
  type OrderPricingSummary,
} from "@muschio/types";
import { prisma } from "../prisma";
import { EmailService } from "./email.service";
import { emailParagraph, emailDetails, emailButton } from "./email-template";
import { applicationEnvironment } from "../config/runtime-env";
import { ApiError } from "../middleware/error-handler";
import { signingSecret } from "../middleware/storefront-auth";

export type NotificationEventType =
  | "ORDER_PLACED"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_FAILED"
  | "ORDER_PROCESSING"
  | "ORDER_DISPATCHED"
  | "OUT_FOR_DELIVERY"
  | "ORDER_DELIVERED"
  | "DELIVERY_ATTEMPT_FAILED"
  | "ORDER_CUSTOMER_NOTE"
  | "CANCELLATION_REQUESTED"
  | "CANCELLATION_APPROVED"
  | "ORDER_CANCELLED"
  | "CANCELLATION_REJECTED"
  | "RETURN_REQUESTED"
  | "RETURN_APPROVED"
  | "RETURN_PICKUP_SCHEDULED"
  | "RETURN_PICKUP_RESCHEDULED"
  | "RETURN_PICKUP_FAILED"
  | "RETURN_COLLECTED"
  | "RETURN_RECEIVED"
  | "RETURN_REJECTED"
  | "RETURN_INSPECTED"
  | "REFUND_PENDING"
  | "REFUND_COMPLETED"
  | "REFUND_FAILED"
  | "SUPPORT_HUMAN_REPLY"
  | "GUEST_ORDER_ACCESS_VERIFICATION"
  | "DOCUMENT_READY";

export interface NotificationTemplateContext {
  orderId?: string | null;
  orderNumber: string;
  customerId?: string | null;
  customerName?: string | null;
  recipientEmail?: string | null;
  returnRequestId?: string | null;
  returnNumber?: string | null;
  supportConversationId?: string | null;
  conversationCode?: string | null;
  locale?: string | null;
  reason?: string | null;
  carrier?: string | null;
  trackingNumber?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  voucherCode?: string | null;
  manualConfirmationReference?: string | null;
  scheduledWindow?: string | null;
  pickupReference?: string | null;
  condition?: string | null;
  disposition?: string | null;
  refundApproved?: boolean;
  customerNote?: string | null;
  refundState?: string | null;
  actionPath?: string | null;
  staffName?: string | null;
  messagePreview?: string | null;
  otpCode?: string | null;
  magicLinkUrl?: string | null;
  expiryMinutes?: number | null;
  guestAccessEpoch?: number | null;
  documentId?: string | null;
  documentNumber?: string | null;
  documentType?: string | null;
  documentDownloadUrl?: string | null;
  deliveryAgentName?: string | null;
  deliveryAgentPhone?: string | null;
  deliveryAgentVehicle?: string | null;
  deliveryWindow?: string | null;
  pricing?: OrderPricingInput | null;
}

interface EventTemplateDef {
  sendEmail: boolean;
  sendInAccount: boolean;
  render: (ctx: NotificationTemplateContext) => {
    subjectEn: string;
    subjectAr: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    stateBadgeEn: string;
    stateBadgeAr: string;
    nextStepEn: string;
    nextStepAr: string;
    ctaLabelEn: string;
    ctaLabelAr: string;
  };
}

function fmtAmount(amount?: number | string | null, currency?: string | null): string {
  const num = Number(amount ?? 0);
  const cur = (currency || "AED").toUpperCase();
  return `${Number.isFinite(num) ? num.toFixed(2) : "0.00"} ${cur}`;
}

function cleanPublicText(value?: string | null, fallback = ""): string {
  const s = String(value || "").trim();
  return s || fallback;
}

export const NOTIFICATION_MATRIX: Record<NotificationEventType, EventTemplateDef> = {
  ORDER_PLACED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Order Received (Awaiting Payment/Confirmation): ${c.orderNumber} — Muschio`,
      subjectAr: `تم استلام طلبك رقم ${c.orderNumber} — مسكيو`,
      titleEn: `Order ${c.orderNumber} Placed`,
      titleAr: `تم تسجيل الطلب ${c.orderNumber}`,
      bodyEn: `Your order ${c.orderNumber} (${fmtAmount(c.amount, c.currency)}) has been placed and is awaiting payment settlement or COD dispatch confirmation.`,
      bodyAr: `تم تسجيل طلبك رقم ${c.orderNumber} بقيمة ${fmtAmount(c.amount, c.currency)} وهو بانتظار تأكيد الدفع أو التجهيز للشحن.`,
      stateBadgeEn: "Order Placed · Payment Not Yet Settled",
      stateBadgeAr: "تم تسجيل الطلب · بانتظار تأكيد الدفع",
      nextStepEn: "Track live status or review your order details using the link below. Payment settlement will trigger a separate confirmation notice.",
      nextStepAr: "يمكنك متابعة حالة الطلب عبر الرابط أدناه، وسيصلك إشعار منفصل عند تأكيد السداد.",
      ctaLabelEn: "View Order Status",
      ctaLabelAr: "عرض حالة الطلب",
    }),
  },
  PAYMENT_CONFIRMED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Payment Confirmed for Order ${c.orderNumber} — Muschio`,
      subjectAr: `تأكيد استلام الدفع للطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Payment Confirmed (${c.orderNumber})`,
      titleAr: `تم تأكيد الدفع (${c.orderNumber})`,
      bodyEn: `Payment of ${fmtAmount(c.amount, c.currency)} for order ${c.orderNumber} has been captured and confirmed.`,
      bodyAr: `تم تحصيل وتأكيد مبلغ ${fmtAmount(c.amount, c.currency)} للطلب رقم ${c.orderNumber} بنجاح.`,
      stateBadgeEn: "Payment Confirmed",
      stateBadgeAr: "تم تأكيد الدفع",
      nextStepEn: "Our Dubai vault team will prepare your fragrance allocation and notify you once packaged and dispatched.",
      nextStepAr: "سيقوم فريق المستودع في دبي بتجهيز عطرك وإبلاغك فور الشحن.",
      ctaLabelEn: "Track Your Order",
      ctaLabelAr: "تتبع طلبك",
    }),
  },
  PAYMENT_FAILED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Action Needed: Payment Unsuccessful for ${c.orderNumber} — Muschio`,
      subjectAr: `إجراء مطلوب: تعذر إتمام الدفع للطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Payment Failed (${c.orderNumber})`,
      titleAr: `فشل الدفع (${c.orderNumber})`,
      bodyEn: `We could not complete payment authorization for order ${c.orderNumber}. ${cleanPublicText(c.reason, "Your card issuer declined or timed out the session.")}`,
      bodyAr: `تعذر إتمام عملية الدفع للطلب رقم ${c.orderNumber}. ${cleanPublicText(c.reason, "لم يكتمل التفويض من جهة البطاقة.")}`,
      stateBadgeEn: "Payment Failed · Customer Action Required",
      stateBadgeAr: "فشل الدفع · يتطلب إجراءً منك",
      nextStepEn: "No shipment has been dispatched. Visit your order page to retry payment or contact our concierge.",
      nextStepAr: "لم يتم شحن الطلب. يمكنك زيارة صفحة الطلب لإعادة المحاولة أو التواصل مع فريق الخدمة.",
      ctaLabelEn: "Review Order & Retry",
      ctaLabelAr: "مراجعة الطلب",
    }),
  },
  ORDER_PROCESSING: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Preparing Order ${c.orderNumber} — Muschio`,
      subjectAr: `جاري تجهيز طلبك ${c.orderNumber} — مسكيو`,
      titleEn: `Preparing & Packaging (${c.orderNumber})`,
      titleAr: `جاري التجهيز والتغليف (${c.orderNumber})`,
      bodyEn: `Order ${c.orderNumber} is now in climate-controlled preparation and batch seal verification at our Dubai facility.`,
      bodyAr: `طلبك رقم ${c.orderNumber} قيد التجهيز والفحص المبرد في مستودعنا بدبي.`,
      stateBadgeEn: "Preparing & Packaging",
      stateBadgeAr: "قيد التجهيز والتغليف",
      nextStepEn: "You will receive tracking details as soon as the courier collects your parcel.",
      nextStepAr: "سنرسل لك تفاصيل التتبع فور استلام شركة التوصيل للشحنة.",
      ctaLabelEn: "Track Order",
      ctaLabelAr: "تتبع الطلب",
    }),
  },
  ORDER_DISPATCHED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => {
      const trk = cleanPublicText(c.trackingNumber);
      const car = cleanPublicText(c.carrier, "UAE Courier").replace(/_/g, " ");
      return {
        subjectEn: `Order Dispatched: ${c.orderNumber}${trk ? ` (Tracking ${trk})` : ""} — Muschio`,
        subjectAr: `تم شحن طلبك ${c.orderNumber}${trk ? ` (${trk})` : ""} — مسكيو`,
        titleEn: `In Transit (${c.orderNumber})`,
        titleAr: `الشحنة في الطريق (${c.orderNumber})`,
        bodyEn: `Order ${c.orderNumber} has been dispatched via ${car}${trk ? ` with tracking number ${trk}` : ""}.`,
        bodyAr: `تم تسليم طلبك رقم ${c.orderNumber} إلى شركة الشحن (${car})${trk ? ` برقم تتبع ${trk}` : ""}.`,
        stateBadgeEn: trk ? `Dispatched · ${trk}` : "Dispatched",
        stateBadgeAr: trk ? `تم الشحن · ${trk}` : "تم الشحن",
        nextStepEn: "Follow live milestone updates directly from your tracking link.",
        nextStepAr: "تابع خط سير الشحنة مباشرة عبر رابط التتبع أدناه.",
        ctaLabelEn: "Track Shipment",
        ctaLabelAr: "تتبع الشحنة",
      };
    },
  },
  OUT_FOR_DELIVERY: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => {
      const trk = cleanPublicText(c.trackingNumber);
      const agentName = cleanPublicText(c.deliveryAgentName, "Your courier");
      const agentPhone = cleanPublicText(c.deliveryAgentPhone);
      const vehicle = cleanPublicText(c.deliveryAgentVehicle);
      const win = cleanPublicText(c.deliveryWindow);
      const note = cleanPublicText(c.customerNote);

      const detailsEn = [
        `Delivery Agent: ${agentName}`,
        agentPhone ? `Phone: ${agentPhone}` : "",
        vehicle ? `Vehicle: ${vehicle}` : "",
        win ? `Expected Window: ${win}` : "",
        trk ? `Tracking: ${trk}` : "",
        note ? `Note: ${note}` : "",
      ].filter(Boolean).join(" · ");

      const detailsAr = [
        `المندوب: ${agentName}`,
        agentPhone ? `الهاتف: ${agentPhone}` : "",
        vehicle ? `المركبة: ${vehicle}` : "",
        win ? `الوقت المتوقع: ${win}` : "",
        trk ? `رقم التتبع: ${trk}` : "",
        note ? `ملاحظة: ${note}` : "",
      ].filter(Boolean).join(" · ");

      return {
        subjectEn: `Out for Delivery: Order ${c.orderNumber} — Muschio`,
        subjectAr: `طلبك في طريقه للتسليم اليوم: ${c.orderNumber} — مسكيو`,
        titleEn: `Out for Delivery (${c.orderNumber})`,
        titleAr: `خارج للتوصيل (${c.orderNumber})`,
        bodyEn: `Your order ${c.orderNumber} is out for delivery. ${detailsEn}`,
        bodyAr: `طلبك رقم ${c.orderNumber} خرج للتوصيل الآن. ${detailsAr}`,
        stateBadgeEn: "Out for Delivery",
        stateBadgeAr: "خارج للتوصيل",
        nextStepEn: agentPhone
          ? `Please keep your phone reachable. You can contact ${agentName} on ${agentPhone} if you need to coordinate delivery.`
          : "Please keep your phone reachable to coordinate delivery with the courier.",
        nextStepAr: agentPhone
          ? `يرجى إبقاء هاتفك متاحاً. يمكنك التواصل مع ${agentName} على الرقم ${agentPhone} لتنسيق التسليم.`
          : "يرجى إبقاء هاتفك متاحاً لتنسيق استلام الطلب مع المندوب.",
        ctaLabelEn: "Track Delivery",
        ctaLabelAr: "تتبع التوصيل",
      };
    },
  },
  ORDER_DELIVERED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Delivered: Order ${c.orderNumber} — Muschio`,
      subjectAr: `تم تسليم طلبك ${c.orderNumber} — مسكيو`,
      titleEn: `Order Delivered (${c.orderNumber})`,
      titleAr: `تم التسليم (${c.orderNumber})`,
      bodyEn: `Order ${c.orderNumber} has been recorded as delivered.${c.trackingNumber ? ` Tracking: ${c.trackingNumber}.` : ""}`,
      bodyAr: `تم تسجيل تسليم طلبك رقم ${c.orderNumber} بنجاح.`,
      stateBadgeEn: "Delivered",
      stateBadgeAr: "تم التوصيل",
      nextStepEn: "If your bottle remains unopened and sealed, you may request a return within our 7-day guarantee from your order page.",
      nextStepAr: "إذا احتفظت بالعبوة مختومة وغير مفتوحة، يمكنك طلب استرجاع خلال 7 أيام من صفحة الطلب.",
      ctaLabelEn: "View Order Receipt",
      ctaLabelAr: "عرض تفاصيل الطلب",
    }),
  },
  DELIVERY_ATTEMPT_FAILED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Delivery Attempt Update for Order ${c.orderNumber} — Muschio`,
      subjectAr: `تحديث محاولة التوصيل للطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Delivery Attempt Update (${c.orderNumber})`,
      titleAr: `تحديث محاولة التوصيل (${c.orderNumber})`,
      bodyEn: `Our courier logged a delivery update for order ${c.orderNumber}: ${cleanPublicText(c.reason, "Recipient unavailable")}.${c.scheduledWindow ? ` Schedule note: ${c.scheduledWindow}.` : ""}`,
      bodyAr: `تم تسجيل تحديث لمحاولة توصيل الطلب ${c.orderNumber}: ${cleanPublicText(c.reason, "تعذر التسليم")}.`,
      stateBadgeEn: "Courier Action / Reschedule Needed",
      stateBadgeAr: "يتطلب إعادة جدولة التوصيل",
      nextStepEn: "Please reply or open live support on your order page to confirm an updated delivery window.",
      nextStepAr: "يرجى فتح صفحة الطلب أو التواصل مع فريق الدعم لتحديد موعد توصيل مناسب.",
      ctaLabelEn: "Manage Delivery",
      ctaLabelAr: "إدارة التوصيل",
    }),
  },
  ORDER_CUSTOMER_NOTE: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Order Update from Muschio Concierge: ${c.orderNumber}`,
      subjectAr: `تحديث من فريق مسكيو بخصوص الطلب ${c.orderNumber}`,
      titleEn: `Update on Order ${c.orderNumber}`,
      titleAr: `تحديث حول الطلب ${c.orderNumber}`,
      bodyEn: cleanPublicText(c.customerNote, `A specialist added an update on order ${c.orderNumber}.`),
      bodyAr: cleanPublicText(c.customerNote, `أضاف فريقنا تحديثاً جديداً على الطلب رقم ${c.orderNumber}.`),
      stateBadgeEn: "Order Update",
      stateBadgeAr: "تحديث على الطلب",
      nextStepEn: "View your order timeline for full details or message our human support team.",
      nextStepAr: "راجع سجل الطلب للتفاصيل الكاملة أو راسل فريق الدعم البشري.",
      ctaLabelEn: "Open Order Timeline",
      ctaLabelAr: "فتح سجل الطلب",
    }),
  },
  CANCELLATION_REQUESTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Cancellation Request Received for ${c.orderNumber} (Under Review) — Muschio`,
      subjectAr: `تم استلام طلب إلغاء الطلب ${c.orderNumber} (قيد المراجعة) — مسكيو`,
      titleEn: `Cancellation Requested (${c.orderNumber})`,
      titleAr: `طلب إلغاء قيد المراجعة (${c.orderNumber})`,
      bodyEn: `Your cancellation request for order ${c.orderNumber} has been logged and is awaiting specialist review before dispatch. Your order has not been cancelled or refunded yet.`,
      bodyAr: `تم استلام طلب إلغاء الطلب ${c.orderNumber} وهو قيد المراجعة قبل الشحن. لم يتم الإلغاء أو استرداد المبلغ بعد.`,
      stateBadgeEn: "Cancellation Requested · Pending Review",
      stateBadgeAr: "طلب الإلغاء قيد المراجعة",
      nextStepEn: "We will confirm once our fulfillment team verifies parcel status and completes the review.",
      nextStepAr: "سنبلغك فور مراجعة حالة الشحنة واتخاذ القرار النهائي.",
      ctaLabelEn: "View Request Status",
      ctaLabelAr: "متابعة الطلب",
    }),
  },
  CANCELLATION_APPROVED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Cancellation Approved: Order ${c.orderNumber} — Muschio`,
      subjectAr: `تمت الموافقة على إلغاء الطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Cancellation Approved (${c.orderNumber})`,
      titleAr: `تم إلغاء الطلب (${c.orderNumber})`,
      bodyEn: `Your cancellation request for order ${c.orderNumber} has been approved and stock has been released.${c.refundState === "PENDING_REFUND" ? " Any captured payment is now queued for refund processing." : ""}`,
      bodyAr: `تمت الموافقة على إلغاء طلبك رقم ${c.orderNumber} وتحرير المخزون المحجوز.`,
      stateBadgeEn: c.refundState === "PENDING_REFUND" ? "Cancelled · Refund Pending" : "Cancelled",
      stateBadgeAr: c.refundState === "PENDING_REFUND" ? "ملغي · الاسترداد قيد الإجراء" : "تم الإلغاء",
      nextStepEn: c.refundState === "PENDING_REFUND"
        ? "A separate confirmation will be sent once the refund is confirmed settled."
        : "No payment reversal is required for unpaid COD orders.",
      nextStepAr: "سيتم إشعارك بأي تحديثات متعلقة بالاسترداد إن وجدت.",
      ctaLabelEn: "View Order Status",
      ctaLabelAr: "عرض حالة الطلب",
    }),
  },
  ORDER_CANCELLED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Order Cancelled: ${c.orderNumber} — Muschio`,
      subjectAr: `إلغاء الطلب رقم ${c.orderNumber} — مسكيو`,
      titleEn: `Order Cancelled (${c.orderNumber})`,
      titleAr: `تم إلغاء الطلب (${c.orderNumber})`,
      bodyEn: `Order ${c.orderNumber} has been cancelled before dispatch.${cleanPublicText(c.reason) ? ` Reason: ${cleanPublicText(c.reason)}.` : ""}`,
      bodyAr: `تم إلغاء طلبك رقم ${c.orderNumber} قبل الشحن.${cleanPublicText(c.reason) ? ` السبب: ${cleanPublicText(c.reason)}.` : ""}`,
      stateBadgeEn: c.refundState === "PENDING_REFUND" ? "Cancelled · Refund Pending" : "Cancelled",
      stateBadgeAr: "تم الإلغاء",
      nextStepEn: c.refundState === "PENDING_REFUND"
        ? "If payment was captured, refund settlement will be tracked separately on your order page."
        : "Reserved items have been returned to inventory. No further charges apply.",
      nextStepAr: "تم تحرير الكمية المحجوزة ولن يتم تحصيل أي رسوم إضافية.",
      ctaLabelEn: "View Order Details",
      ctaLabelAr: "تفاصيل الطلب",
    }),
  },
  CANCELLATION_REJECTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Cancellation Request Update for ${c.orderNumber} — Muschio`,
      subjectAr: `تحديث بخصوص طلب إلغاء ${c.orderNumber} — مسكيو`,
      titleEn: `Cancellation Request Declined (${c.orderNumber})`,
      titleAr: `تعذر قبول طلب الإلغاء (${c.orderNumber})`,
      bodyEn: `Your cancellation request for order ${c.orderNumber} could not be approved (${cleanPublicText(c.reason, "Order remains active")}). Your order remains active.`,
      bodyAr: `تعذر تنفيذ طلب إلغاء الطلب ${c.orderNumber} (${cleanPublicText(c.reason, "الطلب لا يزال نشطاً")}).`,
      stateBadgeEn: "Order Remains Active",
      stateBadgeAr: "الطلب مستمر كالمعتاد",
      nextStepEn: "Once delivered, unopened sealed items remain eligible for a 7-day return request from your order page.",
      nextStepAr: "بعد الاستلام، يمكنك تقديم طلب استرجاع خلال 7 أيام للمنتجات المختومة.",
      ctaLabelEn: "View Order",
      ctaLabelAr: "عرض الطلب",
    }),
  },
  RETURN_REQUESTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Request Logged: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تم استلام طلب الاسترجاع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Requested (${c.returnNumber || c.orderNumber})`,
      titleAr: `تم تسجيل طلب استرجاع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Your return request ${cleanPublicText(c.returnNumber)} for order ${c.orderNumber} has been received for review.`,
      bodyAr: `تم تسجيل طلب الاسترجاع ${cleanPublicText(c.returnNumber)} للطلب رقم ${c.orderNumber} وهو قيد المراجعة.`,
      stateBadgeEn: "Return Requested · Under Review",
      stateBadgeAr: "طلب استرجاع قيد المراجعة",
      nextStepEn: "Our operations team will review eligibility and arrange collection details shortly.",
      nextStepAr: "سيقوم فريقنا بمراجعة الطلب والتنسيق لاستلام الشحنة.",
      ctaLabelEn: "Track Return",
      ctaLabelAr: "تتبع الاسترجاع",
    }),
  },
  RETURN_APPROVED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Approved: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تمت الموافقة على الاسترجاع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Approved (${c.returnNumber || c.orderNumber})`,
      titleAr: `تمت الموافقة على الاسترجاع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Your return request ${cleanPublicText(c.returnNumber)} for order ${c.orderNumber} has been approved.${c.customerNote ? ` Note: ${cleanPublicText(c.customerNote)}` : ""}`,
      bodyAr: `تمت الموافقة على طلب الاسترجاع ${cleanPublicText(c.returnNumber)} للطلب رقم ${c.orderNumber}.${c.customerNote ? ` ملاحظة: ${cleanPublicText(c.customerNote)}` : ""}`,
      stateBadgeEn: "Return Approved",
      stateBadgeAr: "تمت الموافقة على الاسترجاع",
      nextStepEn: "Return collection details and inspection status can be followed from your order tracking page.",
      nextStepAr: "يمكنك متابعة تفاصيل استلام المرتجع والفحص عبر صفحة تتبع الطلب.",
      ctaLabelEn: "Track Return",
      ctaLabelAr: "متابعة الاسترجاع",
    }),
  },
  RETURN_PICKUP_SCHEDULED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Approved & Pickup Scheduled: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تحديد موعد استلام المرتجع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Pickup Scheduled (${c.returnNumber || c.orderNumber})`,
      titleAr: `تمت جدولة استلام المرتجع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Return ${cleanPublicText(c.returnNumber)} is approved. Manual pickup window: ${cleanPublicText(c.scheduledWindow, "Scheduled with concierge")}${c.pickupReference ? ` (Ref: ${c.pickupReference})` : ""}.`,
      bodyAr: `تمت الموافقة على الاسترجاع ${cleanPublicText(c.returnNumber)} وجدولة الاستلام: ${cleanPublicText(c.scheduledWindow, "حسب التنسيق")}.`,
      stateBadgeEn: "Return Approved · Pickup Scheduled",
      stateBadgeAr: "تمت جدولة الاستلام",
      nextStepEn: "Please keep the fragrance in its original sealed packaging ready for courier collection.",
      nextStepAr: "يرجى إبقاء العبوة في تغليفها الأصلي المختوم لتسليمها للمندوب.",
      ctaLabelEn: "View Return Status",
      ctaLabelAr: "عرض حالة الاسترجاع",
    }),
  },
  RETURN_PICKUP_RESCHEDULED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Pickup Rescheduled: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `إعادة جدولة استلام المرتجع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Pickup Rescheduled (${c.returnNumber || c.orderNumber})`,
      titleAr: `إعادة جدولة الاستلام (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Pickup for return ${cleanPublicText(c.returnNumber)} has been rescheduled${c.scheduledWindow ? ` to ${c.scheduledWindow}` : ""}.`,
      bodyAr: `تمت إعادة جدولة موعد استلام المرتجع ${cleanPublicText(c.returnNumber)}${c.scheduledWindow ? ` إلى ${c.scheduledWindow}` : ""}.`,
      stateBadgeEn: "Pickup Rescheduled",
      stateBadgeAr: "تمت إعادة الجدولة",
      nextStepEn: "Track updated collection status from your order page.",
      nextStepAr: "تابع حالة الاستلام المحدثة من صفحة الطلب.",
      ctaLabelEn: "View Return",
      ctaLabelAr: "عرض الاسترجاع",
    }),
  },
  RETURN_PICKUP_FAILED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Pickup Missed / Failed: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تعذر استلام المرتجع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Pickup Attempt Failed (${c.returnNumber || c.orderNumber})`,
      titleAr: `تعذر استلام المرتجع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Courier pickup for return ${cleanPublicText(c.returnNumber)} could not be completed: ${cleanPublicText(c.reason, "Recipient unavailable")}.${c.scheduledWindow ? ` Next window: ${c.scheduledWindow}.` : ""}`,
      bodyAr: `تعذر إتمام استلام المرتجع ${cleanPublicText(c.returnNumber)}: ${cleanPublicText(c.reason, "المستلم غير متاح")}.`,
      stateBadgeEn: "Pickup Failed · Reschedule Needed",
      stateBadgeAr: "تعذر الاستلام · بحاجة لإعادة جدولة",
      nextStepEn: "Use Support Chat on your order page if you need a different collection slot.",
      nextStepAr: "تواصل مع الدعم البشري عبر صفحة الطلب لاختيار موعد بديل.",
      ctaLabelEn: "Coordinate Pickup",
      ctaLabelAr: "تنسيق الاستلام",
    }),
  },
  RETURN_COLLECTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Parcel Collected: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تم استلام شحنة المرتجع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Collected (${c.returnNumber || c.orderNumber})`,
      titleAr: `تم استلام المرتجع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Your return parcel ${cleanPublicText(c.returnNumber)} has been collected by our courier and is in transit to our Dubai warehouse.`,
      bodyAr: `استلم المندوب شحنة المرتجع ${cleanPublicText(c.returnNumber)} وهي في طريقها إلى مستودع الفحص بدبي.`,
      stateBadgeEn: "Collected · In Transit to Warehouse",
      stateBadgeAr: "في الطريق للمستودع",
      nextStepEn: "We will notify you upon warehouse receipt and inspection completion.",
      nextStepAr: "سنبلغك فور وصول الشحنة للمستودع وإتمام الفحص.",
      ctaLabelEn: "Track Return",
      ctaLabelAr: "تتبع المرتجع",
    }),
  },
  RETURN_RECEIVED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Received at Warehouse: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `وصول المرتجع للمستودع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Received at Warehouse (${c.returnNumber || c.orderNumber})`,
      titleAr: `تم استلام المرتجع في المستودع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Return ${cleanPublicText(c.returnNumber)} has arrived at our Dubai warehouse and is queued for physical seal and condition inspection.`,
      bodyAr: `وصلت شحنة المرتجع ${cleanPublicText(c.returnNumber)} إلى مستودعنا بدبي وهي قيد الفحص.`,
      stateBadgeEn: "Received · Pending Inspection",
      stateBadgeAr: "تم الاستلام · قيد الفحص",
      nextStepEn: "Refund or store credit authorization will be confirmed right after warehouse inspection.",
      nextStepAr: "سيتم تأكيد قرار الاسترداد أو رصيد المتجر فور انتهاء الفحص.",
      ctaLabelEn: "View Return Progress",
      ctaLabelAr: "متابعة الفحص",
    }),
  },
  RETURN_REJECTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Return Request Declined: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `تم رفض طلب الاسترجاع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Return Request Declined (${c.returnNumber || c.orderNumber})`,
      titleAr: `تعذر قبول طلب الاسترجاع (${c.returnNumber || c.orderNumber})`,
      bodyEn: `Return request ${cleanPublicText(c.returnNumber)} could not be approved. ${cleanPublicText(c.customerNote || c.reason, "Does not meet sealed return policy.")}`,
      bodyAr: `تعذر قبول طلب الاسترجاع ${cleanPublicText(c.returnNumber)}. ${cleanPublicText(c.customerNote || c.reason, "لا يستوفي شروط الاسترجاع.")}`,
      stateBadgeEn: "Return Declined",
      stateBadgeAr: "مرفوض",
      nextStepEn: "Contact our human support team on the order page if you would like more clarification.",
      nextStepAr: "تواصل مع فريق الدعم البشري عبر صفحة الطلب لمزيد من التوضيح.",
      ctaLabelEn: "View Details",
      ctaLabelAr: "عرض التفاصيل",
    }),
  },
  RETURN_INSPECTED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Warehouse Inspection Completed: ${c.returnNumber || c.orderNumber} — Muschio`,
      subjectAr: `اكتمال فحص المرتجع ${c.returnNumber || c.orderNumber} — مسكيو`,
      titleEn: `Inspection Completed (${c.returnNumber || c.orderNumber})`,
      titleAr: `اكتمل فحص المرتجع (${c.returnNumber || c.orderNumber})`,
      bodyEn: cleanPublicText(
        c.customerNote,
        `Warehouse inspection completed (${cleanPublicText(c.condition, "Reviewed")}). ${
          c.refundApproved ? "Settlement has been approved." : "Return did not qualify for refund settlement."
        }`,
      ),
      bodyAr: cleanPublicText(
        c.customerNote,
        `تم إتمام فحص المرتجع ${cleanPublicText(c.returnNumber)}. ${c.refundApproved ? "تمت الموافقة على التسوية." : "لم يستوفِ شروط الاسترداد."}`,
      ),
      stateBadgeEn: c.refundApproved ? "Inspection Passed · Settlement Pending" : "Inspection Closed",
      stateBadgeAr: c.refundApproved ? "تم اجتياز الفحص · بانتظار التسوية" : "انتهى الفحص",
      nextStepEn: c.refundApproved
        ? "No refund is complete yet until you receive our separate settlement confirmation."
        : "Reach out to human support from your order page for questions.",
      nextStepAr: "سيتم إشعارك فور إتمام التسوية المالية أو إصدار رصيد المتجر.",
      ctaLabelEn: "View Return Status",
      ctaLabelAr: "عرض النتيجة",
    }),
  },
  REFUND_PENDING: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Refund Initiated (Pending Settlement): ${c.orderNumber} — Muschio`,
      subjectAr: `تم بدء معالجة الاسترداد للطلب ${c.orderNumber} (قيد الإجراء) — مسكيو`,
      titleEn: `Refund Initiated · Pending (${c.orderNumber})`,
      titleAr: `طلب الاسترداد قيد المعالجة (${c.orderNumber})`,
      bodyEn: `A refund of ${fmtAmount(c.amount, c.currency)} for ${c.returnNumber || c.orderNumber} has been submitted and is currently PENDING provider or manual settlement confirmation. Your funds are not marked settled yet.`,
      bodyAr: `تم رفع طلب استرداد بمبلغ ${fmtAmount(c.amount, c.currency)} (${c.returnNumber || c.orderNumber}) وهو حالياً قيد المعالجة ولم يكتمل التحويل بعد.`,
      stateBadgeEn: "Refund Pending · Not Yet Completed",
      stateBadgeAr: "الاسترداد قيد المعالجة",
      nextStepEn: "We will send a final confirmation as soon as the payment provider or finance team confirms completion.",
      nextStepAr: "سنرسل لك تأكيداً نهائياً فور إتمام التحويل من مزود الدفع أو الإدارة المالية.",
      ctaLabelEn: "Check Refund Progress",
      ctaLabelAr: "متابعة الاسترداد",
    }),
  },
  REFUND_COMPLETED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => {
      const isVoucher = Boolean(c.voucherCode);
      const refText = cleanPublicText(c.manualConfirmationReference);
      return {
        subjectEn: isVoucher
          ? `Store Credit Issued (${fmtAmount(c.amount, c.currency)}): ${c.orderNumber} — Muschio`
          : `Refund Completed (${fmtAmount(c.amount, c.currency)}): ${c.orderNumber} — Muschio`,
        subjectAr: isVoucher
          ? `تم إصدار رصيد متجر للطلب ${c.orderNumber} — مسكيو`
          : `تم إتمام الاسترداد للطلب ${c.orderNumber} — مسكيو`,
        titleEn: isVoucher ? `Store Credit Voucher Issued (${c.orderNumber})` : `Refund Completed (${c.orderNumber})`,
        titleAr: isVoucher ? `تم إصدار قسيمة رصيد المتجر (${c.orderNumber})` : `اكتمل استرداد المبلغ (${c.orderNumber})`,
        bodyEn: isVoucher
          ? `Store credit voucher ${c.voucherCode} for ${fmtAmount(c.amount, c.currency)} has been issued for ${c.returnNumber || c.orderNumber}.`
          : `Refund of ${fmtAmount(c.amount, c.currency)} for ${c.returnNumber || c.orderNumber} is confirmed completed${refText ? ` (Ref: ${refText})` : ""}.`,
        bodyAr: isVoucher
          ? `تم إصدار قسيمة رصيد متجر برمز ${c.voucherCode} بقيمة ${fmtAmount(c.amount, c.currency)}.`
          : `تم إتمام استرداد مبلغ ${fmtAmount(c.amount, c.currency)} للطلب ${c.orderNumber} بنجاح.`,
        stateBadgeEn: isVoucher ? `Voucher: ${c.voucherCode}` : "Refund Completed",
        stateBadgeAr: isVoucher ? `قسيمة: ${c.voucherCode}` : "تم الاسترداد",
        nextStepEn: isVoucher
          ? "Apply this voucher code directly at checkout on your next fragrance order."
          : "Keep this reference for your records. Contact concierge@muschio.ae if you need an itemized receipt.",
        nextStepAr: "احتفظ بهذا المرجع لديك، ويمكنك التواصل مع خدمة العملاء لأي استفسار.",
        ctaLabelEn: "View Refund Receipt",
        ctaLabelAr: "عرض إيصال الاسترداد",
      };
    },
  },
  REFUND_FAILED: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `Refund Could Not Complete for ${c.orderNumber} — Muschio`,
      subjectAr: `تعذر إتمام الاسترداد للطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Refund Failed (${c.orderNumber})`,
      titleAr: `فشل إتمام الاسترداد (${c.orderNumber})`,
      bodyEn: `Refund processing for ${fmtAmount(c.amount, c.currency)} on ${c.returnNumber || c.orderNumber} failed${cleanPublicText(c.reason) ? `: ${cleanPublicText(c.reason)}` : ""}. Our finance & concierge team has been alerted.`,
      bodyAr: `تعذر إتمام استرداد مبلغ ${fmtAmount(c.amount, c.currency)} للطلب ${c.orderNumber}. يرجى التواصل مع الدعم.`,
      stateBadgeEn: "Refund Failed · Support Follow-Up Required",
      stateBadgeAr: "فشل الاسترداد · قيد المتابعة",
      nextStepEn: "Please message our human support team on your order page so we can complete settlement via an alternative method.",
      nextStepAr: "يرجى مراسلة فريق الدعم البشري عبر صفحة الطلب لترتيب طريقة تسوية بديلة.",
      ctaLabelEn: "Contact Support",
      ctaLabelAr: "التواصل مع الدعم",
    }),
  },
  SUPPORT_HUMAN_REPLY: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => ({
      subjectEn: `New Human Support Reply (${c.conversationCode || c.orderNumber}) — Muschio`,
      subjectAr: `رد جديد من فريق الدعم (${c.conversationCode || c.orderNumber}) — مسكيو`,
      titleEn: `Human Support Reply (${c.conversationCode || c.orderNumber})`,
      titleAr: `رد جديد من خدمة العملاء`,
      bodyEn: `${cleanPublicText(c.staffName, "Muschio Specialist")} replied${c.orderNumber ? ` regarding ${c.orderNumber}` : ""}: "${cleanPublicText(c.messagePreview, "Please open your support conversation to view the reply.")}"`,
      bodyAr: `ردّ ${cleanPublicText(c.staffName, "فريق مسكيو")}: "${cleanPublicText(c.messagePreview, "افتح محادثة الدعم لقراءة الرد.")}"`,
      stateBadgeEn: "Specialist Replied",
      stateBadgeAr: "تم الرد من المختص",
      nextStepEn: "Open your Muschio support widget or order tracking link to continue the conversation.",
      nextStepAr: "افتح نافذة الدعم أو صفحة الطلب لمتابعة المحادثة.",
      ctaLabelEn: "Open Conversation",
      ctaLabelAr: "فتح المحادثة",
    }),
  },
  GUEST_ORDER_ACCESS_VERIFICATION: {
    sendEmail: true,
    sendInAccount: false,
    render: (c) => ({
      subjectEn: `Verification Code to Access Order ${c.orderNumber} — Muschio`,
      subjectAr: `رمز التحقق للوصول إلى الطلب ${c.orderNumber} — مسكيو`,
      titleEn: `Verify Access for Order ${c.orderNumber}`,
      titleAr: `تأكيد الوصول إلى الطلب ${c.orderNumber}`,
      bodyEn: `Enter verification code ${cleanPublicText(c.otpCode, "------")} or open the one-click verification link below to manage order ${c.orderNumber}. This code expires in ${Number(c.expiryMinutes || 15)} minutes.`,
      bodyAr: `أدخل رمز التحقق ${cleanPublicText(c.otpCode, "------")} أو افتح رابط التحقق أدناه لإدارة طلبك رقم ${c.orderNumber}. ينتهي هذا الرمز خلال ${Number(c.expiryMinutes || 15)} دقيقة.`,
      stateBadgeEn: "One-Time Verification Code",
      stateBadgeAr: "رمز تحقق لمرة واحدة",
      nextStepEn: "If you did not request access to this order, you may safely ignore this email.",
      nextStepAr: "إذا لم تطلب الوصول إلى هذا الطلب، يمكنك تجاهل هذه الرسالة بأمان.",
      ctaLabelEn: "Verify & Open Order",
      ctaLabelAr: "تأكيد وفتح الطلب",
    }),
  },
  DOCUMENT_READY: {
    sendEmail: true,
    sendInAccount: true,
    render: (c) => {
      const docNum = cleanPublicText(c.documentNumber, "Document");
      const docLabelEn =
        c.documentType === "PAYMENT_RECEIPT"
          ? "Payment Receipt"
          : c.documentType === "CREDIT_NOTE"
            ? "Credit Note"
            : c.documentType === "TAX_INVOICE"
              ? "Tax Invoice"
              : "Order Invoice";
      const docLabelAr =
        c.documentType === "PAYMENT_RECEIPT"
          ? "إيصال الدفع"
          : c.documentType === "CREDIT_NOTE"
            ? "الإشعار الدائن"
            : c.documentType === "TAX_INVOICE"
              ? "الفاتورة الضريبية"
              : "فاتورة الطلب";
      return {
        subjectEn: `${docLabelEn} Ready (${docNum}) — Order ${c.orderNumber} — Muschio`,
        subjectAr: `${docLabelAr} جاهز (${docNum}) — الطلب ${c.orderNumber} — مسكيو`,
        titleEn: `${docLabelEn} Ready (${docNum})`,
        titleAr: `${docLabelAr} جاهز (${docNum})`,
        bodyEn: `Your official ${docLabelEn.toLowerCase()} ${docNum} for order ${c.orderNumber} is now available. It is attached as a PDF when supported and can also be downloaded securely from your order page.`,
        bodyAr: `أصبح ${docLabelAr} رقم ${docNum} للطلب ${c.orderNumber} جاهزاً الآن. تم إرفاق ملف PDF حيثما يدعم المزود، كما يمكنك تنزيله بشكل آمن من صفحة الطلب.`,
        stateBadgeEn: `${docLabelEn} · ${docNum}`,
        stateBadgeAr: `${docLabelAr} · ${docNum}`,
        nextStepEn: "Keep this document for your records. You can download it again anytime from your order details page.",
        nextStepAr: "احتفظ بهذا المستند لسجلاتك، ويمكنك تنزيله في أي وقت من صفحة تفاصيل الطلب.",
        ctaLabelEn: `Download ${docLabelEn}`,
        ctaLabelAr: `تنزيل ${docLabelAr}`,
      };
    },
  },
};

export class NotificationService {
  private static hmacSecret(): string {
    return process.env.VITEST && !process.env.JWT_SECRET
      ? "vitest-local-guest-tracking-secret-32chars"
      : signingSecret("JWT_SECRET");
  }

  static signGuestTrackToken(
    orderId: string,
    orderNumber: string,
    email: string,
    epoch = 1,
    ttlHours = 168,
  ): string {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const hourBucketSec = Math.floor(Date.now() / 3600_000) * 3600;
    const expSec = hourBucketSec + Math.max(1, ttlHours) * 3600;
    const payload = `v2:${orderId}:${orderNumber}:${normalizedEmail}:${epoch}:${expSec}`;
    const sigHex = crypto.createHmac("sha256", this.hmacSecret()).update(payload).digest("hex");
    return `v2.${epoch}.${expSec}.${sigHex}`;
  }

  static verifyGuestTrackToken(
    token: string | undefined | null,
    order: { id: string; orderNumber: string; guestEmail?: string | null; guestAccessEpoch?: number | null; customer?: { email?: string | null } | null; customerId?: string | null },
  ): boolean {
    if (!token || typeof token !== "string") return false;
    const trimmed = token.trim();
    const candidateEmail = (order.guestEmail || order.customer?.email || "").trim().toLowerCase();
    if (!candidateEmail) return false;
    const currentEpoch = Number(order.guestAccessEpoch ?? 1);

    if (trimmed.startsWith("v2.")) {
      const parts = trimmed.split(".");
      if (parts.length !== 4) return false;
      const tokEpoch = Number(parts[1]);
      const tokExp = Number(parts[2]);
      const tokSig = parts[3] || "";
      if (!Number.isSafeInteger(tokEpoch) || !Number.isSafeInteger(tokExp) || tokEpoch !== currentEpoch) {
        return false;
      }
      if (tokExp < Math.floor(Date.now() / 1000)) {
        return false;
      }
      const payload = `v2:${order.id}:${order.orderNumber}:${candidateEmail}:${tokEpoch}:${tokExp}`;
      const expectedSig = crypto.createHmac("sha256", this.hmacSecret()).update(payload).digest("hex");
      const a = Buffer.from(tokSig, "utf8");
      const b = Buffer.from(expectedSig, "utf8");
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    // Legacy static HMAC support (epoch 1 only, rejected once epoch incremented/revoked)
    if (currentEpoch === 1) {
      const expectedLegacy = crypto
        .createHmac("sha256", this.hmacSecret())
        .update(`${order.id}:${order.orderNumber}:${candidateEmail}`)
        .digest("hex");
      const a = Buffer.from(trimmed, "utf8");
      const b = Buffer.from(expectedLegacy, "utf8");
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return true;
      }
    }

    return false;
  }

  static inspectGuestTrackToken(
    token: string | undefined | null,
    order: { id: string; orderNumber: string; guestEmail?: string | null; guestAccessEpoch?: number | null; customer?: { email?: string | null } | null },
  ): { valid: boolean; reason?: "EXPIRED" | "REVOKED" | "INVALID" } {
    if (!token || typeof token !== "string") return { valid: false, reason: "INVALID" };
    const trimmed = token.trim();
    if (trimmed.startsWith("v2.")) {
      const parts = trimmed.split(".");
      if (parts.length !== 4) return { valid: false, reason: "INVALID" };
      const tokEpoch = Number(parts[1]);
      const tokExp = Number(parts[2]);
      const currentEpoch = Number(order.guestAccessEpoch ?? 1);
      if (Number.isSafeInteger(tokEpoch) && tokEpoch !== currentEpoch) {
        return { valid: false, reason: "REVOKED" };
      }
      if (Number.isSafeInteger(tokExp) && tokExp < Math.floor(Date.now() / 1000)) {
        return { valid: false, reason: "EXPIRED" };
      }
    }
    return this.verifyGuestTrackToken(trimmed, order)
      ? { valid: true }
      : { valid: false, reason: "INVALID" };
  }

  static buildStorefrontBaseUrl(): string {
    const raw =
      process.env.NEXT_PUBLIC_STOREFRONT_URL ||
      process.env.STOREFRONT_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://www.muschio.ae";
    return raw.replace(/\/+$/, "");
  }

  static buildCustomerActionUrl(ctx: NotificationTemplateContext, absolute = true): string {
    if (ctx.magicLinkUrl) {
      return ctx.magicLinkUrl;
    }
    const loc = ctx.locale === "ar" ? "ar" : "en";
    const path = ctx.actionPath
      ? ctx.actionPath.startsWith("/")
        ? ctx.actionPath
        : `/${loc}/${ctx.actionPath}`
      : ctx.orderNumber
      ? (() => {
          const qs = new URLSearchParams();
          qs.set("order", ctx.orderNumber);
          if (!ctx.customerId && ctx.orderId && ctx.recipientEmail) {
            qs.set(
              "access",
              this.signGuestTrackToken(
                ctx.orderId,
                ctx.orderNumber,
                ctx.recipientEmail,
                ctx.guestAccessEpoch ?? 1,
              ),
            );
          }
          return `/${loc}/track?${qs.toString()}`;
        })()
      : `/${loc}/account`;

    return absolute ? `${this.buildStorefrontBaseUrl()}${path}` : path;
  }

  static renderTransactionalHtml(params: {
    locale: "en" | "ar";
    orderNumber: string;
    customerName: string;
    title: string;
    stateBadge: string;
    body: string;
    nextStep: string;
    ctaUrl: string;
    ctaLabel: string;
    voucherCode?: string | null;
    trackingNumber?: string | null;
    manualConfirmationReference?: string | null;
    otpCode?: string | null;
    documentNumber?: string | null;
    documentDownloadUrl?: string | null;
    pricingSummary?: OrderPricingSummary | null;
    referenceLabel?: string;
    category?: string;
  }): string {
    const e = EmailService.escapeHtml;
    const isAr = params.locale === "ar";
    const rows: Array<[string, unknown]> = [
      [params.referenceLabel || (isAr ? "رقم الطلب" : "Order number"), params.orderNumber],
      [isAr ? "رقم المستند" : "Document number", params.documentNumber],
      [isAr ? "رقم التتبع" : "Tracking number", params.trackingNumber],
      [isAr ? "رمز القسيمة" : "Voucher code", params.voucherCode],
      [isAr ? "مرجع التأكيد" : "Payment reference", params.manualConfirmationReference],
    ];
    if (params.pricingSummary) {
      const ps = params.pricingSummary;
      rows.push([
        isAr ? "المجموع الفرعي" : "Subtotal",
        formatOrderMoney(ps.subtotal, ps.currency),
      ]);
      if (ps.hasDiscount) {
        rows.push([
          formatOrderDiscountLabel(ps, params.locale),
          formatOrderMoney(ps.discount, ps.currency, { negative: true }),
        ]);
      }
      rows.push([
        isAr ? "الشحن" : "Shipping",
        ps.isFreeShipping
          ? isAr
            ? "مجاني"
            : "Free"
          : formatOrderMoney(ps.shipping, ps.currency),
      ]);
      if (ps.hasCodFee) {
        rows.push([
          isAr ? "رسوم الدفع عند الاستلام" : "COD Fee",
          formatOrderMoney(ps.codFee, ps.currency),
        ]);
      }
      rows.push([
        formatOrderVatLabel(ps, params.locale),
        formatOrderMoney(ps.tax, ps.currency),
      ]);
      rows.push([
        ps.isPaid
          ? isAr
            ? "الإجمالي المدفوع"
            : "Total Paid"
          : ps.isCod
            ? isAr
              ? "المستحق عند الاستلام"
              : "Due on Delivery"
            : isAr
              ? "الإجمالي"
              : "Total",
        formatOrderMoney(ps.total, ps.currency),
      ]);
    }
    return EmailService.renderBrandedEmail({
      locale: params.locale, title: params.title, preview: params.body,
      category: params.category || (isAr ? "تحديث الطلب" : "Order update"),
      bodyHtml: `<p style="display:inline-block;margin:0 0 20px;padding:6px 10px;background:#f5f5f3;border:1px solid #e5e5e5;border-radius:6px;font-size:13px;line-height:1.5;color:#404040;">${e(params.stateBadge)}</p>`
        + emailParagraph(isAr ? `مرحباً ${params.customerName}،` : `Hi ${params.customerName},`)
        + emailParagraph(params.body)
        + (params.otpCode ? `<div style="margin:24px 0;padding:20px;background:#f5f5f3;border:1px solid #e5e5e5;border-radius:8px;text-align:center;"><p style="margin:0 0 10px;font-size:13px;color:#666;">${isAr ? "رمز التحقق" : "Verification code"}</p><p dir="ltr" style="margin:0;font-family:monospace;font-size:28px;line-height:1.4;letter-spacing:5px;font-weight:700;color:#171717;">${e(params.otpCode)}</p></div>` : "")
        + emailDetails(rows, params.locale)
        + (params.documentDownloadUrl
          ? emailParagraph(
              isAr
                ? `رابط التنزيل الآمن للمستند (PDF): ${params.documentDownloadUrl}`
                : `Secure PDF download link: ${params.documentDownloadUrl}`,
            )
          : "")
        + `<h2 style="margin:24px 0 12px;font-size:17px;line-height:1.4;">${isAr ? "الخطوة التالية" : "What happens next"}</h2>`
        + emailParagraph(params.nextStep) + emailButton(params.ctaLabel, params.ctaUrl),
    });
  }

  /**
   * Resolves stored customer locale for an order when recorded at checkout (defaults to "en").
   */
  static async resolveOrderLocale(orderId?: string | null): Promise<"en" | "ar"> {
    if (!orderId) return "en";
    const ev = await prisma.businessEvent.findFirst({
      where: {
        aggregateType: "ORDER",
        aggregateId: orderId,
        eventName: "ORDER_CREATED",
      },
      orderBy: { createdAt: "desc" },
    }).catch(() => null);
    const loc = (ev?.payload as any)?.locale;
    return loc === "ar" ? "ar" : "en";
  }

  /**
   * Persists durable CustomerNotification + NotificationOutbox records with idempotent eventKey deduplication,
   * and triggers immediate inline dispatch without ever failing committed business operations.
   */
  static async enqueueAndDispatch(params: {
    eventType: NotificationEventType;
    eventKey: string;
    context: NotificationTemplateContext;
    dispatchNow?: boolean;
  }) {
    const def = NOTIFICATION_MATRIX[params.eventType];
    if (!def) return { outboxJob: null, customerNotification: null };

    const ctx = params.context;
    const locale: "en" | "ar" =
      ctx.locale === "ar"
        ? "ar"
        : ctx.locale === "en"
        ? "en"
        : await this.resolveOrderLocale(ctx.orderId);

    const rendered = def.render({ ...ctx, locale });
    const relativeActionUrl = this.buildCustomerActionUrl({ ...ctx, locale }, false);
    const absoluteActionUrl = this.buildCustomerActionUrl({ ...ctx, locale }, true);
    const isAr = locale === "ar";
    const subject = isAr ? rendered.subjectAr : rendered.subjectEn;
    const title = isAr ? rendered.titleAr : rendered.titleEn;
    const body = isAr ? rendered.bodyAr : rendered.bodyEn;
    const stateBadge = isAr ? rendered.stateBadgeAr : rendered.stateBadgeEn;
    const nextStep = isAr ? rendered.nextStepAr : rendered.nextStepEn;
    const ctaLabel = isAr ? rendered.ctaLabelAr : rendered.ctaLabelEn;

    let customerNotification: any = null;
    if (def.sendInAccount && ctx.customerId) {
      customerNotification = await prisma.customerNotification.upsert({
        where: { eventKey: `${params.eventKey}:inapp` },
        create: {
          customerId: ctx.customerId,
          orderId: ctx.orderId || null,
          orderNumber: ctx.orderNumber || null,
          returnRequestId: ctx.returnRequestId || null,
          supportConversationId: ctx.supportConversationId || null,
          eventType: params.eventType,
          eventKey: `${params.eventKey}:inapp`,
          titleEn: rendered.titleEn,
          titleAr: rendered.titleAr,
          bodyEn: rendered.bodyEn,
          bodyAr: rendered.bodyAr,
          actionUrl: relativeActionUrl,
          metadata: {
            stateBadgeEn: rendered.stateBadgeEn,
            stateBadgeAr: rendered.stateBadgeAr,
            trackingNumber: ctx.trackingNumber || null,
            voucherCode: ctx.voucherCode || null,
          } as Prisma.InputJsonValue,
        },
        update: {},
      }).catch((err) => {
        console.error("[NotificationService] CustomerNotification upsert failed:", err);
        return null;
      });
    }

    let outboxJob: any = null;
    const cleanEmail = String(ctx.recipientEmail || "").trim().toLowerCase();
    if (def.sendEmail && cleanEmail) {
      const pricingSummary =
        ctx.pricing && (params.eventType === "ORDER_PLACED" || params.eventType === "PAYMENT_CONFIRMED")
          ? computeOrderPricingSummary(ctx.pricing)
          : null;
      const htmlBody = this.renderTransactionalHtml({
        locale,
        orderNumber: params.eventType === "SUPPORT_HUMAN_REPLY" ? ctx.conversationCode || ctx.orderNumber : ctx.orderNumber,
        referenceLabel: params.eventType === "SUPPORT_HUMAN_REPLY" ? (isAr ? "مرجع الدعم" : "Support reference") : undefined,
        category: params.eventType === "SUPPORT_HUMAN_REPLY" ? (isAr ? "دعم العملاء" : "Customer support") : undefined,
        customerName: cleanPublicText(ctx.customerName, isAr ? "عميلنا العزيز" : "Esteemed Client"),
        title,
        stateBadge,
        body,
        nextStep,
        ctaUrl: absoluteActionUrl,
        ctaLabel,
        voucherCode: ctx.voucherCode,
        trackingNumber: ctx.trackingNumber,
        manualConfirmationReference: ctx.manualConfirmationReference,
        otpCode: ctx.otpCode,
        documentNumber: ctx.documentNumber,
        documentDownloadUrl: ctx.documentDownloadUrl,
        pricingSummary,
      });
      const textBody = EmailService.stripHtmlToText(htmlBody);

      outboxJob = await prisma.notificationOutbox.upsert({
        where: { eventKey: `${params.eventKey}:email` },
        create: {
          eventKey: `${params.eventKey}:email`,
          orderId: ctx.orderId || null,
          orderNumber: ctx.orderNumber || null,
          customerId: ctx.customerId || null,
          channel: "EMAIL",
          eventType: params.eventType,
          locale,
          recipientEmail: cleanEmail,
          subject,
          htmlBody,
          textBody,
          state: "QUEUED",
          nextRetryAt: new Date(),
          payload: {
            actionUrl: relativeActionUrl,
            returnRequestId: ctx.returnRequestId || null,
            supportConversationId: ctx.supportConversationId || null,
            documentId: ctx.documentId || null,
            documentNumber: ctx.documentNumber || null,
            documentType: ctx.documentType || null,
          } as Prisma.InputJsonValue,
        },
        update: {},
      }).catch((err) => {
        console.error("[NotificationService] NotificationOutbox upsert failed:", err);
        return null;
      });

      if (outboxJob && params.dispatchNow !== false) {
        outboxJob = await this.dispatchOutboxJob(outboxJob.id);
      }
    }

    return { customerNotification, outboxJob };
  }

  /**
   * Attempts delivery for a single outbox job with atomic claim lock and backoff calculation.
   */
  static async dispatchOutboxJob(jobId: string) {
    const claim = await prisma.notificationOutbox.updateMany({
      where: {
        id: jobId,
        state: { in: ["QUEUED", "FAILED", "SKIPPED"] },
      },
      data: {
        state: "SENDING",
      },
    });

    const job = await prisma.notificationOutbox.findUnique({ where: { id: jobId } });
    if (!job || claim.count === 0) return job;

    const attempt = job.attemptCount + 1;
    if (!job.recipientEmail || !job.subject || !job.htmlBody) {
      return prisma.notificationOutbox.update({
        where: { id: job.id },
        data: {
          state: "FAILED",
          attemptCount: attempt,
          lastError: "Missing email recipient, subject, or content",
          nextRetryAt: null,
        },
      });
    }

    const payload = (job.payload && typeof job.payload === "object" ? job.payload : {}) as Record<string, any>;
    const attachments: Array<{ filename: string; content: Buffer; contentType: string; disposition: "attachment" }> = [];
    if (payload.documentId) {
      try {
        const { BillingDocumentService } = await import("./billing-document.service.js");
        const pdfDoc = await BillingDocumentService.getDocumentPdf(String(payload.documentId), job.orderId || undefined);
        if (pdfDoc?.buffer) {
          attachments.push({
            filename: pdfDoc.filename,
            content: pdfDoc.buffer,
            contentType: "application/pdf",
            disposition: "attachment",
          });
        }
      } catch (attErr) {
        console.warn("[NotificationService] Could not attach billing PDF (falling back to secure link):", attErr);
      }
    }

    const res = await EmailService.sendEmail({
      to: job.recipientEmail,
      subject: job.subject,
      html: job.htmlBody,
      text: job.textBody || undefined,
      replyTo: EmailService.getReplyToEmail(),
      headers: {
        "X-Muschio-Outbox-Id": job.id,
        "X-Muschio-Event-Type": job.eventType,
      },
      ...(attachments.length > 0 ? { attachments } : {}),
    });

    if (res.success && res.simulated) {
      return prisma.notificationOutbox.update({
        where: { id: job.id },
        data: {
          state: "SKIPPED",
          attemptCount: attempt,
          provider: "none",
          providerMessageId: res.id || null,
          lastError: res.message || "Simulation mode: live SMTP or SendGrid credentials required",
          nextRetryAt: null,
        },
      });
    }

    if (res.success) {
      const normalizedMsgId = res.id ? String(res.id).replace(/^<|>$/g, "").trim() : null;
      return prisma.notificationOutbox.update({
        where: { id: job.id },
        data: {
          state: "PROVIDER_ACCEPTED",
          attemptCount: attempt,
          provider: res.provider || "smtp",
          providerMessageId: normalizedMsgId,
          sentAt: new Date(),
          nextRetryAt: null,
          lastError: null,
        },
      });
    }

    const delaySeconds = Math.min(3600, 60 * Math.pow(2, Math.max(0, attempt - 1)));
    const exhausted = attempt >= job.maxAttempts;
    return prisma.notificationOutbox.update({
      where: { id: job.id },
      data: {
        state: exhausted ? "FAILED" : "QUEUED",
        attemptCount: attempt,
        provider: res.provider || "smtp",
        lastError: String(res.error || "Delivery failed").slice(0, 1000),
        nextRetryAt: exhausted ? null : new Date(Date.now() + delaySeconds * 1000),
      },
    });
  }

  /**
   * Processes due retry jobs in strict per-order chronological order.
   */
  static async processPendingOutbox(limit = 20) {
    if (applicationEnvironment() !== "production" && !process.env.VITEST) return [];
    const due = await prisma.notificationOutbox.findMany({
      where: {
        state: "QUEUED",
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: new Date() } }],
      },
      orderBy: [{ orderId: "asc" }, { createdAt: "asc" }],
      take: Math.max(1, Math.min(100, limit)),
    });

    const results = [];
    for (const job of due) {
      results.push(await this.dispatchOutboxJob(job.id));
    }
    return results;
  }

  static async adminRetryOutboxJob(jobId: string) {
    if (EmailService.deliveryMode() === "disabled" && !process.env.VITEST) {
      throw new ApiError(403, "LOCAL_OUTBOX_DISABLED", "Email delivery is disabled in this environment.");
    }
    const existing = await prisma.notificationOutbox.findUnique({ where: { id: jobId } });
    if (!existing) throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification job not found");
    if (existing.state === "DELIVERED") {
      throw new ApiError(409, "ALREADY_DELIVERED", "Email is already confirmed delivered.");
    }
    await prisma.notificationOutbox.update({
      where: { id: jobId },
      data: {
        state: "QUEUED",
        nextRetryAt: new Date(),
      },
    });
    return this.dispatchOutboxJob(jobId);
  }

  /**
   * Verifies SendGrid ECDSA or generic HMAC-SHA256 email webhook signatures and reconciles delivery/bounce status.
   * Fails closed if signature verification key is absent or invalid.
   */
  static async handleEmailDeliveryWebhook(params: {
    rawBody: Buffer;
    headers: Record<string, string | null | undefined>;
  }) {
    const sgSignature = params.headers["x-twilio-email-event-webhook-signature"];
    const sgTimestamp = params.headers["x-twilio-email-event-webhook-timestamp"];
    const hmacSig = params.headers["x-muschio-email-signature"];

    if (sgSignature && sgTimestamp) {
      const publicKeyPem = process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;
      if (!publicKeyPem) {
        throw new ApiError(503, "EMAIL_WEBHOOK_UNCONFIGURED", "SendGrid webhook verification key is not configured");
      }
      const payload = Buffer.concat([Buffer.from(sgTimestamp, "utf8"), params.rawBody]);
      const formattedKey = publicKeyPem.includes("BEGIN PUBLIC KEY")
        ? publicKeyPem
        : `-----BEGIN PUBLIC KEY-----\n${publicKeyPem}\n-----END PUBLIC KEY-----`;
      const verifier = crypto.createVerify("sha256");
      verifier.update(payload);
      verifier.end();
      const verified = verifier.verify(formattedKey, Buffer.from(sgSignature, "base64"));
      if (!verified) {
        throw new ApiError(401, "INVALID_SIGNATURE", "Invalid SendGrid email webhook signature");
      }
    } else if (hmacSig) {
      const secret = process.env.EMAIL_WEBHOOK_SECRET;
      if (!secret) {
        throw new ApiError(503, "EMAIL_WEBHOOK_UNCONFIGURED", "Email webhook verification secret is not configured");
      }
      const expected = crypto.createHmac("sha256", secret).update(params.rawBody).digest("hex");
      const provided = hmacSig.replace(/^sha256=/i, "").trim();
      const a = Buffer.from(provided, "utf8");
      const b = Buffer.from(expected, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        throw new ApiError(401, "INVALID_SIGNATURE", "Invalid email webhook HMAC signature");
      }
    } else {
      throw new ApiError(401, "MISSING_SIGNATURE", "Email webhook signature header is required");
    }

    const parsed = JSON.parse(params.rawBody.toString("utf8"));
    const events: any[] = Array.isArray(parsed) ? parsed : [parsed];
    let updatedCount = 0;

    for (const ev of events) {
      const rawMsgId = ev.sg_message_id || ev.message_id || ev.providerMessageId || ev.outboxId;
      if (!rawMsgId) continue;
      const cleanMsgId = (String(rawMsgId).split(".")[0] || "").replace(/^<|>$/g, "").trim();
      const eventName = String(ev.event || ev.type || "").toLowerCase();

      const job = await prisma.notificationOutbox.findFirst({
        where: {
          OR: [
            { id: String(ev.outboxId || "") },
            { providerMessageId: cleanMsgId },
            { providerMessageId: { startsWith: cleanMsgId } },
          ],
        },
      });
      if (!job) continue;

      if (eventName === "delivered" || eventName === "email.delivered") {
        await prisma.notificationOutbox.update({
          where: { id: job.id },
          data: {
            state: "DELIVERED",
            deliveredAt: new Date(),
            lastError: null,
          },
        });
        updatedCount++;
      } else if (["bounce", "bounced", "dropped", "blocked", "email.bounced"].includes(eventName)) {
        await prisma.notificationOutbox.update({
          where: { id: job.id },
          data: {
            state: "BOUNCED",
            lastError: String(ev.reason || ev.response || eventName).slice(0, 1000),
          },
        });
        updatedCount++;
      }
    }

    return { processedEvents: events.length, updatedCount };
  }

  /**
   * Notifies offline/idle customer on human support reply with 15-minute cooldown deduplication per conversation.
   */
  static async notifyHumanSupportReply(params: {
    conversation: {
      id: string;
      conversationCode: string;
      customerId?: string | null;
      guestName?: string | null;
      guestEmail?: string | null;
      orderId?: string | null;
      orderNumber?: string | null;
      customer?: { email?: string | null; firstName?: string | null; lastName?: string | null } | null;
    };
    messageId: string;
    staffName: string;
    body: string;
  }) {
    const recipientEmail =
      params.conversation.customer?.email || params.conversation.guestEmail || null;
    const customerName = params.conversation.customer
      ? `${params.conversation.customer.firstName || ""} ${params.conversation.customer.lastName || ""}`.trim()
      : params.conversation.guestName || "Client";

    // Deduplicate email blast if another support reply email was sent for this conversation within 15 min
    const recentEmail = await prisma.notificationOutbox.findFirst({
      where: {
        eventType: "SUPPORT_HUMAN_REPLY",
        createdAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
        payload: {
          path: ["supportConversationId"],
          equals: params.conversation.id,
        },
      },
    }).catch(() => null);

    const locale = await this.resolveOrderLocale(params.conversation.orderId);
    const ctx: NotificationTemplateContext = {
      orderId: params.conversation.orderId,
      orderNumber: params.conversation.orderNumber || params.conversation.conversationCode,
      customerId: params.conversation.customerId,
      customerName,
      recipientEmail: recentEmail ? null : recipientEmail,
      supportConversationId: params.conversation.id,
      conversationCode: params.conversation.conversationCode,
      staffName: params.staffName,
      messagePreview: params.body.slice(0, 240),
      locale,
      actionPath: params.conversation.orderNumber
        ? undefined
        : `/${locale}/${params.conversation.customerId ? "account" : "contact"}`,
    };

    return this.enqueueAndDispatch({
      eventType: "SUPPORT_HUMAN_REPLY",
      eventKey: `support:${params.conversation.id}:msg:${params.messageId}`,
      context: ctx,
      dispatchNow: !recentEmail,
    });
  }

  /**
   * Helper: notify directly from a loaded Order row (avoids duplicate order mapping at call sites).
   */
  static async notifyOrderEvent(params: {
    eventType: NotificationEventType;
    eventKey: string;
    order: any;
    extra?: Partial<NotificationTemplateContext>;
    dispatchNow?: boolean;
  }) {
    const ord = params.order;
    if (!ord) return null;
    const recipientEmail =
      ord.guestEmail || ord.customer?.email || ord.shippingAddress?.email || null;
    const customerName =
      ord.shippingAddress?.fullName ||
      (ord.customer ? `${ord.customer.firstName || ""} ${ord.customer.lastName || ""}`.trim() : "") ||
      "Client";

    let pricing: OrderPricingInput | null = null;
    if (params.eventType === "ORDER_PLACED" || params.eventType === "PAYMENT_CONFIRMED") {
      let snapshotPayload: any = null;
      if (ord.id && (prisma as any).businessEvent?.findFirst) {
        const ev = await prisma.businessEvent
          .findFirst({
            where: {
              aggregateType: "ORDER",
              aggregateId: ord.id,
              eventName: "ORDER_PRICING_SNAPSHOT",
            },
            orderBy: { createdAt: "desc" },
          })
          .catch(() => null);
        if (ev?.payload && typeof ev.payload === "object") {
          snapshotPayload = ev.payload;
        }
      }
      const primaryPayment =
        (ord.payments || []).find((p: any) => p.status === "CAPTURED") ||
        (ord.payments || [])[0] ||
        null;
      pricing = {
        currency: ord.currency || "AED",
        subtotal: ord.subtotal ?? snapshotPayload?.subtotal ?? ord.totalAmount,
        discountAmount: ord.discountAmount ?? snapshotPayload?.discountAmount ?? 0,
        discountCode: snapshotPayload?.discountCode ?? ord.discountCode ?? null,
        discountLabelEn: snapshotPayload?.discountLabelEn ?? ord.discountLabelEn ?? null,
        discountLabelAr: snapshotPayload?.discountLabelAr ?? ord.discountLabelAr ?? null,
        discountType: snapshotPayload?.discountType ?? ord.discountType ?? null,
        appliedDiscounts: snapshotPayload?.appliedDiscounts ?? ord.appliedPromotions ?? null,
        shippingAmount: ord.shippingAmount ?? snapshotPayload?.shippingAmount ?? 0,
        codFeeAmount: snapshotPayload?.codFeeAmount ?? ord.codFeeAmount ?? null,
        taxAmount: ord.taxAmount ?? snapshotPayload?.taxAmount ?? null,
        taxRatePercent: snapshotPayload?.taxRatePercent ?? ord.taxRatePercent ?? null,
        taxInclusive: snapshotPayload?.taxInclusive ?? ord.taxInclusive ?? true,
        totalAmount: ord.totalAmount,
        paymentMethod: primaryPayment?.provider ?? ord.paymentMethod ?? null,
        paymentStatus: primaryPayment?.status ?? ord.paymentStatus ?? null,
        status: ord.status ?? null,
        shippingAddress: ord.shippingAddress || null,
        market: ord.market || null,
      };
    }

    return this.enqueueAndDispatch({
      eventType: params.eventType,
      eventKey: params.eventKey,
      dispatchNow: params.dispatchNow,
      context: {
        orderId: ord.id,
        orderNumber: ord.orderNumber,
        customerId: ord.customerId || null,
        customerName,
        recipientEmail,
        amount: ord.totalAmount,
        currency: ord.currency || "AED",
        guestAccessEpoch: ord.guestAccessEpoch ?? 1,
        pricing,
        ...(params.extra || {}),
      },
    });
  }
}
