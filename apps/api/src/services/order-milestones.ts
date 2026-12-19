export interface RawBusinessEvent {
  id: string;
  eventName: string;
  payload: unknown;
  createdAt: Date | string;
}

export interface RawShipment {
  id?: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  status?: string | null;
  shippedAt?: Date | string | null;
  outForDeliveryAt?: Date | string | null;
  deliveredAt?: Date | string | null;
  deliveryAgentName?: string | null;
  deliveryAgentPhone?: string | null;
  deliveryAgentVehicle?: string | null;
  deliveryWindow?: string | null;
}

export interface RawPayment {
  id?: string;
  status?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  provider?: string | null;
  updatedAt?: Date | string | null;
  createdAt?: Date | string | null;
  events?: Array<{
    id?: string;
    eventType: string;
    payload?: unknown;
    createdAt?: Date | string;
  }>;
}

export interface CustomerMilestoneEvent {
  id: string;
  milestoneKey: string;
  status: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  timestamp: string | null;
  completed: boolean;
  carrier?: string | null;
  trackingNumber?: string | null;
  sortRank: number;
}

export interface OrderMilestoneResult {
  events: CustomerMilestoneEvent[];
  currentStage:
    | "PLACED"
    | "PAYMENT_FAILED"
    | "PAID"
    | "PREPARING"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "REFUNDED";
  stepStates: {
    placed: "completed" | "current" | "upcoming";
    preparing: "completed" | "current" | "upcoming" | "stopped";
    shipped: "completed" | "current" | "upcoming" | "stopped";
    delivered: "completed" | "current" | "upcoming" | "stopped";
  };
}

const STAGE_RANK = {
  PLACED: 10,
  PAYMENT_FAILED: 15,
  PAID: 20,
  PREPARING: 30,
  SHIPPED: 40,
  OUT_FOR_DELIVERY: 43,
  DELIVERY_ATTEMPT: 45,
  DELIVERED: 50,
  CANCELLED: 60,
  CANCELLATION_EVENT: 58,
  REFUND_PENDING: 65,
  REFUND_FAILED: 66,
  REFUND_COMPLETED: 70,
  RETURN: 75,
  NOTE: 80,
  OTHER: 90,
} as const;

function toIsoOrNull(value?: Date | string | null): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function cleanCarrier(value?: string | null): string | null {
  const s = String(value || "").trim();
  return s ? s.replace(/_/g, " ") : null;
}

function normalizeStatusFromEvent(eventName: string, payload: Record<string, unknown>): string {
  const explicit = typeof payload.newStatus === "string" ? payload.newStatus.toUpperCase().trim() : "";
  if (explicit) return explicit;
  if (eventName.startsWith("ORDER_")) return eventName.slice(6);
  return eventName;
}

/**
 * Single authoritative mapping from Order + Fulfillment/Shipment + Payment + BusinessEvent rows
 * into deduplicated, logically ordered customer-facing milestones.
 *
 * Guarantees:
 * - Never emits duplicate Preparing / Shipped / Delivered entries for a single shipment.
 * - Preserves legitimate distinct events (multiple shipments, partial refunds, customer notes).
 * - Never marks an unrecorded milestone as confirmed and never invents historical timestamps.
 * - A PAID order awaiting fulfillment never appears as Preparing.
 * - A CANCELLED order stops progressing toward delivery.
 */
