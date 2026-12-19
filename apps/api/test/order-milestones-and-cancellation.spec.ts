import { describe, expect, it } from "vitest";
import { buildOrderMilestones } from "../src/services/order-milestones";
import { OrderLifecycleService } from "../src/services/order-lifecycle.service";
import { visibleOrderUpdates } from "../src/services/checkout.service";

describe("Order Milestones — Screenshot Duplication Regression & Ordering", () => {
  const baseOrder = {
    id: "ord-100",
    orderNumber: "MSC-2026-1000",
    currency: "AED",
    totalAmount: 1250,
    createdAt: "2026-12-10T08:00:00.000Z",
    updatedAt: "2026-12-12T15:00:00.000Z",
  };

  it("emits Preparing, Shipped, and Delivered EXACTLY ONCE for a single-shipment delivered order", () => {
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "DELIVERED",
        payments: [{ id: "pay-1", status: "CAPTURED", amount: 1250, currency: "AED" }],
        fulfillments: [
          {
            id: "ful-1",
            status: "DELIVERED",
            shipments: [
              {
                id: "shp-1",
                carrier: "ARAMEX",
                trackingNumber: "ARX-998877",
                status: "DELIVERED",
                shippedAt: "2026-12-11T10:00:00.000Z",
                deliveredAt: "2026-12-12T14:00:00.000Z",
              },
            ],
          },
        ],
      },
      businessEvents: [
        {
          id: "be-paid",
          eventName: "ORDER_PAID",
          payload: { sessionId: "cs_1" },
          createdAt: "2026-12-10T08:02:00.000Z",
        },
        {
          id: "be-ful",
          eventName: "ORDER_FULFILLING",
          payload: { newStatus: "FULFILLING" },
          createdAt: "2026-12-10T12:00:00.000Z",
        },
        {
          id: "be-ship",
          eventName: "ORDER_SHIPPED",
          payload: { newStatus: "SHIPPED", carrier: "ARAMEX", trackingNumber: "ARX-998877" },
          createdAt: "2026-12-11T10:05:00.000Z",
        },
        {
          id: "be-del",
          eventName: "ORDER_DELIVERED",
          payload: { newStatus: "DELIVERED" },
          createdAt: "2026-12-12T14:05:00.000Z",
        },
      ],
    });

    const keys = result.events.map((e) => e.milestoneKey);
    expect(keys.filter((k) => k === "PLACED")).toHaveLength(1);
    expect(keys.filter((k) => k === "PAID")).toHaveLength(1);
    expect(keys.filter((k) => k === "PREPARING")).toHaveLength(1);
    expect(keys.filter((k) => k === "SHIPPED")).toHaveLength(1);
    expect(keys.filter((k) => k === "DELIVERED")).toHaveLength(1);

    // Logical lifecycle order
    expect(keys).toEqual(["PLACED", "PAID", "PREPARING", "SHIPPED", "DELIVERED"]);

    // Reliable earliest timestamp retained & tracking details preserved
    const shipped = result.events.find((e) => e.milestoneKey === "SHIPPED")!;
    expect(shipped.trackingNumber).toBe("ARX-998877");
    expect(shipped.carrier).toBe("ARAMEX");
    expect(shipped.timestamp).toBe("2026-12-11T10:00:00.000Z");

    expect(result.currentStage).toBe("DELIVERED");
    expect(result.stepStates).toEqual({
      placed: "completed",
      preparing: "completed",
      shipped: "completed",
      delivered: "completed",
    });
  });

  it("never marks Preparing as active/completed for a PAID order awaiting fulfillment", () => {
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "PAID",
        payments: [{ id: "pay-1", status: "CAPTURED", amount: 1250, currency: "AED" }],
        fulfillments: [],
      },
      businessEvents: [
        {
          id: "be-paid",
          eventName: "ORDER_PAID",
          payload: {},
          createdAt: "2026-12-10T08:01:00.000Z",
        },
      ],
    });

    expect(result.currentStage).toBe("PAID");
    expect(result.stepStates).toEqual({
      placed: "current",
      preparing: "upcoming",
      shipped: "upcoming",
      delivered: "upcoming",
    });
    expect(result.events.some((e) => e.milestoneKey === "PREPARING")).toBe(false);
  });

  it("stops progression for CANCELLED orders and does not invent timestamps", () => {
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "CANCELLED",
        payments: [],
        fulfillments: [],
      },
      businessEvents: [],
    });

    expect(result.currentStage).toBe("CANCELLED");
    expect(result.stepStates).toEqual({
      placed: "completed",
      preparing: "stopped",
      shipped: "stopped",
      delivered: "stopped",
    });
    const cancelledEvent = result.events.find((e) => e.milestoneKey === "CANCELLED");
    expect(cancelledEvent).toBeDefined();
    expect(cancelledEvent?.timestamp).toBeNull();
  });

  it("sorts late and out-of-order events sharing the same timestamp logically", () => {
    const sameTime = "2026-12-10T10:00:00.000Z";
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "SHIPPED",
        createdAt: sameTime,
        payments: [{ status: "CAPTURED" }],
        fulfillments: [],
      },
      businessEvents: [
        { id: "be-ship", eventName: "ORDER_SHIPPED", payload: {}, createdAt: sameTime },
        { id: "be-ful", eventName: "ORDER_FULFILLING", payload: {}, createdAt: sameTime },
        { id: "be-paid", eventName: "ORDER_PAID", payload: {}, createdAt: sameTime },
      ],
    });

    expect(result.events.map((e) => e.milestoneKey)).toEqual([
      "PLACED",
      "PAID",
      "PREPARING",
      "SHIPPED",
    ]);
  });

  it("preserves legitimate multi-shipment tracking events", () => {
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "SHIPPED",
        payments: [{ status: "CAPTURED" }],
        fulfillments: [
          {
            id: "ful-1",
            status: "DISPATCHED",
            shipments: [
              { id: "s1", carrier: "DHL", trackingNumber: "DHL-111", status: "IN_TRANSIT", shippedAt: "2026-12-11T09:00:00.000Z" },
              { id: "s2", carrier: "ARAMEX", trackingNumber: "ARX-222", status: "IN_TRANSIT", shippedAt: "2026-12-11T15:00:00.000Z" },
            ],
          },
        ],
      },
      businessEvents: [],
    });

    const shipEvents = result.events.filter((e) => e.status === "SHIPPED");
    expect(shipEvents).toHaveLength(2);
    expect(shipEvents.map((e) => e.trackingNumber)).toEqual(["DHL-111", "ARX-222"]);
  });

  it("preserves distinct partial refunds", () => {
    const result = buildOrderMilestones({
      order: {
        ...baseOrder,
        status: "CANCELLED",
        payments: [
          {
            id: "pay-1",
            status: "PARTIALLY_REFUNDED",
            currency: "AED",
            events: [
              { id: "r1", eventType: "REFUND_SUCCEEDED", payload: { refundId: "re_1", amount: 300 }, createdAt: "2026-12-12T10:00:00.000Z" },
              { id: "r2", eventType: "REFUND_SUCCEEDED", payload: { refundId: "re_2", amount: 200 }, createdAt: "2026-12-12T11:00:00.000Z" },
            ],
          },
        ],
      },
      businessEvents: [],
    });

    const refunds = result.events.filter((e) => e.status === "REFUNDED");
    expect(refunds).toHaveLength(2);
  });

  it("hides internal staff notes from customers via visibleOrderUpdates", () => {
    const events = [
      { id: "n1", eventName: "ORDER_INTERNAL_NOTE", payload: { note: "VIP check", isInternal: true }, createdAt: "2026-12-10T09:00:00.000Z" },
      { id: "n2", eventName: "ORDER_CUSTOMER_NOTE", payload: { note: "Gift wrap added", isInternal: false }, createdAt: "2026-12-10T09:05:00.000Z" },
    ];
    expect(visibleOrderUpdates(events, false).map((e) => e.id)).toEqual(["n2"]);
    expect(visibleOrderUpdates(events, true).map((e) => e.id)).toEqual(["n1", "n2"]);
  });
});

