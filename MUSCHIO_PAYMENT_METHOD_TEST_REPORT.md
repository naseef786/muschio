# MUSCHIO — Payment Method Management & Checkout Verification Report

**Browser Evidence:** `pw_payment_settings_e2e.mjs` (`task-4944`, run `796b85` against compiled production servers `:3000`, `:4000`, `:5173`)  
**API Integration Tests:** `apps/api/test/payment-settings.spec.ts` (`3/3` passed in `task-4969`)

---

## 1. Admin Governance, Security & RBAC (`PAY-*`)

| Check | Description | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **PAY-01** | Unauthenticated & non-`SUPER_ADMIN` blocked from payment settings | **PASS** | `pw_payment_settings_e2e.mjs`: `unauthStatus: 401`, `forbiddenStatus: 403` (`ORDER_MANAGER`). |
| **PAY-02** | Gateway Health Panel masks secret keys | **PASS** | `healthHasExposedSecret: false` across `/api/v1/admin/payments/health` & Admin UI (`admin_payment_settings.png`). |
| **PAY-03** | Deployment (`PAYMENTS_ENABLED`) & credential hierarchy overrides Admin toggles | **PASS** | `payment-settings.spec.ts` #1: even with `stripeEnabled=true` in Admin settings, unconfigured deployment forces `CREDIT_CARD`/`APPLE_PAY`/`GOOGLE_PAY` false. |
| **PAY-04** | Optimistic concurrency conflict guard | **PASS** | Stale `expectedVersion` rejected with `409 CONCURRENT_SETTINGS_CONFLICT`; invalid COD bounds rejected `400 INVALID_COD_RANGE`. |

---

## 2. Dynamic Checkout Availability, All-Disabled Guard & Localization (`WAL-*` / `PAY-*`)

| Check | Description | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **PAY-05** | Disabling COD in Admin hides COD option and blocks direct API COD orders | **PASS** | `disabledCodApiStatus: 400`; UI hides disabled method. |
| **PAY-06** | Disabling all payment methods shows suspension banner & locks checkout submit | **PASS** | `allDisabledBannerVisible: true`, `submitDisabledWhenAllOff: true`, `codVisibleWhenAllDisabled: true` (i.e. COD count = 0 when all disabled, screenshot `checkout_all_payments_disabled.png`). |
| **PAY-07** | Mid-checkout Admin disable protection on submit | **PASS** | `midCheckoutBlocked: true`: revalidating availability on checkout `submit()` blocks order placement when Admin disables method mid-session. |
| **PAY-08** | Arabic (`ar`) RTL checkout payment section responsiveness (`390x844`) | **PASS** | `arDir: "rtl"`, `arCheckoutOverflow: false`, Arabic labels (`الدفع عند الاستلام`, `البطاقة الائتمانية`) rendered (`mobile_checkout_ar.png`). |
| **WAL-01** | Muschio storefront & API hide/reject disabled `APPLE_PAY` / `GOOGLE_PAY` | **PASS** | `resolvePaymentAvailability` & `assertMethodAvailableAsync` enforce individual wallet flags cleanly. |
| **WAL-02** | Live Apple Pay / Google Pay sandbox UI & Safari/Chrome wallet sheets | **BLOCKED** | Requires Stripe Test Mode keys (`BLK-01`) + Playwright WebKit / HTTPS Apple Pay merchant domain (`BLK-05`). |

---

## 3. Cash on Delivery (`COD-*`) Rules & Collection Settlement

| Check | Description | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **COD-01** | Server enforces `codRules` bounds (`minOrderAed`, `maxOrderAed`, optional fee, country/emirate) | **PASS** | `payment-settings.spec.ts` #2 passed (`task-4969`): rejects out-of-range orders before order creation. |
| **COD-02** | Live UI COD order creation (`naseefac786@gmail.com`) + COD collection settlement | **PASS** | `pw_payment_settings_e2e.mjs`: created COD order `MSC-2026-673436`, collected via Admin modal (`admin_cod_collected.png`). |
| **COD-03** | Duplicate COD collection prevention | **PASS** | Second collection call rejected with `dupCodStatus: 409` (`ALREADY_COLLECTED`). |
