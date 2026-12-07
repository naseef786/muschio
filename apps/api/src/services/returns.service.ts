import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";
import { ReturnCondition, ReturnDisposition, ReturnAction, ReturnStatus, Prisma } from "@prisma/client";
import { LoyaltyService } from "./loyalty.service";
import { PaymentService } from "./payment.service";

export interface ReturnPickupInfo {
  status?: "NOT_SCHEDULED" | "ARRANGED" | "COLLECTED" | "FAILED_PICKUP" | "RECEIVED";
  mode?: "MANUAL_COORDINATION";
  address?: string;
  contactName?: string;
  contactPhone?: string;
  scheduledWindow?: string;
  carrier?: string;
  trackingNumber?: string;
  pickupReference?: string;
  failedReason?: string;
  rescheduledWindow?: string;
  arrangedAt?: string;
  collectedAt?: string;
  receivedAt?: string;
}

export interface ReturnMetadataPayload {
  pickup?: ReturnPickupInfo;
  evidenceImages?: string[];
  customerNotes?: string;
  customerDecisionNote?: string;
  internalNotes?: string;
  inspectionCompleted?: boolean;
  refundApproved?: boolean;
  approvedRefundAmount?: number;
  refundStatus?: "NONE" | "PENDING" | "SUCCEEDED" | "MANUAL_CONFIRMED" | "FAILED" | "STORE_CREDIT_ISSUED";
  refundMethod?: string;
  refundReference?: string;
  refundedAmount?: number;
  refundError?: string;
  voucherCode?: string;
  refundedAt?: string;
}

export class ReturnsService {
  private static async getMetadataMap(returnIds: string[]): Promise<Map<string, ReturnMetadataPayload>> {
    const map = new Map<string, ReturnMetadataPayload>();
    if (returnIds.length === 0) return map;
    const events = await prisma.businessEvent.findMany({
      where: {
        aggregateType: "ReturnRequest",
        aggregateId: { in: returnIds },
        eventName: { in: ["RETURN_METADATA_UPDATED", "RETURN_REQUESTED", "RETURN_STATUS_UPDATED", "RETURN_REFUNDED", "RETURN_STORE_CREDIT_ISSUED"] },
      },
      orderBy: { createdAt: "asc" },
    });
    for (const ev of events) {
      const prev = map.get(ev.aggregateId) || {};
      const p = (ev.payload && typeof ev.payload === "object" ? ev.payload : {}) as Record<string, any>;
      if (ev.eventName === "RETURN_METADATA_UPDATED" || ev.eventName === "RETURN_REQUESTED") {
        map.set(ev.aggregateId, {
          ...prev,
          ...(p.metadata || {}),
          ...(p.pickup ? { pickup: { ...(prev.pickup || {}), ...p.pickup } } : {}),
        });
      } else if (ev.eventName === "RETURN_STORE_CREDIT_ISSUED") {
        map.set(ev.aggregateId, {
          ...prev,
          refundStatus: "STORE_CREDIT_ISSUED",
          refundMethod: "STORE_CREDIT",
          voucherCode: p.voucherCode,
          refundedAmount: Number(p.amount ?? prev.refundedAmount ?? 0),
          refundedAt: ev.createdAt.toISOString(),
        });
      } else if (ev.eventName === "RETURN_REFUNDED") {
        map.set(ev.aggregateId, {
          ...prev,
          refundStatus: p.providerConfirmed === false ? "MANUAL_CONFIRMED" : "SUCCEEDED",
          refundMethod: p.method || "ORIGINAL_PAYMENT",
          refundReference: p.refundId || p.confirmationReference,
          refundedAmount: Number(p.amount ?? prev.refundedAmount ?? 0),
          refundedAt: ev.createdAt.toISOString(),
        });
      }
    }
    return map;
  }

  private static async saveMetadata(returnRequestId: string, patch: Partial<ReturnMetadataPayload>) {
    const current = (await this.getMetadataMap([returnRequestId])).get(returnRequestId) || {};
    const merged: ReturnMetadataPayload = {
      ...current,
      ...patch,
      pickup: patch.pickup ? { ...(current.pickup || {}), ...patch.pickup } : current.pickup,
    };
    await prisma.businessEvent.create({
      data: {
        eventName: "RETURN_METADATA_UPDATED",
        aggregateType: "ReturnRequest",
        aggregateId: returnRequestId,
        payload: { metadata: merged } as any,
      },
    });
    return merged;
  }

