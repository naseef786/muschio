# MUSCHIO — Admin Payment Settings Guide

## Overview

Payment method configuration is controlled centrally by `SUPER_ADMIN` users in **Admin → Settings → Payments → Payment Methods** (`apps/admin/src/components/AdminPaymentSettings.tsx`), backed by PostgreSQL persistence (`SettingsService` via `BusinessEvent` `SYSTEM / payment_settings`) and shared contracts in `packages/types/src/payment-settings.ts`.

Storefront UI choices never grant payment authority: the backend resolves availability on every quote, render, checkout submission, and API call.

---

## Authoritative Configuration Hierarchy

Payment availability is resolved server-side by `PaymentService.getEffectiveAvailability()` and `resolvePaymentAvailability()`:

1. **Deployment Safeguard (`PAYMENTS_ENABLED`) & Credentials (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENT_PROVIDER=stripe`):**
   - If `PAYMENTS_ENABLED !== "true"` or Stripe keys fail validation (`sk_test_` / `sk_live_` >= 12 chars and `whsec_` >= 12 chars), **all** online Stripe methods (`CREDIT_CARD`, `APPLE_PAY`, `GOOGLE_PAY`) remain forcibly unavailable regardless of Admin UI toggles.
   - `PaymentService.stripeCredentialsValid()` checks whether Stripe keys are syntactically valid independently of checkout toggles.
2. **Admin Master Stripe Switch (`stripeEnabled`):**
   - Disabling `stripeEnabled` pauses new online checkouts (`CREDIT_CARD`, `APPLE_PAY`, `GOOGLE_PAY`) immediately across storefront checkout and `POST /api/v1/checkout`.
   - **Settlement & Refunds Preserved:** Existing in-flight Stripe webhooks (`handleStripeWebhook`) and Admin full/partial Stripe refunds (`refundOrder` / `recordManualRefund`) check `stripeCredentialsValid()` rather than checkout availability, so pausing new online sales does **not** break webhooks or refunds for prior Stripe orders.
3. **Individual Method Toggles:**
   - `cardEnabled` (`CREDIT_CARD`)
   - `applePayEnabled` (`APPLE_PAY`)
   - `googlePayEnabled` (`GOOGLE_PAY`)
   - `codEnabled` (`CASH_ON_DELIVERY`)
4. **COD Order Context Rules (`codRules`):**
   - `eligibleCountries` (default `["AE"]`)
   - `eligibleEmirates` (empty = all configured UAE emirates)
   - `minOrderAed` / `maxOrderAed` (optional subtotal bounds in AED; `min > max` rejected `400 INVALID_COD_RANGE`)
   - `serviceChargeAed` (`0`–`500` AED optional surcharge enforced server-side during checkout calculation)
   - `eligibleDeliveryServiceIds` (empty = all delivery options)

---

## Admin Capabilities & Controls

- **RBAC Enforcement:** Reading/updating `/api/v1/admin/payments/settings`, viewing `/api/v1/admin/payments/health`, and recording COD collection (`POST /api/v1/admin/orders/:id/cod-collect`) require an authenticated `SUPER_ADMIN` (or order management permission for COD collection where configured); unauthenticated requests return `401` and lower roles return `403`.
- **Method Presentation & Ordering:** Per-method EN/AR labels (`labelEn`, `labelAr`), EN/AR descriptions (`descriptionEn`, `descriptionAr`), availability captions, and `sortOrder` (`1`–`20`), plus `preferredMethod`.
- **All-Methods-Disabled Suspension Guard:** Turning off both online Stripe methods and COD requires an explicit Admin confirmation modal and optionally custom EN/AR suspension messages (`suspendCheckoutReasonEn`, `suspendCheckoutReasonAr`). Storefront checkout displays `#all-payments-unavailable-notice` and disables order submission.
- **Optimistic Concurrency (`version` / `expectedVersion`):** Concurrent saves with a stale `expectedVersion` return `409 CONCURRENT_SETTINGS_CONFLICT` to prevent silent overwrites.
- **Masked Gateway Health Panel:** `/api/v1/admin/payments/health` returns `STRIPE_MODE` (`UNCONFIGURED` / `TEST` / `LIVE`), credential presence flags, and masked suffixes without ever exposing secret keys.
- **Audit Trail:** Every change appends an audit reason (`reason`) and diff into `AuditLog` and `BusinessEvent`, visible in Admin history.

---

## Recording Cash on Delivery Collection

When a COD order is delivered and collected:

1. Open the order in **Admin → Orders → Order Detail Modal**.
2. Enter the courier collection reference (`admin-cod-collect-ref`) and click **Record COD Collection** (`admin-cod-collect-btn` -> `POST /api/v1/admin/orders/:id/cod-collect`).
3. The backend transitions payment state atomically and blocks duplicate submissions with `409 ALREADY_COLLECTED`.

---

## Known Stripe Hosted Checkout Wallet Caveat

Disabling `applePayEnabled` or `googlePayEnabled` in Admin hides those options from `/checkout` and rejects direct `POST /api/v1/checkout` calls with `paymentMethod: "APPLE_PAY" | "GOOGLE_PAY"`. Inside Stripe's external hosted Checkout page (`checkout.stripe.com`), wallet button visibility is governed by Stripe Dashboard's Payment Method settings unless Stripe Payment Element or explicit Stripe Payment Method Configurations (`pmc_...`) are integrated. This disclosure is surfaced directly inside the Admin Payment Health Panel.