export function buildOrderMilestones(params: {
  order: {
    id: string;
    orderNumber: string;
    status: string;
    currency?: string | null;
    totalAmount?: number | string | null;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
    carrier?: string | null;
    trackingNumber?: string | null;
    payments?: RawPayment[];
    fulfillments?: Array<{ id?: string; status?: string | null; shipments?: RawShipment[] }>;
  };
  businessEvents: RawBusinessEvent[];
  isAdmin?: boolean;
}): OrderMilestoneResult {
  const { order, businessEvents, isAdmin = false } = params;
  const status = String(order.status || "PENDING").toUpperCase();
  const currency = String(order.currency || "AED").toUpperCase();
  const totalAmountNum = Number(order.totalAmount ?? 0);

  const allShipments: RawShipment[] = (order.fulfillments || []).flatMap(
    (f) => f.shipments || [],
  );
  const primaryShipment = allShipments[0] || null;
  const hasMultipleShipments =
    allShipments.length > 1 ||
    new Set(allShipments.map((s) => s.trackingNumber).filter(Boolean)).size > 1;

  // Map keyed by milestoneKey so equivalent events merge cleanly instead of duplicating
  const merged = new Map<string, CustomerMilestoneEvent>();
  const upsert = (ev: CustomerMilestoneEvent) => {
    const existing = merged.get(ev.milestoneKey);
    if (!existing) {
      merged.set(ev.milestoneKey, ev);
      return;
    }
    // Prefer reliable non-null timestamp (earliest confirmed event time for milestone start)
    const nextTimestamp = existing.timestamp && ev.timestamp
      ? new Date(ev.timestamp).getTime() < new Date(existing.timestamp).getTime()
        ? ev.timestamp
        : existing.timestamp
      : existing.timestamp || ev.timestamp;

    merged.set(ev.milestoneKey, {
      ...existing,
      timestamp: nextTimestamp,
      carrier: existing.carrier || ev.carrier || null,
      trackingNumber: existing.trackingNumber || ev.trackingNumber || null,
      descriptionEn:
        ev.trackingNumber && !existing.trackingNumber
          ? ev.descriptionEn
          : existing.descriptionEn || ev.descriptionEn,
      descriptionAr:
        ev.trackingNumber && !existing.trackingNumber
          ? ev.descriptionAr
          : existing.descriptionAr || ev.descriptionAr,
      completed: existing.completed || ev.completed,
    });
  };

  // 1. Order Placed (always backed by order.createdAt)
  upsert({
    id: `evt_created_${order.id}`,
    milestoneKey: "PLACED",
    status: "PENDING",
    titleEn: "Order Placed",
    titleAr: "تم استلام الطلب",
    descriptionEn: `Order #${order.orderNumber} has been received.`,
    descriptionAr: `تم استلام طلبك رقم #${order.orderNumber}.`,
    timestamp: toIsoOrNull(order.createdAt),
    completed: true,
    sortRank: STAGE_RANK.PLACED,
  });

  // 2. Payment confirmation / failure (authoritative payment or ORDER_PAID event)
  const payments = order.payments || [];
  const capturedPayment = payments.find((p) => p.status === "CAPTURED");
  const paidBusinessEvent = businessEvents.find((e) => e.eventName === "ORDER_PAID");
  const previouslyPaid = payments.some((p) =>
    ["REFUNDED", "PARTIALLY_REFUNDED"].includes(String(p.status || "")),
  );
  const paymentConfirmed =
    Boolean(capturedPayment) ||
    Boolean(paidBusinessEvent) ||
    previouslyPaid ||
    ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED"].includes(status);

  if (paymentConfirmed) {
    const paidPayload = (paidBusinessEvent?.payload || {}) as Record<string, unknown>;
    const paidTs =
      toIsoOrNull(paidPayload.paidAt as string | undefined) ||
      toIsoOrNull(paidBusinessEvent?.createdAt) ||
      null;
    upsert({
      id: paidBusinessEvent?.id || `evt_paid_${order.id}`,
      milestoneKey: "PAID",
      status: "PAID",
      titleEn: "Payment Confirmed",
      titleAr: "تم تأكيد الدفع",
      descriptionEn: `Payment of ${currency} ${totalAmountNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} confirmed.`,
      descriptionAr: `تم تأكيد استلام مبلغ ${totalAmountNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}.`,
      timestamp: paidTs,
      completed: true,
      sortRank: STAGE_RANK.PAID,
    });
  } else if (status === "PAYMENT_FAILED") {
    const failEvent = businessEvents.find((e) => e.eventName === "PAYMENT_FAILED" || e.eventName === "ORDER_PAYMENT_FAILED");
    upsert({
      id: failEvent?.id || `evt_payment_failed_${order.id}`,
      milestoneKey: "PAYMENT_FAILED",
      status: "PAYMENT_FAILED",
      titleEn: "Payment Failed",
      titleAr: "فشل الدفع",
      descriptionEn: "We could not complete payment for this order.",
      descriptionAr: "تعذر إتمام الدفع لهذا الطلب.",
      timestamp: toIsoOrNull(failEvent?.createdAt),
      completed: true,
      sortRank: STAGE_RANK.PAYMENT_FAILED,
    });
  }

  // 3. Process BusinessEvents into canonical milestones
  for (const event of businessEvents) {
    const payload = (event.payload || {}) as Record<string, unknown>;
    if (!isAdmin && (event.eventName === "ORDER_INTERNAL_NOTE" || payload.isInternal)) continue;
    if (
      [
        "GUEST_RECOVERY_CHALLENGE_CREATED",
        "GUEST_RECOVERY_VERIFIED",
        "ORDER_CREATED",
        "ORDER_ACCESS_REVOKED",
        "ORDER_PAID", // already mapped above
      ].includes(event.eventName)
    ) {
      continue;
    }

    const derivedStatus = normalizeStatusFromEvent(event.eventName, payload);
    const evTs = toIsoOrNull(event.createdAt);
    const carrier = cleanCarrier((payload.carrier as string | undefined) || null);
    const trackingNumber =
      typeof payload.trackingNumber === "string" && payload.trackingNumber.trim()
        ? payload.trackingNumber.trim()
        : null;

    if (event.eventName === "ORDER_FULFILLING" || derivedStatus === "FULFILLING") {
      upsert({
        id: event.id,
        milestoneKey: "PREPARING",
        status: "FULFILLING",
        titleEn: "Preparing",
        titleAr: "جاري التجهيز",
        descriptionEn: "Your items are being prepared for shipping.",
        descriptionAr: "نقوم الآن بتجهيز وتغليف طلبك بعناية.",
        timestamp: evTs,
        completed: true,
        sortRank: STAGE_RANK.PREPARING,
      });
      continue;
    }

    if (
      event.eventName === "ORDER_SHIPPED" ||
      event.eventName === "ORDER_DISPATCHED" ||
      event.eventName === "SHIPMENT_DISPATCHED" ||
      derivedStatus === "SHIPPED"
    ) {
      const key =
        hasMultipleShipments && trackingNumber ? `SHIPPED:${trackingNumber}` : "SHIPPED";
      const trk = trackingNumber || (!hasMultipleShipments ? primaryShipment?.trackingNumber || order.trackingNumber || null : null);
      const car = carrier || (!hasMultipleShipments ? cleanCarrier(primaryShipment?.carrier || order.carrier) : null);
      upsert({
        id: event.id,
        milestoneKey: key,
        status: "SHIPPED",
        titleEn: hasMultipleShipments && trk ? `Shipped (${trk})` : "Shipped",
        titleAr: hasMultipleShipments && trk ? `تم الشحن (${trk})` : "تم الشحن",
        descriptionEn: `Handed over to ${car || "Courier"}${trk ? ` (Tracking: ${trk})` : ""}.`,
        descriptionAr: `تم تسليم الشحنة لشركة التوصيل${trk ? ` برقم تتبع: ${trk}` : ""}.`,
        timestamp: evTs || (!hasMultipleShipments ? toIsoOrNull(primaryShipment?.shippedAt) : null),
        completed: true,
        carrier: car,
        trackingNumber: trk,
        sortRank: STAGE_RANK.SHIPPED,
      });
      continue;
    }

    if (
      event.eventName === "ORDER_DELIVERED" ||
      event.eventName === "SHIPMENT_DELIVERED" ||
      derivedStatus === "DELIVERED"
    ) {
      const key =
        hasMultipleShipments && trackingNumber ? `DELIVERED:${trackingNumber}` : "DELIVERED";
      upsert({
        id: event.id,
        milestoneKey: key,
        status: "DELIVERED",
        titleEn: hasMultipleShipments && trackingNumber ? `Delivered (${trackingNumber})` : "Delivered",
        titleAr: hasMultipleShipments && trackingNumber ? `تم التوصيل (${trackingNumber})` : "تم التوصيل",
        descriptionEn: "Your order has been delivered.",
        descriptionAr: "تم توصيل طلبك بنجاح.",
        timestamp: evTs || (!hasMultipleShipments ? toIsoOrNull(primaryShipment?.deliveredAt) : null),
        completed: true,
        trackingNumber,
        sortRank: STAGE_RANK.DELIVERED,
      });
      continue;
    }

    if (event.eventName === "ORDER_CANCELLED" || derivedStatus === "CANCELLED") {
      const reason = typeof payload.reason === "string" && payload.reason.trim() ? payload.reason.trim() : null;
      upsert({
        id: event.id,
        milestoneKey: "CANCELLED",
        status: "CANCELLED",
        titleEn: "Order Cancelled",
        titleAr: "تم إلغاء الطلب",
        descriptionEn: reason
          ? `This order was cancelled. Reason: ${reason}`
          : "This order was cancelled before preparation started.",
        descriptionAr: reason
          ? `تم إلغاء هذا الطلب. السبب: ${reason}`
          : "تم إلغاء هذا الطلب قبل بدء التجهيز.",
        timestamp: evTs,
        completed: true,
        sortRank: STAGE_RANK.CANCELLED,
      });
      continue;
    }

    if (event.eventName === "SHIPMENT_OUT_FOR_DELIVERY") {
      const hideAgentPhone = !isAdmin && (status === "DELIVERED" || status === "CANCELLED" || status === "REFUNDED");
      const agentName = typeof payload.deliveryAgentName === "string" ? payload.deliveryAgentName.trim() : "";
      const agentPhone = !hideAgentPhone && typeof payload.deliveryAgentPhone === "string" ? payload.deliveryAgentPhone.trim() : "";
      const deliveryWindow = typeof payload.deliveryWindow === "string" ? payload.deliveryWindow.trim() : "";
      const partsEn = [
        agentName ? `Delivery agent: ${agentName}` : "Your order is out for delivery.",
        agentPhone ? `Phone: ${agentPhone}` : "",
        deliveryWindow ? `Window: ${deliveryWindow}` : "",
      ].filter(Boolean);
      const partsAr = [
        agentName ? `المندوب: ${agentName}` : "طلبك خرج للتوصيل الآن.",
        agentPhone ? `الهاتف: ${agentPhone}` : "",
        deliveryWindow ? `الوقت المتوقع: ${deliveryWindow}` : "",
      ].filter(Boolean);
      upsert({
        id: event.id,
        milestoneKey: `OUT_FOR_DELIVERY:${String(payload.shipmentId || primaryShipment?.id || order.id)}`,
        status: "OUT_FOR_DELIVERY",
        titleEn: "Out for Delivery",
        titleAr: "خارج للتوصيل",
        descriptionEn: partsEn.join(" · "),
        descriptionAr: partsAr.join(" · "),
        timestamp: evTs,
        completed: true,
        carrier,
        trackingNumber,
        sortRank: STAGE_RANK.OUT_FOR_DELIVERY,
      });
      continue;
    }

    if (event.eventName === "DELIVERY_ATTEMPT_RECORDED") {
      const reason = typeof payload.reason === "string" ? payload.reason.trim() : "Delivery attempt update.";
      upsert({
        id: event.id,
        milestoneKey: `DELIVERY_ATTEMPT:${event.id}`,
        status: "DELIVERY_ATTEMPT",
        titleEn: "Delivery Attempt Update",
        titleAr: "تحديث محاولة التوصيل",
        descriptionEn: reason,
        descriptionAr: reason,
        timestamp: evTs,
        completed: true,
        sortRank: STAGE_RANK.DELIVERY_ATTEMPT,
      });
      continue;
    }

    if (event.eventName === "ORDER_CUSTOMER_NOTE" || event.eventName === "ORDER_INTERNAL_NOTE") {
      const note = typeof payload.note === "string" ? payload.note.trim() : "";
      if (!note) continue;
      upsert({
        id: event.id,
        milestoneKey: `NOTE:${event.id}`,
        status: event.eventName === "ORDER_INTERNAL_NOTE" ? "INTERNAL_NOTE" : "NOTE",
        titleEn: event.eventName === "ORDER_INTERNAL_NOTE" ? "Internal Staff Note" : "Order Update",
        titleAr: event.eventName === "ORDER_INTERNAL_NOTE" ? "ملاحظة داخلية" : "تحديث على الطلب",
        descriptionEn: note,
        descriptionAr: note,
        timestamp: evTs,
        completed: true,
        sortRank: STAGE_RANK.NOTE,
      });
      continue;
    }

    if (event.eventName === "ORDER_REFUNDED_STORE_CREDIT" || event.eventName === "ORDER_REFUND_RECORDED" || event.eventName === "ORDER_REFUND_PENDING_MANUAL") {
      // Handled with payment refund events below if present; otherwise preserve distinct event
      const evStatus = String(payload.status || payload.refundState || "").toUpperCase();
      const amount = Number(payload.amount ?? 0);
      const refId = String(payload.refundId || payload.voucherCode || event.id);
      const isPending = evStatus === "PENDING" || evStatus === "PENDING_REFUND" || event.eventName === "ORDER_REFUND_PENDING_MANUAL";
      upsert({
        id: event.id,
        milestoneKey: `REFUND:${refId}:${isPending ? "PENDING" : "COMPLETED"}`,
        status: isPending ? "REFUND_PENDING" : "REFUNDED",
        titleEn: isPending ? "Refund Pending" : "Refund Completed",
        titleAr: isPending ? "الاسترداد قيد الإجراء" : "تم استرداد المبلغ",
        descriptionEn: amount > 0
          ? isPending
            ? `Refund of ${currency} ${amount.toFixed(2)} is pending processing.`
            : `Refund of ${currency} ${amount.toFixed(2)} has been completed.`
          : isPending
            ? "Your refund is pending processing."
            : "Your refund has been completed.",
        descriptionAr: amount > 0
          ? isPending
            ? `جاري معالجة استرداد مبلغ ${amount.toFixed(2)} ${currency}.`
            : `تم إكمال استرداد مبلغ ${amount.toFixed(2)} ${currency}.`
          : isPending
            ? "الاسترداد قيد المعالجة."
            : "تم إكمال استرداد المبلغ.",
        timestamp: evTs,
        completed: !isPending,
        sortRank: isPending ? STAGE_RANK.REFUND_PENDING : STAGE_RANK.REFUND_COMPLETED,
      });
      continue;
    }

    // Ignore redundant CANCELLATION_APPROVED / ORDER_STATUS_CHANGED that duplicate canonical milestones
    if (["ORDER_STATUS_CHANGED", "CANCELLATION_APPROVED"].includes(event.eventName)) {
      continue;
    }

    if (event.eventName === "CANCELLATION_REQUESTED" || event.eventName === "CANCELLATION_REJECTED") {
      upsert({
        id: event.id,
        milestoneKey: `CANCEL_EVENT:${event.id}`,
        status: event.eventName,
        titleEn: event.eventName === "CANCELLATION_REQUESTED" ? "Cancellation Requested" : "Cancellation Request Declined",
        titleAr: event.eventName === "CANCELLATION_REQUESTED" ? "تم طلب الإلغاء" : "تعذر قبول طلب الإلغاء",
        descriptionEn: typeof payload.reason === "string" ? payload.reason : event.eventName.replace(/_/g, " "),
        descriptionAr: typeof payload.reason === "string" ? payload.reason : "تحديث على طلب الإلغاء.",
        timestamp: evTs,
        completed: true,
        sortRank: STAGE_RANK.CANCELLATION_EVENT,
      });
      continue;
    }

    // Default fallback for any other legitimate audit/status event
    const detail =
      typeof payload.message === "string"
        ? payload.message
        : typeof payload.reason === "string"
          ? payload.reason
          : `Order update recorded.`;
    upsert({
      id: event.id,
      milestoneKey: `EVENT:${event.id}`,
      status: derivedStatus,
      titleEn: event.eventName.replace(/_/g, " "),
      titleAr: "تحديث حالة الطلب",
      descriptionEn: detail,
      descriptionAr: "تم تسجيل تحديث جديد على حالة الطلب.",
      timestamp: evTs,
      completed: true,
      sortRank: STAGE_RANK.OTHER,
    });
  }

  // 4. Merge authoritative Shipment records (without duplicating ORDER_SHIPPED / ORDER_DELIVERED)
  for (const shp of allShipments) {
    const trk = shp.trackingNumber?.trim() || null;
    const car = cleanCarrier(shp.carrier);
    const shpStatus = String(shp.status || "").toUpperCase();
    const shipKey = hasMultipleShipments && trk ? `SHIPPED:${trk}` : "SHIPPED";
    if (shp.shippedAt || ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"].includes(shpStatus)) {
      upsert({
        id: `shp_shipped_${shp.id || trk || order.id}`,
        milestoneKey: shipKey,
        status: "SHIPPED",
        titleEn: hasMultipleShipments && trk ? `Shipped (${trk})` : "Shipped",
        titleAr: hasMultipleShipments && trk ? `تم الشحن (${trk})` : "تم الشحن",
        descriptionEn: `Handed over to ${car || "Courier"}${trk ? ` (Tracking: ${trk})` : ""}.`,
        descriptionAr: `تم تسليم الشحنة لشركة التوصيل${trk ? ` برقم تتبع: ${trk}` : ""}.`,
        timestamp: toIsoOrNull(shp.shippedAt),
        completed: true,
        carrier: car,
        trackingNumber: trk,
        sortRank: STAGE_RANK.SHIPPED,
      });
    }
    if (shp.deliveredAt || shpStatus === "DELIVERED") {
      const delKey = hasMultipleShipments && trk ? `DELIVERED:${trk}` : "DELIVERED";
      upsert({
        id: `shp_delivered_${shp.id || trk || order.id}`,
        milestoneKey: delKey,
        status: "DELIVERED",
        titleEn: hasMultipleShipments && trk ? `Delivered (${trk})` : "Delivered",
        titleAr: hasMultipleShipments && trk ? `تم التوصيل (${trk})` : "تم التوصيل",
        descriptionEn: "Your order has been delivered.",
        descriptionAr: "تم توصيل طلبك بنجاح.",
        timestamp: toIsoOrNull(shp.deliveredAt),
        completed: true,
        trackingNumber: trk,
        sortRank: STAGE_RANK.DELIVERED,
      });
    }
  }

  // 5. Ensure current authoritative status is reflected when no BusinessEvent exists (do NOT invent timestamps!)
  if (["FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED"].includes(status) && !merged.has("PREPARING")) {
    upsert({
      id: `evt_fulfilling_${order.id}`,
      milestoneKey: "PREPARING",
      status: "FULFILLING",
      titleEn: "Preparing",
      titleAr: "جاري التجهيز",
      descriptionEn: "Your items are being prepared for shipping.",
      descriptionAr: "نقوم الآن بتجهيز وتغليف طلبك بعناية.",
      timestamp: null,
      completed: true,
      sortRank: STAGE_RANK.PREPARING,
    });
  }
  if (["SHIPPED", "DELIVERED"].includes(status) && !Array.from(merged.keys()).some((k) => k === "SHIPPED" || k.startsWith("SHIPPED:"))) {
    const trk = primaryShipment?.trackingNumber || order.trackingNumber || null;
    const car = cleanCarrier(primaryShipment?.carrier || order.carrier);
    upsert({
      id: `evt_shipped_${order.id}`,
      milestoneKey: "SHIPPED",
      status: "SHIPPED",
      titleEn: "Shipped",
      titleAr: "تم الشحن",
      descriptionEn: `Handed over to ${car || "Courier"}${trk ? ` (Tracking: ${trk})` : ""}.`,
      descriptionAr: `تم تسليم الشحنة لشركة التوصيل${trk ? ` برقم تتبع: ${trk}` : ""}.`,
      timestamp: toIsoOrNull(primaryShipment?.shippedAt),
      completed: true,
      carrier: car,
      trackingNumber: trk,
      sortRank: STAGE_RANK.SHIPPED,
    });
  }
  if (status === "DELIVERED" && !Array.from(merged.keys()).some((k) => k === "DELIVERED" || k.startsWith("DELIVERED:"))) {
    upsert({
      id: `evt_delivered_${order.id}`,
      milestoneKey: "DELIVERED",
      status: "DELIVERED",
      titleEn: "Delivered",
      titleAr: "تم التوصيل",
      descriptionEn: "Your order has been delivered.",
      descriptionAr: "تم توصيل طلبك بنجاح.",
      timestamp: toIsoOrNull(primaryShipment?.deliveredAt),
      completed: true,
      sortRank: STAGE_RANK.DELIVERED,
    });
  }
  if (status === "CANCELLED" && !merged.has("CANCELLED")) {
    upsert({
      id: `evt_cancelled_${order.id}`,
      milestoneKey: "CANCELLED",
      status: "CANCELLED",
      titleEn: "Order Cancelled",
      titleAr: "تم إلغاء الطلب",
      descriptionEn: "This order has been cancelled.",
      descriptionAr: "تم إلغاء هذا الطلب.",
      timestamp: null,
      completed: true,
      sortRank: STAGE_RANK.CANCELLED,
    });
  }

  // 6. Include legitimate Payment Refund events (preserving distinct partial refunds)
  for (const pay of payments) {
    for (const ev of pay.events || []) {
      if (!["REFUND_SUCCEEDED", "REFUND_PENDING", "REFUND_FAILED", "MANUAL_REFUND_CONFIRMED"].includes(ev.eventType)) {
        continue;
      }
      const p = (ev.payload || {}) as Record<string, unknown>;
      const refId = String(p.refundId || p.confirmationReference || ev.id || pay.id || "refund");
      const amount = Number(p.amount ?? 0);
      const payCur = String(pay.currency || currency).toUpperCase();
      const isPending = ev.eventType === "REFUND_PENDING";
      const isFailed = ev.eventType === "REFUND_FAILED";
      upsert({
        id: ev.id || `pay_refund_${refId}`,
        milestoneKey: `REFUND:${refId}:${ev.eventType}`,
        status: isPending ? "REFUND_PENDING" : isFailed ? "REFUND_FAILED" : "REFUNDED",
        titleEn: isPending ? "Refund Pending" : isFailed ? "Refund Failed" : "Refund Completed",
        titleAr: isPending ? "الاسترداد قيد الإجراء" : isFailed ? "تعذر الاسترداد" : "تم استرداد المبلغ",
        descriptionEn: amount > 0
          ? isPending
            ? `Refund of ${payCur} ${amount.toFixed(2)} is pending with your payment provider.`
            : isFailed
              ? `Refund of ${payCur} ${amount.toFixed(2)} could not be completed automatically.`
              : `Refund of ${payCur} ${amount.toFixed(2)} has been completed.`
          : "Refund status updated.",
        descriptionAr: amount > 0
          ? isPending
            ? `جاري معالجة استرداد مبلغ ${amount.toFixed(2)} ${payCur}.`
            : isFailed
              ? `تعذر إكمال استرداد مبلغ ${amount.toFixed(2)} ${payCur} تلقائياً.`
              : `تم إكمال استرداد مبلغ ${amount.toFixed(2)} ${payCur}.`
          : "تم تحديث حالة الاسترداد.",
        timestamp: toIsoOrNull(ev.createdAt),
        completed: !isPending && !isFailed,
        sortRank: isPending
          ? STAGE_RANK.REFUND_PENDING
          : isFailed
            ? STAGE_RANK.REFUND_FAILED
            : STAGE_RANK.REFUND_COMPLETED,
      });
    }
  }

  if (
    status === "REFUNDED" &&
    !Array.from(merged.values()).some((e) => e.status === "REFUNDED")
  ) {
    upsert({
      id: `evt_refunded_${order.id}`,
      milestoneKey: "REFUND:ORDER",
      status: "REFUNDED",
      titleEn: "Refund Completed",
      titleAr: "تم استرداد المبلغ",
      descriptionEn: "Your payment has been refunded.",
      descriptionAr: "تم استرداد مبلغ الدفع.",
      timestamp: null,
      completed: true,
      sortRank: STAGE_RANK.REFUND_COMPLETED,
    });
  }

  // Sort logically by lifecycle rank first, then by reliable timestamp
  const events = Array.from(merged.values()).sort((a, b) => {
    if (a.sortRank !== b.sortRank) return a.sortRank - b.sortRank;
    if (a.timestamp && b.timestamp) {
      return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    }
    if (a.timestamp) return -1;
    if (b.timestamp) return 1;
    return a.id.localeCompare(b.id);
  });

  // Compute canonical current stage and progress stepper states
  const currentStage: OrderMilestoneResult["currentStage"] =
    status === "CANCELLED"
      ? "CANCELLED"
      : status === "REFUNDED"
        ? "REFUNDED"
        : status === "DELIVERED"
          ? "DELIVERED"
          : status === "SHIPPED" || status === "PARTIALLY_SHIPPED"
            ? "SHIPPED"
            : status === "FULFILLING"
              ? "PREPARING"
              : status === "PAID"
                ? "PAID"
                : status === "PAYMENT_FAILED"
                  ? "PAYMENT_FAILED"
                  : "PLACED";

  const isStopped = status === "CANCELLED" || status === "REFUNDED" || status === "PAYMENT_FAILED";
  const hasPreparing = merged.has("PREPARING");
  const hasShipped = Array.from(merged.keys()).some((k) => k === "SHIPPED" || k.startsWith("SHIPPED:"));
  const hasDelivered = Array.from(merged.keys()).some((k) => k === "DELIVERED" || k.startsWith("DELIVERED:"));

  const stepStates: OrderMilestoneResult["stepStates"] = isStopped
    ? {
        placed: "completed",
        preparing: hasPreparing ? "completed" : "stopped",
        shipped: hasShipped ? "completed" : "stopped",
        delivered: hasDelivered ? "completed" : "stopped",
      }
    : currentStage === "DELIVERED"
      ? { placed: "completed", preparing: "completed", shipped: "completed", delivered: "completed" }
      : currentStage === "SHIPPED"
        ? { placed: "completed", preparing: "completed", shipped: "current", delivered: "upcoming" }
        : currentStage === "PREPARING"
          ? { placed: "completed", preparing: "current", shipped: "upcoming", delivered: "upcoming" }
          : // PLACED or PAID awaiting fulfillment: Preparing MUST be "upcoming" (never active/completed)
            { placed: "current", preparing: "upcoming", shipped: "upcoming", delivered: "upcoming" };

  return { events, currentStage, stepStates };
}