  /**
   * Customer initiates a return request with strict ownership, delivery eligibility,
   * and remaining returnable quantity enforcement.
   */
  static async requestReturn(data: {
    orderId: string;
    customerId?: string | null;
    guestSessionId?: string | null;
    ownershipVerifiedByGrant?: boolean;
    ownershipVerifiedByAdmin?: boolean;
    reason: string;
    requestedAction?: ReturnAction;
    notes?: string;
    evidenceImages?: string[];
    items: Array<{
      orderItemId: string;
      quantity: number;
    }>;
  }) {
    const cleanReason = String(data.reason || "").trim();
    if (!cleanReason) {
      throw new ApiError(400, "REASON_REQUIRED", "Return reason is required");
    }
    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new ApiError(400, "NO_ITEMS_SELECTED", "Select at least one item to return.");
    }

    const { SettingsService } = await import("./settings.service.js");
    const policy = await SettingsService.getPolicySettings().catch(() => null);
    const maxEvidence = policy?.maxReturnEvidenceImages ?? 6;
    const sanitizedEvidence = Array.isArray(data.evidenceImages)
      ? data.evidenceImages.filter((u) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, maxEvidence)
      : [];

    const returnReq = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${data.orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: data.orderId },
        include: {
          items: true,
          shippingAddress: true,
          customer: true,
          fulfillments: { include: { shipments: true } },
          returnRequests: {
            where: { status: { not: "REJECTED" } },
            include: { items: true },
          },
        },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const orderEmail = String(order.guestEmail || order.customer?.email || "").trim().toLowerCase();

      // Email and phone are identifiers, not proof of ownership. Guest returns are
      // authorized only by the signed checkout session retained by its reservation.
      const isSignedInOwner = Boolean(data.customerId && order.customerId === data.customerId);
      const guestReservation = data.guestSessionId
        ? await tx.inventoryReservation.findFirst({
            where: { orderId: order.id, sessionId: data.guestSessionId },
            select: { id: true },
          })
        : null;
      const isGuestOwner = Boolean(
        !order.customerId && (guestReservation || data.ownershipVerifiedByGrant),
      );
      if (!data.ownershipVerifiedByAdmin && !isSignedInOwner && !isGuestOwner) {
        throw new ApiError(403, "FORBIDDEN", "Order ownership verification is required to request a return.");
      }

      if (!data.ownershipVerifiedByAdmin && !isSignedInOwner && policy && !policy.allowGuestReturnsAfterDelivery) {
        throw new ApiError(403, "GUEST_RETURNS_DISABLED", "Guest online returns are currently disabled by store policy.");
      }

      if (order.status !== "DELIVERED") {
        throw new ApiError(
          409,
          "ORDER_NOT_ELIGIBLE_FOR_RETURN",
          `Returns can only be requested after delivery (current order status: ${order.status}).`,
        );
      }

      const returnWindowDays = policy?.returnWindowDays ?? 7;
      if (!data.ownershipVerifiedByAdmin && returnWindowDays > 0) {
        const deliveredAt =
          order.fulfillments?.[0]?.shipments?.[0]?.deliveredAt ||
          order.updatedAt ||
          order.createdAt;
        const windowMs = returnWindowDays * 24 * 60 * 60 * 1000;
        if (Date.now() - new Date(deliveredAt).getTime() > windowMs) {
          throw new ApiError(
            409,
            "RETURN_WINDOW_EXPIRED",
            `Return window of ${returnWindowDays} days after delivery has elapsed.`,
          );
        }
      }

      // Count previously requested quantities per orderItemId (across all active/completed returns)
      const priorReturnedQty = new Map<string, number>();
      for (const existingRet of order.returnRequests) {
        for (const ri of existingRet.items) {
          priorReturnedQty.set(ri.orderItemId, (priorReturnedQty.get(ri.orderItemId) || 0) + ri.quantity);
        }
      }

