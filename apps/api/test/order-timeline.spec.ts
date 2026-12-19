import { describe, expect, it } from "vitest";
import { visibleOrderUpdates } from "../src/services/checkout.service";

describe("customer order timeline", () => {
  const at = new Date("2026-12-07T15:48:00Z");

  it("shows repeated callbacks for one payment session only once", () => {
    const events = [1, 2, 3].map((index) => ({
      id: `payment-${index}`,
      eventName: "ORDER_PAID",
      payload: { sessionId: "cs_test_one" },
      createdAt: at,
    }));

    expect(visibleOrderUpdates(events)).toMatchObject([
      { id: "payment-1", status: "PAID", titleEn: "Payment Confirmed" },
    ]);
  });

  it("uses the event's status, not the order's later refunded status", () => {
    const events = visibleOrderUpdates([{
      id: "fulfilling",
      eventName: "ORDER_FULFILLING",
      payload: { previousStatus: "PAID", newStatus: "FULFILLING" },
      createdAt: at,
    }]);

    expect(events[0]).toMatchObject({
      status: "FULFILLING",
      titleEn: "Preparing",
      descriptionEn: "Your items are being prepared for shipping.",
    });
    expect(events[0].descriptionEn).not.toContain("REFUNDED");
  });

  it("keeps customer notes while hiding internal and duplicate placed events", () => {
    const events = visibleOrderUpdates([
      { id: "created", eventName: "ORDER_CREATED", payload: {}, createdAt: at },
      { id: "internal", eventName: "ORDER_INTERNAL_NOTE", payload: { note: "private" }, createdAt: at },
      { id: "note", eventName: "ORDER_CUSTOMER_NOTE", payload: { note: "Preparing your order" }, createdAt: at },
    ]);

    expect(events).toHaveLength(1);
    expect(events[0].descriptionEn).toBe("Preparing your order");
  });
});