describe("Customer Cancellation Eligibility", () => {
  it("allows cancelling a PAID order with captured payment and indicates refund initiation", () => {
    const elig = OrderLifecycleService.getCustomerCancellationEligibility({
      status: "PAID",
      customerId: "cust-1",
      payments: [{ status: "CAPTURED" }],
      fulfillments: [],
    });
    expect(elig.canCancel).toBe(true);
    expect(elig.reasonCode).toBe("ELIGIBLE");
    expect(elig.hasCapturedPayment).toBe(true);
    expect(elig.refundOutcome).toBe("REFUND_WILL_BE_INITIATED");
  });

  it("closes self-service cancellation once order enters FULFILLING", () => {
    const elig = OrderLifecycleService.getCustomerCancellationEligibility({
      status: "FULFILLING",
      customerId: "cust-1",
      payments: [{ status: "CAPTURED" }],
      fulfillments: [{ status: "PACKED" }],
    });
    expect(elig.canCancel).toBe(false);
    expect(elig.reasonCode).toBe("PREPARATION_STARTED");
  });

  it("rejects cancellation after SHIPPED or DELIVERED", () => {
    expect(
      OrderLifecycleService.getCustomerCancellationEligibility({
        status: "SHIPPED",
        customerId: "cust-1",
      }).reasonCode,
    ).toBe("ALREADY_DISPATCHED");

    expect(
      OrderLifecycleService.getCustomerCancellationEligibility({
        status: "DELIVERED",
        customerId: "cust-1",
      }).reasonCode,
    ).toBe("ALREADY_DISPATCHED");
  });

  it("handles CANCELLED, REFUNDED, and guest policy disabled", () => {
    expect(
      OrderLifecycleService.getCustomerCancellationEligibility({
        status: "CANCELLED",
        customerId: "cust-1",
      }).reasonCode,
    ).toBe("ALREADY_CANCELLED");

    expect(
      OrderLifecycleService.getCustomerCancellationEligibility({
        status: "REFUNDED",
        customerId: "cust-1",
      }).reasonCode,
    ).toBe("ALREADY_REFUNDED");

    expect(
      OrderLifecycleService.getCustomerCancellationEligibility(
        { status: "PAID", customerId: null, payments: [{ status: "CAPTURED" }] },
        { allowGuestCancellationBeforeDispatch: false },
      ).reasonCode,
    ).toBe("POLICY_DISABLED");
  });
});
