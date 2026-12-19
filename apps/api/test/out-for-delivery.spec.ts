import { describe, expect, it } from "vitest";
import { NOTIFICATION_MATRIX } from "../src/services/notification.service";
import { buildOrderMilestones } from "../src/services/order-milestones";
import { storefrontOrder } from "../src/services/storefront-order";

describe("Out for Delivery — Email, Milestones & Driver Privacy", () => {
  it("renders OUT_FOR_DELIVERY email copy in English and Arabic with agent details", () => {
    const def = NOTIFICATION_MATRIX.OUT_FOR_DELIVERY;
    expect(def.sendEmail).toBe(true);
    expect(def.sendInAccount).toBe(true);

    const rendered = def.render({
      orderNumber: "MSC-2026-2001",
      trackingNumber: "ARX-554433",
      deliveryAgentName: "Tariq Hassan",
      deliveryAgentPhone: "+971501234567",
      deliveryAgentVehicle: "White Van DXB-1234",
      deliveryWindow: "2:00 PM - 5:00 PM",
      customerNote: "Call 10 minutes before arrival",
    });

    expect(rendered.subjectEn).toContain("Out for Delivery");
    expect(rendered.bodyEn).toContain("Tariq Hassan");
    expect(rendered.bodyEn).toContain("+971501234567");
    expect(rendered.bodyEn).toContain("White Van DXB-1234");
    expect(rendered.bodyEn).toContain("2:00 PM - 5:00 PM");
    expect(rendered.bodyEn).toContain("ARX-554433");

    expect(rendered.subjectAr).toContain("MSC-2026-2001");
    expect(rendered.bodyAr).toContain("Tariq Hassan");
    expect(rendered.bodyAr).toContain("+971501234567");
    expect(rendered.nextStepAr).toContain("+971501234567");
  });

  it("shows Out for Delivery between Shipped and Delivered without duplicating Shipped", () => {
    const result = buildOrderMilestones({
      order: {
        id: "ord-ofd",
        orderNumber: "MSC-2026-2002",
        status: "SHIPPED",
        currency: "AED",
        totalAmount: 500,
        createdAt: "2026-12-20T08:00:00.000Z",
        payments: [{ status: "CAPTURED" }],
        fulfillments: [
          {
            id: "ful-1",
            status: "DISPATCHED",
            shipments: [
              {
                id: "shp-1",
                carrier: "ARAMEX",
                trackingNumber: "ARX-100",
                status: "OUT_FOR_DELIVERY",
                shippedAt: "2026-12-20T09:00:00.000Z",
                deliveryAgentName: "Tariq Hassan",
                deliveryAgentPhone: "+971501234567",
              },
            ],
          },
        ],
      },
      businessEvents: [
        {
          id: "be-ofd",
          eventName: "SHIPMENT_OUT_FOR_DELIVERY",
          payload: {
            shipmentId: "shp-1",
            deliveryAgentName: "Tariq Hassan",
            deliveryAgentPhone: "+971501234567",
            deliveryWindow: "2:00 PM - 5:00 PM",
          },
          createdAt: "2026-12-20T11:00:00.000Z",
        },
      ],
    });

    expect(result.events.filter((e) => e.status === "SHIPPED")).toHaveLength(1);
    const ofd = result.events.find((e) => e.status === "OUT_FOR_DELIVERY");
    expect(ofd).toBeDefined();
    expect(ofd?.descriptionEn).toContain("Tariq Hassan");
    expect(ofd?.descriptionEn).toContain("+971501234567");
  });

  it("hides agent phone number from customer timeline after DELIVERED while keeping it for admin", () => {
    const order = {
      id: "ord-del",
      orderNumber: "MSC-2026-2003",
      status: "DELIVERED",
      currency: "AED",
      totalAmount: 500,
      createdAt: "2026-12-20T08:00:00.000Z",
      payments: [{ status: "CAPTURED" }],
      fulfillments: [
        {
          id: "ful-1",
          status: "DELIVERED",
          shipments: [
            {
              id: "shp-1",
              carrier: "ARAMEX",
              trackingNumber: "ARX-100",
              status: "DELIVERED",
              deliveryAgentName: "Tariq Hassan",
              deliveryAgentPhone: "+971501234567",
            },
          ],
        },
      ],
    };
    const events = [
      {
        id: "be-ofd",
        eventName: "SHIPMENT_OUT_FOR_DELIVERY",
        payload: {
          shipmentId: "shp-1",
          deliveryAgentName: "Tariq Hassan",
          deliveryAgentPhone: "+971501234567",
        },
        createdAt: "2026-12-20T11:00:00.000Z",
      },
    ];

    const customerOfd = buildOrderMilestones({ order, businessEvents: events, isAdmin: false }).events.find(
      (e) => e.status === "OUT_FOR_DELIVERY",
    );
    expect(customerOfd?.descriptionEn).not.toContain("+971501234567");

    const adminOfd = buildOrderMilestones({ order, businessEvents: events, isAdmin: true }).events.find(
      (e) => e.status === "OUT_FOR_DELIVERY",
    );
    expect(adminOfd?.descriptionEn).toContain("+971501234567");
  });

  it("exposes deliveryAgent in storefrontOrder only while OUT_FOR_DELIVERY", () => {
    const active = storefrontOrder({
      id: "ord-1",
      orderNumber: "MSC-1",
      status: "SHIPPED",
      totalAmount: 100,
      fulfillments: [
        {
          shipments: [
            {
              status: "OUT_FOR_DELIVERY",
              carrier: "LOCAL_COURIER",
              trackingNumber: "TRK-1",
              deliveryAgentName: "Tariq Hassan",
              deliveryAgentPhone: "+971501234567",
              deliveryAgentVehicle: "Van 4",
              deliveryWindow: "2-5 PM",
            },
          ],
        },
      ],
    });
    expect(active.deliveryAgent).toEqual({
      name: "Tariq Hassan",
      phone: "+971501234567",
      vehicle: "Van 4",
      window: "2-5 PM",
      outForDeliveryAt: null,
    });

    const delivered = storefrontOrder({
      id: "ord-2",
      orderNumber: "MSC-2",
      status: "DELIVERED",
      totalAmount: 100,
      fulfillments: [
        {
          shipments: [
            {
              status: "OUT_FOR_DELIVERY",
              carrier: "LOCAL_COURIER",
              trackingNumber: "TRK-2",
              deliveryAgentName: "Tariq Hassan",
              deliveryAgentPhone: "+971501234567",
            },
          ],
        },
      ],
    });
    expect(delivered.deliveryAgent).toBeNull();
  });
});
