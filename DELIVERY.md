# Delivery module

Delivery is inactive by default. The storefront exposes UAE options through POST /api/v1/delivery/quote, shared validated contracts, a delivery-information page, and checkout selection. Checkout recalculates the selected service from server-side prices. No courier booking or live tracking is claimed.

To activate, set DELIVERY_ENABLED=true on the API and supply DELIVERY_RULES_JSON as a JSON array of UAE policies. Each policy needs a unique id, country (`AE`), English and Arabic names, feeFils, minBusinessDays, and maxBusinessDays. Optional freeAboveFils is the free-shipping threshold. Rates are AED only; other currencies are rejected. A missing flag, missing rules, malformed rules, or a non-UAE checkout address fails closed.

Example configuration (illustrative; obtain approved operational rates before activation):

```json
[{"id":"uae-standard","country":"AE","name":"Standard delivery","nameAr":"التوصيل العادي","feeFils":3500,"freeAboveFils":50000,"minBusinessDays":2,"maxBusinessDays":4}]
```

The DeliveryProvider interface is the extension point for a courier. Connect it server-side to existing Fulfillment and Shipment records. Before launch, add authenticated/idempotent carrier webhooks, operational retry handling, rate approval, address validation, and authorized customer tracking access. Courier credentials must stay in server environment variables.

The existing manual fulfillment endpoints remain separate. Customer order lookup and mutation require either the signed-in order owner or the signed storefront session retained from checkout. Email addresses and phone numbers are identifiers, not ownership proof.
