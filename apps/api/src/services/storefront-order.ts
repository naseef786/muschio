import { NotificationService } from "./notification.service";

export function storefrontOrder(order: any) {
  const toFiniteNumber = (value: unknown, fallback = 0) => {
    const number = typeof value === "number" ? value : Number(value);
    return Number.isFinite(number) ? number : fallback;
  };

  const payment =
    (order.payments || []).find((p: any) => p.status === "CAPTURED") ||
    (order.payments || [])[0];

  const paymentEvent = (payment?.events?.[0]?.payload as any) || null;

  const cardBrand =
    paymentEvent?.cardBrand ||
    (payment?.gatewayReference?.toLowerCase().includes("visa")
      ? "VISA"
      : payment?.gatewayReference?.toLowerCase().includes("mastercard")
        ? "MASTERCARD"
        : payment?.gatewayReference?.toLowerCase().includes("amex")
          ? "AMEX"
          : null);

  const cardLast4 =
    paymentEvent?.cardLast4 ||
    payment?.gatewayReference?.match(/_(\d{4})_/)?.[1] ||
    null;

  const shipment = order.fulfillments?.[0]?.shipments?.[0];
  const trackingNumber = shipment?.trackingNumber || order.trackingNumber || null;
  const carrier = shipment?.carrier || order.carrier || null;
  const shipmentStatus = shipment?.status || null;
  const isOutForDeliveryActive =
    shipmentStatus === "OUT_FOR_DELIVERY" &&
    !["DELIVERED", "CANCELLED", "REFUNDED"].includes(String(order.status || "").toUpperCase());
  const deliveryAgent = isOutForDeliveryActive && shipment?.deliveryAgentName
    ? {
        name: shipment.deliveryAgentName,
        phone: shipment.deliveryAgentPhone || null,
        vehicle: shipment.deliveryAgentVehicle || null,
        window: shipment.deliveryWindow || null,
        outForDeliveryAt: shipment.outForDeliveryAt
          ? new Date(shipment.outForDeliveryAt).toISOString()
          : null,
      }
    : null;

  const refundEvents = (order.payments || []).flatMap((p: any) =>
    (p.events || [])
      .filter((ev: any) =>
        ["REFUND_SUCCEEDED", "REFUND_PENDING", "REFUND_FAILED", "MANUAL_REFUND_CONFIRMED"].includes(ev.eventType),
      )
      .map((ev: any) => ({
        status:
          ev.eventType === "REFUND_SUCCEEDED"
            ? "SUCCEEDED"
            : ev.eventType === "MANUAL_REFUND_CONFIRMED"
              ? "MANUAL_CONFIRMED"
              : ev.eventType === "REFUND_PENDING"
                ? "PENDING"
                : "FAILED",
        amount: toFiniteNumber(ev.payload?.amount),
        currency: p.currency || order.currency || "AED",
        method: p.provider || "MANUAL",
        providerConfirmed: ev.eventType === "REFUND_SUCCEEDED",
        reference: ev.payload?.refundId || ev.payload?.confirmationReference || null,
        error: ev.payload?.error || null,
        createdAt: ev.createdAt ? new Date(ev.createdAt).toISOString() : undefined,
      })),
  );
  const totalRefunded = refundEvents
    .filter((r: any) => r.status === "SUCCEEDED" || r.status === "MANUAL_CONFIRMED")
    .reduce((sum: number, r: any) => sum + r.amount, 0);
  const pendingRefundAmount = refundEvents
    .filter((r: any) => r.status === "PENDING")
    .reduce((sum: number, r: any) => sum + r.amount, 0);

  const subtotalNum = toFiniteNumber(order.subtotal, toFiniteNumber(order.totalAmount));
  const discountNum = toFiniteNumber(order.discountAmount, 0);
  const shippingNum = toFiniteNumber(order.shippingAmount, 0);
  const totalNum = toFiniteNumber(order.totalAmount);
  const rawCodFee = Number((totalNum - (subtotalNum - discountNum + shippingNum)).toFixed(2));
  const codFeeAmount =
    payment?.provider === "CASH_ON_DELIVERY" && rawCodFee > 0.01 ? rawCodFee : 0;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    currency: order.currency || "AED",
    subtotal: subtotalNum,
    discountAmount: discountNum,
    ...(order.discountCode !== undefined ? { discountCode: order.discountCode } : {}),
    ...(order.discountLabelEn !== undefined ? { discountLabelEn: order.discountLabelEn } : {}),
    ...(order.discountLabelAr !== undefined ? { discountLabelAr: order.discountLabelAr } : {}),
    ...(order.discountType !== undefined ? { discountType: order.discountType } : {}),
    taxAmount: toFiniteNumber(order.taxAmount),
    ...(order.taxRatePercent !== undefined && order.taxRatePercent !== null
      ? { taxRatePercent: toFiniteNumber(order.taxRatePercent) }
      : {}),
    ...(order.taxInclusive !== undefined ? { taxInclusive: Boolean(order.taxInclusive) } : {}),
    shippingAmount: shippingNum,
    codFeeAmount,
    totalAmount: totalNum,
    ...(Array.isArray(order.appliedPromotions) ? { appliedPromotions: order.appliedPromotions } : {}),
    ...(order.notificationStatus !== undefined ? { notificationStatus: order.notificationStatus } : {}),
    ...(order.accessMode ? { accessMode: order.accessMode } : {}),
    receiptUrl: `/api/v1/orders/${encodeURIComponent(order.orderNumber)}/receipt`,
    paymentStatus: payment?.status || (["PAID", "FULFILLING", "SHIPPED", "DELIVERED"].includes(order.status) ? "CAPTURED" : "PENDING"),
    paymentMethod: payment?.provider || (order.status === "PAID" ? "CREDIT_CARD" : null),
    paymentDetails: payment
      ? {
          provider: payment.provider,
          status: payment.status,
          gatewayReference: payment.gatewayReference,
          brand: cardBrand,
          last4: cardLast4,
          cardHolder: paymentEvent?.cardHolder || order.shippingAddress?.fullName || null,
          receiptUrl: paymentEvent?.receiptUrl || null,
          paidAt: paymentEvent?.paidAt || payment.updatedAt || payment.createdAt,
        }
      : null,
    payments: order.payments || [],
    customerName: order.shippingAddress?.fullName || order.customer?.name || null,
    customerEmail: order.shippingAddress?.email || order.guestEmail || order.customer?.email || null,
    customerPhone: order.shippingAddress?.phone || order.customer?.phone || null,
    carrier,
    trackingNumber,
    shipmentStatus,
    deliveryAgent,
    refundSummary: {
      totalRefunded: Number(totalRefunded.toFixed(2)),
      pendingRefundAmount: Number(pendingRefundAmount.toFixed(2)),
      refunds: refundEvents,
    },
    shippingAddress: order.shippingAddress || null,
    createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : undefined,
    updatedAt: order.updatedAt ? new Date(order.updatedAt).toISOString() : undefined,
    returnRequests: (order.returnRequests || []).map((ret: any) => {
      const meta = (ret.metadata && typeof ret.metadata === "object" ? ret.metadata : {}) as any;
      return {
        id: ret.id,
        returnNumber: ret.returnNumber,
        orderId: ret.orderId,
        status: ret.status,
        reason: ret.reason,
        requestedAction: ret.requestedAction,
        refundAmount: meta.refundedAmount ?? meta.approvedRefundAmount ?? (ret.refundAmount ? toFiniteNumber(ret.refundAmount) : null),
        refundStatus: meta.refundStatus || null,
        voucherCode: meta.voucherCode || null,
        customerDecisionNote: meta.customerDecisionNote || null,
        pickup: meta.pickup || null,
        evidenceImages: Array.isArray(meta.evidenceImages) ? meta.evidenceImages : [],
        trackingNumber: meta.pickup?.trackingNumber || ret.trackingNumber || null,
        carrier: meta.pickup?.carrier || ret.carrier || null,
        createdAt: ret.createdAt ? new Date(ret.createdAt).toISOString() : undefined,
        updatedAt: ret.updatedAt ? new Date(ret.updatedAt).toISOString() : undefined,
        items: (ret.items || []).map((it: any) => ({
          id: it.id,
          orderItemId: it.orderItemId,
          quantity: it.quantity,
          reason: it.reason,
          condition: it.condition || it.inspection?.condition || null,
          disposition: it.disposition || it.inspection?.disposition || null,
          refundApproved: it.inspection?.refundApproved ?? null,
          productNameEn: it.orderItem?.productNameEn || it.orderItem?.variant?.product?.nameEn || null,
          productNameAr: it.orderItem?.productNameAr || it.orderItem?.variant?.product?.nameAr || null,
          image: it.orderItem?.image || it.orderItem?.variant?.product?.images?.[0] || null,
        })),
      };
    }),
    items: (order.items || []).map((item: any) => ({
      id: item.id,
      productNameEn: item.productNameEn,
      productNameAr: item.productNameAr,
      quantity: item.quantity,
      sizeLabel: item.sizeLabel,
      totalPrice: toFiniteNumber(
        item.totalPrice,
        toFiniteNumber(item.unitPrice) * toFiniteNumber(item.quantity, 1),
      ),
      image: item.image || item.product?.images?.[0] || null,
      slug: item.slug || item.product?.slug || null,
      brandName: item.brandName || item.product?.brand?.nameEn || null,
      unitPrice: item.unitPrice == null ? null : toFiniteNumber(item.unitPrice),
      ...(item.originalUnitPrice !== undefined ? { originalUnitPrice: item.originalUnitPrice == null ? null : toFiniteNumber(item.originalUnitPrice) } : {}),
      ...(item.originalTotalPrice !== undefined ? { originalTotalPrice: item.originalTotalPrice == null ? null : toFiniteNumber(item.originalTotalPrice) } : {}),
    })),
  };
}

export function storefrontCheckoutOrder(order: any) {
  const email = order.guestEmail || order.customer?.email;
  return {
    ...storefrontOrder(order),
    ...(email
      ? {
          trackingToken: NotificationService.signGuestTrackToken(
            order.id,
            order.orderNumber,
            email,
            order.guestAccessEpoch ?? 1,
          ),
        }
      : {}),
  };
}
