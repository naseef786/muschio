import { OrderStatus, Prisma, ShipmentCarrier, ShipmentStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import { InventoryService } from "./inventory.service";
import { LoyaltyService } from "./loyalty.service";
import { PromotionService } from "./promotion.service";

const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["PAYMENT_PENDING", "AUTHORIZED", "PAID", "FULFILLING", "PAYMENT_FAILED", "CANCELLED"],
  PAYMENT_PENDING: ["AUTHORIZED", "PAID", "PAYMENT_FAILED", "CANCELLED"],
  AUTHORIZED: ["PAID", "CANCELLED", "PAYMENT_FAILED"],
  PAID: ["FULFILLING", "SHIPPED", "CANCELLED", "REFUNDED"],
  FULFILLING: ["SHIPPED", "CANCELLED", "REFUNDED"],
  PARTIALLY_SHIPPED: ["SHIPPED", "DELIVERED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  PAYMENT_FAILED: ["PENDING", "PAYMENT_PENDING", "CANCELLED"],
  CANCELLED: [],
  REFUNDED: [],
};

export interface LifecycleActor {
  type: "ADMIN" | "CUSTOMER" | "SYSTEM";
  id?: string | null;
  label: string;
}

const SELF_SERVICE_CANCELLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "PENDING",
  "PAYMENT_PENDING",
  "AUTHORIZED",
  "PAYMENT_FAILED",
  "PAID",
]);

export interface CancellationEligibility {
  canCancel: boolean;
  reasonCode:
    | "ELIGIBLE"
    | "ALREADY_CANCELLED"
    | "PREPARATION_STARTED"
    | "ALREADY_DISPATCHED"
    | "ALREADY_REFUNDED"
    | "POLICY_DISABLED";
  hasCapturedPayment: boolean;
  refundOutcome: "REFUND_WILL_BE_INITIATED" | "NO_PAYMENT_CAPTURED" | "PENDING_REVIEW";
  messageEn: string;
  messageAr: string;
}

export class OrderLifecycleService {
  static canTransition(from: OrderStatus, to: OrderStatus): boolean {
    if (from === to) return true;
    return (ALLOWED_ORDER_TRANSITIONS[from] || []).includes(to);
  }

  /**
   * Authoritative server-side check for whether a customer can self-cancel an order right now.
   * Paid orders are cancellable while status is PAID. Cancellation closes once FULFILLING begins.
   */
  static getCustomerCancellationEligibility(
    order: {
      status: OrderStatus | string;
      customerId?: string | null;
      payments?: Array<{ status?: string | null }>;
      fulfillments?: Array<{ status?: string | null }>;
    },
    opts?: { allowGuestCancellationBeforeDispatch?: boolean },
  ): CancellationEligibility {
    const status = String(order.status || "").toUpperCase() as OrderStatus;
    const payments = order.payments || [];
    const fulfillments = order.fulfillments || [];
    const hasCapturedPayment = payments.some((p) => p.status === "CAPTURED");
    const hasDispatchedFulfillment = fulfillments.some(
      (f) => f.status === "DISPATCHED" || f.status === "DELIVERED",
    );
    const hasStartedFulfillment = fulfillments.some(
      (f) => f.status === "PROCESSING" || f.status === "PACKED",
    );

    if (status === "CANCELLED") {
      return {
        canCancel: false,
        reasonCode: "ALREADY_CANCELLED",
        hasCapturedPayment,
        refundOutcome: hasCapturedPayment ? "PENDING_REVIEW" : "NO_PAYMENT_CAPTURED",
        messageEn: "This order has already been cancelled.",
        messageAr: "تم إلغاء هذا الطلب بالفعل.",
      };
    }

    if (status === "REFUNDED") {
      return {
        canCancel: false,
        reasonCode: "ALREADY_REFUNDED",
        hasCapturedPayment,
        refundOutcome: "PENDING_REVIEW",
        messageEn: "This order has already been refunded.",
        messageAr: "تم استرداد قيمة هذا الطلب بالفعل.",
      };
    }

    if (
      ["SHIPPED", "PARTIALLY_SHIPPED", "DELIVERED"].includes(status) ||
      hasDispatchedFulfillment
    ) {
      return {
        canCancel: false,
        reasonCode: "ALREADY_DISPATCHED",
        hasCapturedPayment,
        refundOutcome: "NO_PAYMENT_CAPTURED",
        messageEn: "This order has already shipped and can no longer be cancelled online. You may request a return after delivery.",
        messageAr: "تم شحن هذا الطلب بالفعل ولا يمكن إلغاؤه عبر الموقع. يمكنك طلب استرجاع بعد التوصيل.",
      };
    }

    if (status === "FULFILLING" || hasStartedFulfillment) {
      return {
        canCancel: false,
        reasonCode: "PREPARATION_STARTED",
        hasCapturedPayment,
        refundOutcome: hasCapturedPayment ? "PENDING_REVIEW" : "NO_PAYMENT_CAPTURED",
        messageEn: "Preparation has started for this order, so online cancellation is no longer available. Please contact support if you need help.",
        messageAr: "بدأ تجهيز هذا الطلب بالفعل، لذلك لم يعد الإلغاء المباشر متاحاً. يرجى التواصل مع الدعم عند الحاجة.",
      };
    }

    const isUnpaidPending = status === "PAYMENT_PENDING" && !hasCapturedPayment;
    if (
      !order.customerId &&
      !isUnpaidPending &&
      opts?.allowGuestCancellationBeforeDispatch === false
    ) {
      return {
        canCancel: false,
        reasonCode: "POLICY_DISABLED",
        hasCapturedPayment,
        refundOutcome: hasCapturedPayment ? "PENDING_REVIEW" : "NO_PAYMENT_CAPTURED",
        messageEn: "Online guest cancellation is currently disabled. Please contact support to cancel your order.",
        messageAr: "إلغاء طلبات الضيوف عبر الموقع غير متاح حالياً. يرجى التواصل مع الدعم لإلغاء الطلب.",
      };
    }

    if (!SELF_SERVICE_CANCELLABLE_STATUSES.has(status)) {
      return {
        canCancel: false,
        reasonCode: "PREPARATION_STARTED",
        hasCapturedPayment,
        refundOutcome: "NO_PAYMENT_CAPTURED",
        messageEn: "This order can no longer be cancelled online.",
        messageAr: "لم يعد بالإمكان إلغاء هذا الطلب عبر الموقع.",
      };
    }

    return {
      canCancel: true,
      reasonCode: "ELIGIBLE",
      hasCapturedPayment,
      refundOutcome: hasCapturedPayment ? "REFUND_WILL_BE_INITIATED" : "NO_PAYMENT_CAPTURED",
      messageEn: hasCapturedPayment
        ? "You can cancel this order now. Your payment will be queued for refund and reserved stock will be released."
        : "You can cancel this order now. No payment has been captured and reserved stock will be released.",
      messageAr: hasCapturedPayment
        ? "يمكنك إلغاء هذا الطلب الآن. سيتم بدء إجراءات استرداد المبلغ وإرجاع المخزون المحجوز."
        : "يمكنك إلغاء هذا الطلب الآن. لم يتم خصم أي مبلغ وسيتم تحرير المخزون المحجوز.",
    };
  }