      const aggregatedRequest = new Map<string, number>();
      for (const reqItem of data.items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty < 1) {
          throw new ApiError(400, "INVALID_QUANTITY", "Return quantity must be a positive whole number.");
        }
        const orderItem = order.items.find((oi) => oi.id === reqItem.orderItemId);
        if (!orderItem) {
          throw new ApiError(400, "INVALID_ORDER_ITEM", "One or more selected items do not belong to this order.");
        }
        const nextTotal = (aggregatedRequest.get(reqItem.orderItemId) || 0) + qty;
        const already = priorReturnedQty.get(reqItem.orderItemId) || 0;
        if (already + nextTotal > orderItem.quantity) {
          const remaining = Math.max(0, orderItem.quantity - already);
          throw new ApiError(
            400,
            "RETURN_QUANTITY_EXCEEDED",
            `Cannot return ${nextTotal} of "${orderItem.productNameEn}". Only ${remaining} of ${orderItem.quantity} remaining returnable.`,
          );
        }
        aggregatedRequest.set(reqItem.orderItemId, nextTotal);
      }

      let customerIdForReturn = order.customerId;
      if (!customerIdForReturn) {
        // Guest order: bind to existing customer record matching shipping/guest email or create minimal guest customer record ONLY for ReturnRequest FK
        const lookupEmail = orderEmail || `guest-${order.orderNumber.toLowerCase()}@guest.muschio.ae`;
        let guestCust = await tx.customer.findUnique({ where: { email: lookupEmail } });
        if (!guestCust) {
          guestCust = await tx.customer.create({
            data: {
              email: lookupEmail,
              firstName: order.shippingAddress?.fullName || "Guest Client",
              phone: order.shippingAddress?.phone || null,
            },
          });
        }
        customerIdForReturn = guestCust.id;
      }

      const returnNumber = `RET-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const created = await tx.returnRequest.create({
        data: {
          returnNumber,
          orderId: order.id,
          customerId: customerIdForReturn,
          reason: cleanReason,
          requestedAction: data.requestedAction || "REFUND",
          status: "REQUESTED",
          items: {
            create: Array.from(aggregatedRequest.entries()).map(([orderItemId, quantity]) => ({
              orderItemId,
              quantity,
            })),
          },
        },
        include: {
          items: {
            include: { orderItem: { include: { variant: { include: { product: true } } } } },
          },
          order: { include: { shippingAddress: true } },
          customer: true,
        },
      });

      const initialMeta: ReturnMetadataPayload = {
        pickup: {
          status: "NOT_SCHEDULED",
          mode: "MANUAL_COORDINATION",
          address: order.shippingAddress
            ? `${order.shippingAddress.streetAddress}, ${order.shippingAddress.city}, ${order.shippingAddress.countryCode}`
            : undefined,
          contactName: order.shippingAddress?.fullName,
          contactPhone: order.shippingAddress?.phone,
        },
        evidenceImages: sanitizedEvidence,
        customerNotes: data.notes?.trim() || undefined,
        refundStatus: "NONE",
      };

      await tx.businessEvent.create({
        data: {
          eventName: "RETURN_REQUESTED",
          aggregateType: "ReturnRequest",
          aggregateId: created.id,
          payload: {
            returnNumber: created.returnNumber,
            orderId: created.orderId,
            orderNumber: order.orderNumber,
            customerName: created.order?.shippingAddress?.fullName || created.customer?.firstName || "Client",
            reason: created.reason,
            requestedAction: created.requestedAction,
            metadata: initialMeta,
          } as any,
        },
      });

      return created;
    }, { maxWait: 15000, timeout: 45000 });

    return returnReq;
  }

  /**
   * Warehouse inspection evaluates physically received returned fragrance.
   * Returned stock NEVER automatically becomes sellable stock;
   * ONLY PRISTINE_SEALED + RESTOCK_SELLABLE increments sealedQuantity (once per ReturnItem!).
   */
  static async inspectReturnItem(params: {
    returnItemId: string;
    inspectedBy: string;
    condition: ReturnCondition;
    disposition: ReturnDisposition;
    refundApproved: boolean;
    notes?: string;
    warehouseId?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const returnItem = await tx.returnItem.findUnique({
        where: { id: params.returnItemId },
        include: {
          orderItem: true,
          returnRequest: true,
          inspection: true,
        },
      });
      if (!returnItem) {
        throw new ApiError(404, "RETURN_ITEM_NOT_FOUND", "Return item not found");
      }
      if (!["RECEIVED_AT_WAREHOUSE", "INSPECTING"].includes(returnItem.returnRequest.status)) {
        throw new ApiError(
          409,
          "RETURN_NOT_RECEIVED",
          `Return must be received at the warehouse before inspection (current status: ${returnItem.returnRequest.status}).`,
        );
      }
      if (returnItem.inspection) {
        throw new ApiError(409, "ALREADY_INSPECTED", "This returned item has already been inspected and stock disposition recorded.");
      }

      const inspection = await tx.returnInspection.create({
        data: {
          returnItemId: params.returnItemId,
          inspectedBy: params.inspectedBy,
          condition: params.condition,
          disposition: params.disposition,
          refundApproved: params.refundApproved,
          notes: params.notes,
        },
      });

      const warehouse = params.warehouseId
        ? await tx.warehouse.findUnique({ where: { id: params.warehouseId } })
        : await tx.warehouse.findFirst();

      const variantId = returnItem.orderItem.variantId;
      const quantity = returnItem.quantity;

      // Strict disposition rules: ONLY pristine sealed items enter sellable inventory
      if (params.disposition === "RESTOCK_SELLABLE" && params.condition === "PRISTINE_SEALED") {
        await tx.$queryRaw`SELECT id FROM "Inventory" WHERE "variantId" = ${variantId} FOR UPDATE`;
        await tx.inventory.update({
          where: { variantId },
          data: { sealedQuantity: { increment: quantity } },
        });

        if (warehouse) {
          await tx.stockLedger.create({
            data: {
              warehouseId: warehouse.id,
              variantId,
              movementType: "RETURN_RESTOCK",
              quantity,
              referenceType: "RETURN_INSPECTION",
              referenceId: returnItem.returnRequestId,
              notes: `Pristine sealed return restocked: ${params.notes || ""}`,
            },
          });
        }
      } else if (params.disposition === "ALLOCATE_TESTER") {
        await tx.$queryRaw`SELECT id FROM "Inventory" WHERE "variantId" = ${variantId} FOR UPDATE`;
        await tx.inventory.update({
          where: { variantId },
          data: { testerQuantity: { increment: quantity } },
        });

        if (warehouse) {
          await tx.stockLedger.create({
            data: {
              warehouseId: warehouse.id,
              variantId,
              movementType: "TESTER_ALLOCATION",
              quantity,
              referenceType: "RETURN_INSPECTION",
              referenceId: returnItem.returnRequestId,
              notes: `Opened return reallocated to tester stock (${params.condition})`,
            },
          });
        }
      } else if (warehouse) {
        await tx.stockLedger.create({
          data: {
            warehouseId: warehouse.id,
            variantId,
            movementType: "RETURN_QUARANTINE",
            quantity: -quantity,
            referenceType: "RETURN_INSPECTION",
            referenceId: returnItem.returnRequestId,
            notes: `Non-saleable return quarantined/disposed (${params.condition}): ${params.notes || ""}`,
          },
        });
      }

      return inspection;
    }, { maxWait: 15000, timeout: 45000 });
  }

  /**
   * Complete inspection across return items and record refund eligibility decision cleanly.
   */
  static async inspectReturnRequest(params: {
    returnRequestId: string;
    disposition: ReturnDisposition;
    condition?: ReturnCondition;
    refundApproved?: boolean;
    approvedRefundAmount?: number;
    adminUserId?: string;
    notes?: string;
    customerDecisionNote?: string;
  }) {
    const returnRequest = await prisma.returnRequest.findUnique({
      where: { id: params.returnRequestId },
      include: {
        items: { include: { orderItem: true, inspection: true } },
        order: true,
      },
    });
    if (!returnRequest) {
      throw new ApiError(404, "RETURN_NOT_FOUND", "Return request not found");
    }
    if (!["RECEIVED_AT_WAREHOUSE", "INSPECTING"].includes(returnRequest.status)) {
      throw new ApiError(
        409,
        "RETURN_NOT_RECEIVED",
        `Return parcel must be marked RECEIVED_AT_WAREHOUSE before inspection (current: ${returnRequest.status}).`,
      );
    }

    const condition =
      params.condition ||
      (params.disposition === "RESTOCK_SELLABLE" ? "PRISTINE_SEALED" : "OPENED_SPRAYED");

    if (params.disposition === "RESTOCK_SELLABLE" && condition !== "PRISTINE_SEALED") {
      throw new ApiError(
        409,
        "INVALID_DISPOSITION",
        "Only PRISTINE_SEALED items may be restocked as sellable inventory. Use ALLOCATE_TESTER or QUARANTINE_DISPOSAL for opened/damaged items.",
      );
    }

    const refundApproved = params.refundApproved !== undefined ? Boolean(params.refundApproved) : true;
    for (const item of returnRequest.items) {
      if (!item.inspection) {
        await this.inspectReturnItem({
          returnItemId: item.id,
          inspectedBy: params.adminUserId || "admin",
          condition,
          disposition: params.disposition,
          refundApproved,
          notes: params.notes || "Inspected at warehouse station",
        });
      }
    }

    const itemsTotal = returnRequest.items.reduce(
      (sum, it) => sum + Number(it.orderItem.unitPrice) * it.quantity,
      0,
    );
    const maxOrderCap = Math.min(Number(returnRequest.order.totalAmount || itemsTotal), itemsTotal);
    const approvedAmount = refundApproved
      ? Number(
          Math.min(
            maxOrderCap,
            params.approvedRefundAmount !== undefined && params.approvedRefundAmount > 0
              ? params.approvedRefundAmount
              : maxOrderCap,
          ).toFixed(2),
        )
      : 0;

    // Keep return in INSPECTING until refund executes, or COMPLETED if refund declined after inspection
    const nextStatus: ReturnStatus = refundApproved ? "INSPECTING" : "COMPLETED";
    const updated = await prisma.returnRequest.update({
      where: { id: params.returnRequestId },
      data: { status: nextStatus },
      include: {
        customer: true,
        order: { include: { shippingAddress: true, payments: true } },
        items: { include: { orderItem: { include: { variant: { include: { product: true } } } }, inspection: true } },
      },
    });

    await this.saveMetadata(returnRequest.id, {
      inspectionCompleted: true,
      refundApproved,
      approvedRefundAmount: approvedAmount,
      internalNotes: params.notes,
      customerDecisionNote:
        params.customerDecisionNote ||
        (refundApproved
          ? `Inspection completed (${condition}). Refund approved for ${approvedAmount.toFixed(2)} ${returnRequest.order.currency}.`
          : `Inspection completed (${condition}). Refund not approved under inspection outcome.`),
    });

    if (params.adminUserId) {
      await prisma.auditLog.create({
        data: {
          adminUserId: params.adminUserId,
          action: "RETURN_INSPECTED",
          resourceType: "RETURN",
          resourceId: params.returnRequestId,
          diff: { disposition: params.disposition, condition, refundApproved, approvedAmount },
        },
      }).catch(() => null);
    }

    const meta = (await this.getMetadataMap([updated.id])).get(updated.id);
    return { ...updated, metadata: meta };
  }

  /**
   * Advance return approval, manual pickup arrangement, collection, failed pickup, or warehouse receipt.
   */
  static async updateReturnStatus(params: {
    returnRequestId: string;
    status?: ReturnStatus;
    pickupStatus?: ReturnPickupInfo["status"];
    pickupAddress?: string;
    contactName?: string;
    contactPhone?: string;
    scheduledWindow?: string;
    pickupReference?: string;
    failedReason?: string;
    rescheduledWindow?: string;
    trackingNumber?: string;
    carrier?: string;
    adminUserId?: string;
    notes?: string;
    customerDecisionNote?: string;
  }) {
    const returnRequest = await prisma.returnRequest.findUnique({
      where: { id: params.returnRequestId },
      include: { order: { include: { shippingAddress: true } }, customer: true },
    });
    if (!returnRequest) {
      throw new ApiError(404, "RETURN_NOT_FOUND", "Return request not found");
    }

    const nextStatus = params.status;
    if (nextStatus) {
      const validNext: Record<ReturnStatus, ReturnStatus[]> = {
        REQUESTED: ["AUTHORIZED", "REJECTED"],
        AUTHORIZED: ["IN_TRANSIT", "RECEIVED_AT_WAREHOUSE", "REJECTED"],
        IN_TRANSIT: ["RECEIVED_AT_WAREHOUSE", "AUTHORIZED"], // AUTHORIZED handles failed pickup reschedule back from transit
        RECEIVED_AT_WAREHOUSE: ["INSPECTING"],
        INSPECTING: ["COMPLETED", "REJECTED"],
        COMPLETED: [],
        REJECTED: [],
      };
      if (nextStatus !== returnRequest.status && !(validNext[returnRequest.status] || []).includes(nextStatus)) {
        throw new ApiError(
          409,
          "INVALID_RETURN_TRANSITION",
          `Cannot move return from ${returnRequest.status} to ${nextStatus}.`,
        );
      }
    }

    const updated = await prisma.returnRequest.update({
      where: { id: params.returnRequestId },
      data: {
        ...(nextStatus ? { status: nextStatus } : {}),
      },
      include: {
        order: { include: { shippingAddress: true, payments: true } },
        customer: true,
        items: { include: { orderItem: { include: { variant: { include: { product: true } } } }, inspection: true } },
      },
    });

    const pickupPatch: ReturnPickupInfo = {};
    if (params.pickupStatus) pickupPatch.status = params.pickupStatus;
    else if (nextStatus === "AUTHORIZED") pickupPatch.status = "ARRANGED";
    else if (nextStatus === "IN_TRANSIT") pickupPatch.status = "COLLECTED";
    else if (nextStatus === "RECEIVED_AT_WAREHOUSE") pickupPatch.status = "RECEIVED";

    if (params.pickupAddress !== undefined) pickupPatch.address = params.pickupAddress;
    if (params.contactName !== undefined) pickupPatch.contactName = params.contactName;
    if (params.contactPhone !== undefined) pickupPatch.contactPhone = params.contactPhone;
    if (params.scheduledWindow !== undefined) pickupPatch.scheduledWindow = params.scheduledWindow;
    if (params.pickupReference !== undefined) pickupPatch.pickupReference = params.pickupReference;
    if (params.carrier !== undefined) pickupPatch.carrier = params.carrier;
    if (params.trackingNumber !== undefined) pickupPatch.trackingNumber = params.trackingNumber;
    if (params.failedReason !== undefined) pickupPatch.failedReason = params.failedReason;
    if (params.rescheduledWindow !== undefined) pickupPatch.rescheduledWindow = params.rescheduledWindow;
    if (pickupPatch.status === "ARRANGED") pickupPatch.arrangedAt = new Date().toISOString();
    if (pickupPatch.status === "COLLECTED") pickupPatch.collectedAt = new Date().toISOString();
    if (pickupPatch.status === "RECEIVED") pickupPatch.receivedAt = new Date().toISOString();
    pickupPatch.mode = "MANUAL_COORDINATION";

    const meta = await this.saveMetadata(updated.id, {
      ...(Object.keys(pickupPatch).length > 0 ? { pickup: pickupPatch } : {}),
      ...(params.notes !== undefined ? { internalNotes: params.notes } : {}),
      ...(params.customerDecisionNote !== undefined ? { customerDecisionNote: params.customerDecisionNote } : {}),
    });

    await prisma.businessEvent.create({
      data: {
        eventName: "RETURN_STATUS_UPDATED",
        aggregateType: "ReturnRequest",
        aggregateId: updated.id,
        payload: {
          returnNumber: updated.returnNumber,
          orderNumber: updated.order?.orderNumber,
          oldStatus: returnRequest.status,
          newStatus: nextStatus || returnRequest.status,
          pickupStatus: meta.pickup?.status,
          trackingNumber: meta.pickup?.trackingNumber,
          carrier: meta.pickup?.carrier,
          failedReason: meta.pickup?.failedReason,
          customerDecisionNote: meta.customerDecisionNote,
        },
      },
    }).catch(() => null);

    if (params.adminUserId) {
      await prisma.auditLog.create({
        data: {
          adminUserId: params.adminUserId,
          action: "RETURN_STATUS_UPDATED",
          resourceType: "RETURN",
          resourceId: params.returnRequestId,
          diff: {
            oldStatus: returnRequest.status,
            newStatus: nextStatus || returnRequest.status,
            pickupStatus: meta.pickup?.status,
          },
        },
      }).catch(() => null);
    }

    return { ...updated, metadata: meta };
  }

  /**
   * Issue refund for an inspected/approved return request.
   * Never swallows payment gateway errors or fakes refunded status!
   */
  static async issueReturnRefund(params: {
    returnRequestId: string;
    action?: "REFUND" | "STORE_CREDIT";
    refundAmount?: number;
    reason?: string;
    manualConfirmationReference?: string;
    adminUserId?: string;
  }) {
    const returnRequest = await prisma.returnRequest.findUnique({
      where: { id: params.returnRequestId },
      include: {
        order: {
          include: {
            payments: { include: { events: true }, orderBy: { createdAt: "desc" } },
            shippingAddress: true,
          },
        },
        customer: true,
        items: { include: { orderItem: true, inspection: true } },
      },
    });
    if (!returnRequest) {
      throw new ApiError(404, "RETURN_NOT_FOUND", "Return request not found");
    }
    if (!["RECEIVED_AT_WAREHOUSE", "INSPECTING"].includes(returnRequest.status)) {
      throw new ApiError(
        409,
        "RETURN_NOT_READY_FOR_REFUND",
        `Return must be received & inspected before issuing a refund (current: ${returnRequest.status}).`,
      );
    }

    const meta = (await this.getMetadataMap([returnRequest.id])).get(returnRequest.id) || {};
    if (meta.refundStatus === "SUCCEEDED" || meta.refundStatus === "MANUAL_CONFIRMED" || meta.refundStatus === "STORE_CREDIT_ISSUED") {
      throw new ApiError(409, "RETURN_ALREADY_REFUNDED", "A refund has already been completed for this return request.");
    }

    const anyInspectionDeclined =
      returnRequest.items.some((it) => it.inspection && it.inspection.refundApproved === false) ||
      meta.refundApproved === false;
    if (anyInspectionDeclined) {
      throw new ApiError(409, "REFUND_NOT_APPROVED", "Warehouse inspection declined refund approval for this return.");
    }

    const order = returnRequest.order;
    if (!order) {
      throw new ApiError(404, "ORDER_NOT_FOUND", "Associated order not found");
    }

    const requestedAction = params.action || (returnRequest.requestedAction === "STORE_CREDIT" ? "STORE_CREDIT" : "REFUND");
    const itemsCap = returnRequest.items.reduce(
      (sum, it) => sum + Number(it.orderItem.unitPrice) * it.quantity,
      0,
    );
    const maxAllowed = Number(Math.min(Number(order.totalAmount || itemsCap), meta.approvedRefundAmount || itemsCap).toFixed(2));
    const amount =
      params.refundAmount !== undefined && params.refundAmount > 0
        ? Number(params.refundAmount.toFixed(2))
        : maxAllowed;

    if (amount <= 0 || amount > maxAllowed + 0.01) {
      throw new ApiError(
        400,
        "INVALID_REFUND_AMOUNT",
        `Refund amount (${amount} ${order.currency}) must be between 0.01 and ${maxAllowed} ${order.currency}.`,
      );
    }
    const reason = params.reason || `Return resolution for RMA ${returnRequest.returnNumber}`;

    if (requestedAction === "STORE_CREDIT") {
      const voucherCode = `CREDIT-RET-${Math.floor(100000 + Math.random() * 900000)}`;
      const expiresAt = new Date();
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);

      const voucher = await prisma.voucher.create({
        data: {
          code: voucherCode,
          discountAmount: new Prisma.Decimal(amount),
          currency: order.currency || "AED",
          isDiscoveryVoucher: false,
          expiresAt,
        },
      });

      const updatedReturn = await prisma.returnRequest.update({
        where: { id: returnRequest.id },
        data: { status: "COMPLETED" },
        include: { order: true, customer: true, items: true },
      });

      await LoyaltyService.reverseOrderPoints(order.id, `Store credit issued for RMA ${returnRequest.returnNumber}`).catch(() => null);
      await this.saveMetadata(returnRequest.id, {
        refundStatus: "STORE_CREDIT_ISSUED",
        refundMethod: "STORE_CREDIT",
        voucherCode,
        refundedAmount: amount,
        refundedAt: new Date().toISOString(),
      });

      await prisma.businessEvent.create({
        data: {
          eventName: "RETURN_STORE_CREDIT_ISSUED",
          aggregateType: "ReturnRequest",
          aggregateId: returnRequest.id,
          payload: {
            returnNumber: returnRequest.returnNumber,
            orderNumber: order.orderNumber,
            voucherCode,
            amount,
            currency: order.currency || "AED",
          },
        },
      }).catch(() => null);

      if (params.adminUserId) {
        await prisma.auditLog.create({
          data: {
            adminUserId: params.adminUserId,
            action: "RETURN_STORE_CREDIT_ISSUED",
            resourceType: "RETURN",
            resourceId: returnRequest.id,
            diff: { voucherCode, amount, currency: order.currency || "AED" },
          },
        }).catch(() => null);
      }

      return {
        success: true,
        method: "STORE_CREDIT",
        status: "STORE_CREDIT_ISSUED",
        voucherCode,
        amount,
        currency: order.currency || "AED",
        providerConfirmed: false,
        voucher,
        returnRequest: updatedReturn,
      };
    }

    const primaryPayment = order.payments[0];
    let refundResult: any = null;

    if (primaryPayment && primaryPayment.provider === "CREDIT_CARD" && primaryPayment.gatewayPaymentIntentId) {
      try {
        refundResult = await PaymentService.refundOrder(order.id, reason, {
          amountAed: amount,
          idempotencyKey: `muschio-rma-refund-${returnRequest.id}`,
          actorId: params.adminUserId,
        });
      } catch (err: any) {
        await this.saveMetadata(returnRequest.id, {
          refundStatus: "FAILED",
          refundError: err?.message || "Payment gateway refund failed",
        });
        throw err;
      }

      if (refundResult.status === "PENDING") {
        await this.saveMetadata(returnRequest.id, {
          refundStatus: "PENDING",
          refundMethod: "CREDIT_CARD",
          refundReference: refundResult.refundId,
          refundedAmount: amount,
        });
        return {
          success: true,
          method: "ORIGINAL_PAYMENT",
          status: "PENDING",
          amount,
          currency: order.currency || "AED",
          providerConfirmed: false,
          refundResult,
          returnRequest,
        };
      }
    } else {
      // Non-Stripe / COD payment: requires explicit manual refund confirmation!
      if (!params.manualConfirmationReference?.trim()) {
        throw new ApiError(
          400,
          "MANUAL_CONFIRMATION_REQUIRED",
          "Non-card refunds require an explicit manual confirmation reference (e.g., bank transfer / cash receipt reference).",
        );
      }
      refundResult = await PaymentService.recordManualRefund({
        orderId: order.id,
        amountAed: amount,
        reason,
        confirmationReference: params.manualConfirmationReference.trim(),
        actorId: params.adminUserId,
      });
    }

    const isProviderConfirmed = Boolean(refundResult?.providerConfirmed);
    const updatedReturn = await prisma.returnRequest.update({
      where: { id: returnRequest.id },
      data: { status: "COMPLETED" },
      include: { order: true, customer: true, items: true },
    });

    await this.saveMetadata(returnRequest.id, {
      refundStatus: isProviderConfirmed ? "SUCCEEDED" : "MANUAL_CONFIRMED",
      refundMethod: primaryPayment?.provider || "MANUAL",
      refundReference: refundResult?.refundId || params.manualConfirmationReference,
      refundedAmount: amount,
      refundedAt: new Date().toISOString(),
    });

    await prisma.businessEvent.create({
      data: {
        eventName: "RETURN_REFUNDED",
        aggregateType: "ReturnRequest",
        aggregateId: returnRequest.id,
        payload: {
          returnNumber: returnRequest.returnNumber,
          orderNumber: order.orderNumber,
          amount,
          currency: order.currency || "AED",
          method: primaryPayment?.provider || "MANUAL",
          refundId: refundResult?.refundId || null,
          confirmationReference: params.manualConfirmationReference || null,
          providerConfirmed: isProviderConfirmed,
        },
      },
    }).catch(() => null);

    if (params.adminUserId) {
      await prisma.auditLog.create({
        data: {
          adminUserId: params.adminUserId,
          action: "RETURN_REFUND_ISSUED",
          resourceType: "RETURN",
          resourceId: returnRequest.id,
          diff: { amount, currency: order.currency || "AED", providerConfirmed: isProviderConfirmed },
        },
      }).catch(() => null);
    }

    return {
      success: true,
      method: "ORIGINAL_PAYMENT",
      status: isProviderConfirmed ? "SUCCEEDED" : "MANUAL_CONFIRMED",
      amount,
      currency: order.currency || "AED",
      providerConfirmed: isProviderConfirmed,
      refundResult,
      returnRequest: updatedReturn,
    };
  }

  /**
   * List returns for admin portal with full commercial, pickup, inspection, and customer context.
   */
  static async getReturnRequests(status?: string) {
    const rows = await prisma.returnRequest.findMany({
      where: status ? { status: status as any } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        order: {
          include: {
            shippingAddress: true,
            payments: { include: { events: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } },
          },
        },
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        items: {
          include: {
            orderItem: {
              include: {
                variant: {
                  include: {
                    product: {
                      select: {
                        id: true,
                        nameEn: true,
                        nameAr: true,
                        images: true,
                        brand: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
            inspection: true,
          },
        },
      },
    });

    const metaMap = await this.getMetadataMap(rows.map((r) => r.id));
    return rows.map((r) => ({
      ...r,
      metadata: metaMap.get(r.id) || {},
    }));
  }

  /**
   * Attaches customer-safe pickup/inspection/refund metadata to return requests (strips internalNotes!).
   */
  static async attachCustomerMetadata<T extends { id: string }>(returns: T[]) {
    if (!returns || returns.length === 0) return [];
    const metaMap = await this.getMetadataMap(returns.map((r) => r.id));
    return returns.map((r) => {
      const m = metaMap.get(r.id);
      if (!m) return r;
      const { internalNotes: _strip, ...safeMeta } = m;
      return { ...r, metadata: safeMeta };
    });
  }
}
