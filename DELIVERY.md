# Delivery module

Delivery is inactive by default. The storefront exposes UAE options through POST /api/v1/delivery/quote, shared validated contracts, a delivery-information page, and checkout selection. Checkout recalculates the selected service from server-side prices. No courier booking or live tracking is claimed.

Super administrators manage delivery under the admin settings panel. Enable delivery, configure at least one UAE service, and save; settings are stored in the database and used for both quotes and checkout. The supplied UAE service is prefilled but disabled until saved and enabled. Each service needs a unique ID, English and Arabic names, fee in fils, and minimum/maximum business days. The optional free-above amount is also in fils (100 fils = AED 1). A zero fee makes delivery free at every order value. Invalid or unavailable settings fail closed. Only AED and UAE delivery are supported.

Example configuration (illustrative; obtain approved operational rates before activation):

```json
[{"id":"uae-standard","country":"AE","name":"Standard delivery","nameAr":"التوصيل العادي","feeFils":3500,"freeAboveFils":50000,"minBusinessDays":2,"maxBusinessDays":4}]
```

The DeliveryProvider interface is the extension point for a courier. Connect it server-side to existing Fulfillment and Shipment records. Before launch, add authenticated/idempotent carrier webhooks, operational retry handling, rate approval, address validation, and authorized customer tracking access. Courier credentials must stay in server environment variables.

The existing manual fulfillment endpoints remain separate. Customer order lookup and mutation require either the signed-in order owner or the signed storefront session retained from checkout. Email addresses and phone numbers are identifiers, not ownership proof.