  /**
   * Releases active reservations OR restores sealed stock for an order cancelled BEFORE physical dispatch.
   * Guarded by StockLedger reference check so repeating cancellation never double-restores inventory.
   */
  private static async restoreUnshippedStockInTx(
    tx: Prisma.TransactionClient,
    order: { id: string; orderNumber: string; items: Array<{ variantId: string; quantity: number }> },
    reason: string,
  ) {
    // 1. Release any still-uncommitted holds (inventory + promotion/coupon/voucher redemptions)
    await InventoryService.releaseOrderReservations(order.id, tx);
    await PromotionService.releaseOrderRedemptions(order.id, tx);

    // 2. Check if inventory was previously committed via FULFILLMENT_DISPATCH
    const dispatchedEntries = await tx.stockLedger.findMany({
      where: {
        referenceId: order.id,
        referenceType: "ORDER_FULFILLMENT",
        movementType: "FULFILLMENT_DISPATCH",
      },
    });
    if (dispatchedEntries.length === 0) return { restoredCount: 0 };

    // 3. Guard idempotency: never restore twice for the same order cancellation
    const alreadyRestored = await tx.stockLedger.findFirst({
      where: {
        referenceId: order.id,
        referenceType: "ORDER_CANCELLATION_RESTORE",
      },
    });
    if (alreadyRestored) return { restoredCount: 0 };

    const warehouse = await tx.warehouse.findFirst();
    let restoredCount = 0;
    for (const item of order.items) {
      await tx.$queryRaw`SELECT id FROM "Inventory" WHERE "variantId" = ${item.variantId} FOR UPDATE`;
      await tx.inventory.update({
        where: { variantId: item.variantId },
        data: { sealedQuantity: { increment: item.quantity } },
      }).catch(() => null);
      if (warehouse) {
        await tx.stockLedger.create({
          data: {
            warehouseId: warehouse.id,
            variantId: item.variantId,
            movementType: "RESERVATION_RELEASED",
            quantity: item.quantity,
            referenceType: "ORDER_CANCELLATION_RESTORE",
            referenceId: order.id,
            notes: `Pre-dispatch cancellation stock restored for ${order.orderNumber}: ${reason}`,
          },
        });
      }
      restoredCount += item.quantity;
    }
    return { restoredCount };
  }

  /**
   * Server-authoritative Admin status transition (fulfil, pack, ship, deliver, pre-dispatch cancel).
   * Enforces transition graph, row locking, payment capture guards, and honest manual tracking.
   */
  static async adminTransitionOrderStatus(params: {
    orderId?: string;
    orderNumber?: string;
    status: string;
    reason?: string;
    trackingNumber?: string;
    carrier?: string;
    actor: LifecycleActor;
  }) {
    const targetStatus = String(params.status || "").toUpperCase().trim() as OrderStatus;
    if (!Object.keys(ALLOWED_ORDER_TRANSITIONS).includes(targetStatus)) {
      throw new ApiError(400, "INVALID_STATUS", `Unsupported order status: ${params.status}`);
    }

    return prisma.$transaction(async (tx) => {
      const lookup = await tx.order.findFirst({
        where: {
          OR: [
            ...(params.orderId ? [{ id: params.orderId }] : []),
            ...(params.orderNumber ? [{ orderNumber: params.orderNumber }] : []),
          ],
        },
        select: { id: true },
      });
      if (!lookup) {
        throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      }

      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${lookup.id} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: lookup.id },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          payments: { orderBy: { createdAt: "desc" } },
          fulfillments: { include: { shipments: true, items: true } },
        },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

      const previousStatus = order.status;
      if (!this.canTransition(previousStatus, targetStatus)) {
        throw new ApiError(
          409,
          "INVALID_STATE_TRANSITION",
          `Cannot transition order from ${previousStatus} to ${targetStatus}.`,
        );
      }

      const isCodOrder =
        order.payments.some((p) => p.provider === "CASH_ON_DELIVERY") ||
        order.payments.length === 0;
      const hasCaptured = order.payments.some((p) => p.status === "CAPTURED");

      // Payment gate for fulfilment & delivery
      if (["PAID", "FULFILLING", "SHIPPED", "DELIVERED"].includes(targetStatus)) {
        if (!hasCaptured && !isCodOrder) {
          throw new ApiError(
            409,
            "PAYMENT_REQUIRED",
            "This order cannot advance until the payment provider confirms payment capture.",
          );
        }
        if (isCodOrder && (targetStatus === "PAID" || targetStatus === "DELIVERED")) {
          const pendingCod = order.payments.find((p) => p.status !== "CAPTURED");
          if (pendingCod) {
            await tx.payment.update({
              where: { id: pendingCod.id },
              data: { status: "CAPTURED" },
            });
            await tx.paymentEvent.create({
              data: {
                paymentId: pendingCod.id,
                eventType: "COD_PAYMENT_CONFIRMED",
                payload: { confirmedBy: params.actor.label, status: targetStatus },
              },
            });
          }
        }
        // Ensure inventory is committed safely (no-op if already committed)
        const activeRes = await tx.inventoryReservation.count({
          where: { orderId: order.id, isReleased: false },
        });
        if (activeRes > 0) {
          await InventoryService.commitOrderInventory(order.id, tx);
        }
      }

      // Fulfilling: create or update Fulfillment to PACKED / PROCESSING
      if (targetStatus === "FULFILLING") {
        let fulfillment = order.fulfillments[0];
        if (!fulfillment) {
          const warehouse = await tx.warehouse.findFirst();
          if (!warehouse) {
            throw new ApiError(409, "WAREHOUSE_MISSING", "No warehouse configured for fulfilment");
          }
          await tx.fulfillment.create({
            data: {
              orderId: order.id,
              warehouseId: warehouse.id,
              fulfillmentNumber: `FUL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
              status: "PACKED",
              items: {
                create: order.items.map((it) => ({ orderItemId: it.id, quantity: it.quantity })),
              },
            },
          });
        } else if (fulfillment.status === "PENDING" || fulfillment.status === "PROCESSING") {
          await tx.fulfillment.update({
            where: { id: fulfillment.id },
            data: { status: "PACKED" },
          });
        }
      }

      // Dispatched: require non-empty manual tracking or generate internal dispatch ref explicitly marked manual
      if (targetStatus === "SHIPPED") {
        const cleanTracking = (params.trackingNumber || "").trim();
        let fulfillment = order.fulfillments[0];
        if (!fulfillment) {
          const warehouse = await tx.warehouse.findFirst();
          if (!warehouse) {
            throw new ApiError(409, "WAREHOUSE_MISSING", "No warehouse configured for dispatch");
          }
          fulfillment = await tx.fulfillment.create({
            data: {
              orderId: order.id,
              warehouseId: warehouse.id,
              fulfillmentNumber: `FUL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
              status: "DISPATCHED",
              items: {
                create: order.items.map((it) => ({ orderItemId: it.id, quantity: it.quantity })),
              },
            },
            include: { shipments: true, items: true },
          });
        } else {
          await tx.fulfillment.update({
            where: { id: fulfillment.id },
            data: { status: "DISPATCHED" },
          });
        }

        const existingShipment = fulfillment.shipments?.[0];
        const finalCarrier = ((params.carrier || existingShipment?.carrier || "LOCAL_COURIER") as ShipmentCarrier);
        const finalTracking =
          cleanTracking ||
          existingShipment?.trackingNumber ||
          `MAN-UAE-${order.orderNumber.replace(/[^0-9]/g, "").slice(-6) || Date.now().toString().slice(-6)}`;

        if (existingShipment) {
          await tx.shipment.update({
            where: { id: existingShipment.id },
            data: {
              carrier: finalCarrier,
              trackingNumber: finalTracking,
              status: "IN_TRANSIT",
              shippedAt: existingShipment.shippedAt || new Date(),
            },
          });
        } else {
          await tx.shipment.create({
            data: {
              fulfillmentId: fulfillment.id,
              carrier: finalCarrier,
              trackingNumber: finalTracking,
              status: "IN_TRANSIT",
              shippedAt: new Date(),
              estimatedDelivery: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
            },
          });
        }
      }

      // Delivered: sync fulfillment & shipment completion timestamps
      if (targetStatus === "DELIVERED") {
        for (const ful of order.fulfillments) {
          await tx.fulfillment.update({
            where: { id: ful.id },
            data: { status: "DELIVERED" },
          });
          for (const shp of ful.shipments || []) {
            await tx.shipment.update({
              where: { id: shp.id },
              data: { status: "DELIVERED", deliveredAt: shp.deliveredAt || new Date() },
            });
          }
        }
      }

      // Admin Cancellation (only permitted before dispatch!)
      let refundState: string | undefined;
      if (targetStatus === "CANCELLED") {
        const hasDispatched =
          previousStatus === "SHIPPED" ||
          previousStatus === "DELIVERED" ||
          order.fulfillments.some((f) => f.status === "DISPATCHED" || f.status === "DELIVERED");
        if (hasDispatched) {
          throw new ApiError(
            409,
            "ALREADY_DISPATCHED",
            "Order has already been dispatched and cannot be cancelled. Use delivery failure or return workflow.",
          );
        }
        await this.restoreUnshippedStockInTx(tx, order, params.reason || "Admin cancellation");
        for (const ful of order.fulfillments) {
          await tx.fulfillment.update({
            where: { id: ful.id },
            data: { status: "CANCELLED" },
          });
        }
        const primaryPayment = order.payments[0];
        if (primaryPayment?.status === "CAPTURED") {
          refundState = "PENDING_REFUND";
        } else if (primaryPayment && ["INITIATED", "REQUIRES_ACTION", "AUTHORIZED"].includes(primaryPayment.status)) {
          await tx.payment.update({
            where: { id: primaryPayment.id },
            data: { status: "CANCELLED" },
          });
          await LoyaltyService.refundOrderRedemption(order.id, tx);
          refundState = "NOT_APPLICABLE";
        } else {
          await LoyaltyService.refundOrderRedemption(order.id, tx);
          refundState = "NOT_APPLICABLE";
        }
      }

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: { status: targetStatus },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          payments: { orderBy: { createdAt: "desc" }, include: { events: { orderBy: { createdAt: "desc" } } } },
          fulfillments: { include: { shipments: true, items: true } },
          returnRequests: { include: { items: true } },
        },
      });

      const eventName = targetStatus === "CANCELLED" ? "ORDER_CANCELLED" : `ORDER_${targetStatus}`;
      await tx.businessEvent.create({
        data: {
          eventName,
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            previousStatus,
            newStatus: targetStatus,
            reason: params.reason || `Status updated to ${targetStatus}`,
            carrier: params.carrier,
            trackingNumber: params.trackingNumber,
            refundState,
            cancellationState: targetStatus === "CANCELLED" ? "COMPLETED" : undefined,
            actorType: params.actor.type,
            actorId: params.actor.id || null,
            actorLabel: params.actor.label,
            updatedAt: new Date().toISOString(),
          },
        },
      });

      if (params.actor.type === "ADMIN" && params.actor.id) {
        await tx.auditLog.create({
          data: {
            adminUserId: params.actor.id,
            action: eventName,
            resourceType: "ORDER",
            resourceId: order.id,
            diff: {
              previousStatus,
              newStatus: targetStatus,
              reason: params.reason,
              trackingNumber: params.trackingNumber,
              carrier: params.carrier,
            },
          },
        }).catch(() => null);
      }

      if (targetStatus === "DELIVERED") {
        await LoyaltyService.awardOrderPoints(updatedOrder.id, tx).catch(() => null);
      }

      return updatedOrder;
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Marks an order's shipment as OUT_FOR_DELIVERY and records delivery agent details.
   * Allowed only while the order is SHIPPED or PARTIALLY_SHIPPED.
   */
  static async markOutForDelivery(params: {
    orderId: string;
    shipmentId?: string;
    agentName: string;
    agentPhone: string;
    vehicleInfo?: string | null;
    deliveryWindow?: string | null;
    note?: string | null;
    actor: LifecycleActor;
  }) {
    const cleanName = String(params.agentName || "").trim().slice(0, 100);
    const cleanPhone = String(params.agentPhone || "").trim().slice(0, 30);
    const cleanVehicle = params.vehicleInfo ? String(params.vehicleInfo).trim().slice(0, 80) : null;
    const cleanWindow = params.deliveryWindow ? String(params.deliveryWindow).trim().slice(0, 80) : null;
    const cleanNote = params.note ? String(params.note).trim().slice(0, 300) : null;

    if (!cleanName) {
      throw new ApiError(400, "AGENT_NAME_REQUIRED", "Delivery agent name is required");
    }
    if (!cleanPhone) {
      throw new ApiError(400, "AGENT_PHONE_REQUIRED", "Delivery agent phone number is required");
    }

    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${params.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: params.orderId },
        include: {
          shippingAddress: true,
          customer: true,
          fulfillments: { include: { shipments: true } },
        },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      if (order.status !== "SHIPPED" && order.status !== "PARTIALLY_SHIPPED") {
        throw new ApiError(
          409,
          "INVALID_STATE",
          `Out for delivery updates are only valid while the order is shipped (current: ${order.status}).`,
        );
      }

      const allShipments = order.fulfillments.flatMap((f) => f.shipments || []);
      const targetShipment = params.shipmentId
        ? allShipments.find((s) => s.id === params.shipmentId)
        : allShipments[0];

      if (!targetShipment) {
        throw new ApiError(404, "SHIPMENT_NOT_FOUND", "No shipment record found for this order.");
      }

      const now = new Date();
      const isAgentChanged =
        targetShipment.deliveryAgentName !== cleanName ||
        targetShipment.deliveryAgentPhone !== cleanPhone ||
        targetShipment.deliveryAgentVehicle !== cleanVehicle ||
        targetShipment.deliveryWindow !== cleanWindow ||
        targetShipment.status !== "OUT_FOR_DELIVERY";

      const updatedShipment = await tx.shipment.update({
        where: { id: targetShipment.id },
        data: {
          status: "OUT_FOR_DELIVERY",
          outForDeliveryAt: targetShipment.outForDeliveryAt || now,
          deliveryAgentName: cleanName,
          deliveryAgentPhone: cleanPhone,
          deliveryAgentVehicle: cleanVehicle,
          deliveryWindow: cleanWindow,
        },
      });

      const event = await tx.businessEvent.create({
        data: {
          eventName: "SHIPMENT_OUT_FOR_DELIVERY",
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            shipmentId: updatedShipment.id,
            carrier: updatedShipment.carrier,
            trackingNumber: updatedShipment.trackingNumber,
            deliveryAgentName: cleanName,
            deliveryAgentPhone: cleanPhone,
            deliveryAgentVehicle: cleanVehicle,
            deliveryWindow: cleanWindow,
            note: cleanNote,
            agentUpdated: Boolean(targetShipment.outForDeliveryAt) && isAgentChanged,
            actorType: params.actor.type,
            actorId: params.actor.id || null,
            actorLabel: params.actor.label,
            recordedAt: now.toISOString(),
          },
        },
      });

      if (params.actor.type === "ADMIN" && params.actor.id) {
        await tx.auditLog.create({
          data: {
            adminUserId: params.actor.id,
            action: "SHIPMENT_OUT_FOR_DELIVERY",
            resourceType: "ORDER",
            resourceId: order.id,
            diff: {
              shipmentId: updatedShipment.id,
              deliveryAgentName: cleanName,
              deliveryAgentPhone: cleanPhone,
              deliveryAgentVehicle: cleanVehicle,
              deliveryWindow: cleanWindow,
            },
          },
        }).catch(() => null);
      }

      return { order, shipment: updatedShipment, event, isAgentChanged };
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Records failed delivery attempt or Returned-to-Sender on a shipped parcel without corrupting order state.
   */
  static async markDeliveryAttempt(params: {
    orderId: string;
    outcome: "FAILED_ATTEMPT" | "RETURNED_TO_SENDER" | "RESCHEDULED";
    reason: string;
    rescheduledNote?: string;
    actor: LifecycleActor;
  }) {
    if (!params.reason?.trim()) {
      throw new ApiError(400, "REASON_REQUIRED", "Delivery attempt reason is required");
    }

    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${params.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: params.orderId },
        include: {
          items: true,
          fulfillments: { include: { shipments: true } },
        },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      if (order.status !== "SHIPPED" && order.status !== "PARTIALLY_SHIPPED") {
        throw new ApiError(
          409,
          "INVALID_STATE",
          `Delivery attempt updates are only valid while order is in transit (current: ${order.status}).`,
        );
      }

      const shipmentStatus: ShipmentStatus =
        params.outcome === "RESCHEDULED" ? "OUT_FOR_DELIVERY" : params.outcome === "RETURNED_TO_SENDER" ? "EXCEPTION" : "FAILED";

      for (const ful of order.fulfillments) {
        for (const shp of ful.shipments || []) {
          await tx.shipment.update({
            where: { id: shp.id },
            data: { status: shipmentStatus },
          });
        }
      }

      const event = await tx.businessEvent.create({
        data: {
          eventName: "DELIVERY_ATTEMPT_RECORDED",
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            outcome: params.outcome,
            shipmentStatus,
            reason: params.reason.trim(),
            rescheduledNote: params.rescheduledNote?.trim() || null,
            actorType: params.actor.type,
            actorLabel: params.actor.label,
            recordedAt: new Date().toISOString(),
          },
        },
      });

      if (params.actor.type === "ADMIN" && params.actor.id) {
        await tx.auditLog.create({
          data: {
            adminUserId: params.actor.id,
            action: "DELIVERY_ATTEMPT_RECORDED",
            resourceType: "ORDER",
            resourceId: order.id,
            diff: { outcome: params.outcome, reason: params.reason },
          },
        }).catch(() => null);
      }

      return event;
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Customer-initiated cancellation or pre-dispatch cancellation request.
   * Row-locked against concurrent dispatch.
   */
  static async customerCancelOrRequest(params: {
    orderNumber: string;
    reason?: string;
    customerId?: string | null;
    guestSessionId?: string | null;
    ownershipVerifiedByGrant?: boolean;
  }) {
    const cleanReason = String(params.reason || "Customer Cancellation Request").trim().slice(0, 500);
    const { SettingsService } = await import("./settings.service.js");
    const policy = await SettingsService.getPolicySettings().catch(() => null);

    return prisma.$transaction(async (tx) => {
      const lookup = await tx.order.findUnique({
        where: { orderNumber: params.orderNumber },
        select: { id: true },
      });
      if (!lookup) throw new ApiError(404, "NOT_FOUND", "Order not found");

      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${lookup.id} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: lookup.id },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          payments: { orderBy: { createdAt: "desc" } },
          fulfillments: { include: { shipments: true } },
        },
      });
      if (!order) throw new ApiError(404, "NOT_FOUND", "Order not found");
      const orderEmail = String(order.guestEmail || order.customer?.email || "").trim().toLowerCase();

      // Email and phone are identifiers, not proof of ownership. A guest mutation is
      // permitted only from the signed checkout session retained by its reservation.
      const guestReservation = params.guestSessionId
        ? await tx.inventoryReservation.findFirst({
            where: { orderId: order.id, sessionId: params.guestSessionId },
            select: { id: true },
          })
        : null;
      const ownsOrder =
        Boolean(params.ownershipVerifiedByGrant) ||
        Boolean(params.customerId && order.customerId === params.customerId) ||
        Boolean(!order.customerId && guestReservation);
      if (!ownsOrder) {
        throw new ApiError(404, "NOT_FOUND", "Order not found");
      }

      const isUnpaidPendingCheckout =
        order.status === "PAYMENT_PENDING" &&
        !order.payments.some((p) => p.status === "CAPTURED" || p.status === "AUTHORIZED");

      if (!order.customerId && !isUnpaidPendingCheckout && policy && !policy.allowGuestCancellationBeforeDispatch) {
        throw new ApiError(
          403,
          "GUEST_CANCELLATION_DISABLED",
          "Online guest cancellation is disabled by store policy. Please contact customer support.",
        );
      }

      // Idempotent retry when already cancelled
      if (order.status === "CANCELLED") {
        const hadCaptured = order.payments.some(
          (p) => p.status === "CAPTURED" || p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED",
        );
        return {
          mode: "ALREADY_CANCELLED" as const,
          order,
          hasCapturedPayment: hadCaptured,
          refundState: hadCaptured ? "EXISTING_OR_PENDING" : "NOT_APPLICABLE",
        };
      }

      const eligibility = this.getCustomerCancellationEligibility(order, {
        allowGuestCancellationBeforeDispatch: policy?.allowGuestCancellationBeforeDispatch,
      });

      if (!eligibility.canCancel) {
        if (eligibility.reasonCode === "POLICY_DISABLED") {
          throw new ApiError(403, "GUEST_CANCELLATION_DISABLED", eligibility.messageEn);
        }
        if (eligibility.reasonCode === "ALREADY_DISPATCHED") {
          throw new ApiError(409, "ALREADY_DISPATCHED", eligibility.messageEn);
        }
        if (eligibility.reasonCode === "PREPARATION_STARTED") {
          throw new ApiError(409, "PREPARATION_STARTED", eligibility.messageEn);
        }
        throw new ApiError(409, eligibility.reasonCode, eligibility.messageEn);
      }

      const hasCapturedPayment = eligibility.hasCapturedPayment;

      // Eligible pre-fulfillment cancellation (including PAID): atomically transition to CANCELLED
      await this.restoreUnshippedStockInTx(tx, order, cleanReason);
      await LoyaltyService.refundOrderRedemption(order.id, tx);
      for (const ful of order.fulfillments) {
        if (ful.status !== "DISPATCHED" && ful.status !== "DELIVERED") {
          await tx.fulfillment.update({
            where: { id: ful.id },
            data: { status: "CANCELLED" },
          });
        }
      }
      for (const p of order.payments) {
        if (p.status !== "CAPTURED" && p.status !== "REFUNDED" && p.status !== "PARTIALLY_REFUNDED") {
          await tx.payment.update({ where: { id: p.id }, data: { status: "CANCELLED" } });
        }
      }

      const updated = await tx.order.update({
        where: { id: order.id },
        data: { status: "CANCELLED" },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          payments: { orderBy: { createdAt: "desc" } },
          fulfillments: { include: { shipments: true } },
        },
      });

      const refundState = hasCapturedPayment ? "PENDING_REFUND" : "NOT_APPLICABLE";
      await tx.businessEvent.create({
        data: {
          eventName: "ORDER_CANCELLED",
          aggregateType: "ORDER",
          aggregateId: order.id,
          payload: {
            orderNumber: order.orderNumber,
            previousStatus: order.status,
            newStatus: "CANCELLED",
            reason: cleanReason,
            cancellationState: "COMPLETED",
            refundState,
            actorType: "CUSTOMER",
            actorId: params.customerId || null,
            actorLabel: order.shippingAddress?.fullName || orderEmail || "Customer",
            cancelledAt: new Date().toISOString(),
          },
        },
      });

      return {
        mode: "CANCELLED" as const,
        order: updated,
        hasCapturedPayment,
        refundState,
      };
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Convenience wrapper: runs atomic customer cancellation and, if a payment was captured,
   * attempts provider-backed refund initiation using a deterministic idempotency key.
   * Refund initiation failures never roll back the committed cancellation.
   */
  static async initiateCancellationRefundIfNeeded(params: {
    orderId: string;
    orderNumber: string;
    reason?: string;
    actorId?: string | null;
  }): Promise<{
    refundStatus: "SUCCEEDED" | "PENDING" | "PENDING_REFUND" | "FAILED" | "NOT_APPLICABLE";
    refundId?: string | null;
    amount?: number;
    currency?: string;
    error?: string | null;
  }> {
    const order = await prisma.order.findUnique({
      where: { id: params.orderId },
      include: {
        payments: {
          include: { events: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!order) return { refundStatus: "NOT_APPLICABLE" };

    const captured = order.payments.find(
      (p) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED",
    );
    if (!captured) {
      const alreadyRefunded = order.payments.some((p) => p.status === "REFUNDED");
      return { refundStatus: alreadyRefunded ? "SUCCEEDED" : "NOT_APPLICABLE" };
    }

    // Check if a refund for this cancellation was already recorded (idempotency guard)
    const existingRefundEv = captured.events.find((ev) =>
      ["REFUND_SUCCEEDED", "REFUND_PENDING", "MANUAL_REFUND_CONFIRMED"].includes(ev.eventType),
    );
    if (existingRefundEv) {
      const payload = (existingRefundEv.payload || {}) as any;
      return {
        refundStatus: existingRefundEv.eventType === "REFUND_PENDING" ? "PENDING" : "SUCCEEDED",
        refundId: payload.refundId || null,
        amount: payload.amount != null ? Number(payload.amount) : Number(captured.amount),
        currency: captured.currency || order.currency || "AED",
      };
    }

    // If Stripe PaymentIntent is present, initiate idempotent provider refund
    if (captured.gatewayPaymentIntentId && captured.provider !== "CASH_ON_DELIVERY") {
      try {
        const { PaymentService } = await import("./payment.service.js");
        const outcome = await PaymentService.refundOrder(
          order.id,
          params.reason || `Customer cancelled order ${params.orderNumber}`,
          {
            idempotencyKey: `muschio-cancel-refund-${order.id}`,
            actorId: params.actorId || undefined,
          },
        );
        return {
          refundStatus:
            outcome.status === "PENDING" ? "PENDING" : "SUCCEEDED",
          refundId: outcome.refundId || null,
          amount: outcome.amount,
          currency: outcome.currency || captured.currency || order.currency || "AED",
        };
      } catch (err: any) {
        const errMsg = err?.message || "Refund queued for manual processing";
        await prisma.businessEvent
          .create({
            data: {
              eventName: "ORDER_REFUND_PENDING_MANUAL",
              aggregateType: "ORDER",
              aggregateId: order.id,
              payload: {
                orderNumber: order.orderNumber,
                reason: params.reason || "Customer cancellation",
                error: errMsg,
                refundState: "PENDING_REFUND",
                recordedAt: new Date().toISOString(),
              },
            },
          })
          .catch(() => null);
        return {
          refundStatus: "PENDING_REFUND",
          amount: Number(captured.amount),
          currency: captured.currency || order.currency || "AED",
          error: errMsg,
        };
      }
    }

    // Non-card / manual captured payment (e.g., bank transfer / COD already captured) -> visible queue in admin
    return {
      refundStatus: "PENDING_REFUND",
      amount: Number(captured.amount),
      currency: captured.currency || order.currency || "AED",
    };
  }

  /**
   * Admin approves or rejects a pending customer cancellation request.
   */
  static async reviewCancellationRequest(params: {
    orderId: string;
    decision: "APPROVE" | "REJECT";
    reason: string;
    actor: LifecycleActor;
  }) {
    if (params.decision === "REJECT") {
      return prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${params.orderId} FOR UPDATE`;
        const order = await tx.order.findUnique({ where: { id: params.orderId } });
        if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

        const event = await tx.businessEvent.create({
          data: {
            eventName: "CANCELLATION_REJECTED",
            aggregateType: "ORDER",
            aggregateId: order.id,
            payload: {
              orderNumber: order.orderNumber,
              cancellationState: "REJECTED",
              reason: params.reason || "Cancellation declined",
              actorType: params.actor.type,
              actorId: params.actor.id || null,
              actorLabel: params.actor.label,
              decidedAt: new Date().toISOString(),
            },
          },
        });
        if (params.actor.id) {
          await tx.auditLog.create({
            data: {
              adminUserId: params.actor.id,
              action: "CANCELLATION_REJECTED",
              resourceType: "ORDER",
              resourceId: order.id,
              diff: { reason: params.reason },
            },
          }).catch(() => null);
        }
        return { decision: "REJECTED", order, event };
      }, { maxWait: 15000, timeout: 45000 });
    }

    // Approve: atomically transition to CANCELLED (will guard against concurrent dispatch!)
    const cancelled = await this.adminTransitionOrderStatus({
      orderId: params.orderId,
      status: "CANCELLED",
      reason: params.reason || "Cancellation request approved",
      actor: params.actor,
    });
    await prisma.businessEvent.create({
      data: {
        eventName: "CANCELLATION_APPROVED",
        aggregateType: "ORDER",
        aggregateId: cancelled.id,
        payload: {
          orderNumber: cancelled.orderNumber,
          cancellationState: "APPROVED",
          reason: params.reason || "Cancellation request approved",
          actorType: params.actor.type,
          actorId: params.actor.id || null,
          actorLabel: params.actor.label,
          decidedAt: new Date().toISOString(),
        },
      },
    });
    return { decision: "APPROVED", order: cancelled };
  }

  /**
   * Appends either an internal staff note (never exposed to customers) or a customer-visible order update.
   */
  static async addOrderNote(params: {
    orderId: string;
    note: string;
    isInternal: boolean;
    actor: LifecycleActor;
  }) {
    const clean = params.note?.trim();
    if (!clean) throw new ApiError(400, "EMPTY_NOTE", "Note cannot be empty");

    const order = await prisma.order.findUnique({ where: { id: params.orderId }, select: { id: true, orderNumber: true } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    const event = await prisma.businessEvent.create({
      data: {
        eventName: params.isInternal ? "ORDER_INTERNAL_NOTE" : "ORDER_CUSTOMER_NOTE",
        aggregateType: "ORDER",
        aggregateId: order.id,
        payload: {
          orderNumber: order.orderNumber,
          note: clean.slice(0, 1500),
          isInternal: params.isInternal,
          actorType: params.actor.type,
          actorId: params.actor.id || null,
          actorLabel: params.actor.label,
          createdAt: new Date().toISOString(),
        },
      },
    });

    if (params.actor.id) {
      await prisma.auditLog.create({
        data: {
          adminUserId: params.actor.id,
          action: params.isInternal ? "ORDER_INTERNAL_NOTE" : "ORDER_CUSTOMER_NOTE",
          resourceType: "ORDER",
          resourceId: order.id,
          diff: { isInternal: params.isInternal, preview: clean.slice(0, 120) },
        },
      }).catch(() => null);
    }

    return event;
  }

  /**
   * Returns complete activity history and derived cancellation/refund status summaries.
   */
  static async getOrderTimeline(orderId: string, includeInternal = false) {
    const events = await prisma.businessEvent.findMany({
      where: {
        aggregateId: orderId,
        aggregateType: { in: ["ORDER", "ReturnRequest"] },
      },
      orderBy: { createdAt: "desc" },
    });

    const filtered = includeInternal
      ? events
      : events.filter((e) => e.eventName !== "ORDER_INTERNAL_NOTE" && !(e.payload as any)?.isInternal);

    return filtered.map((e) => ({
      id: e.id,
      eventName: e.eventName,
      payload: e.payload,
      createdAt: e.createdAt.toISOString(),
    }));
  }
}
