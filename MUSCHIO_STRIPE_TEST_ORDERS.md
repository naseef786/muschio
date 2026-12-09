# MUSCHIO — Test Orders Registry (`naseefac786@gmail.com`)

**Designated Buyer Email:** `naseefac786@gmail.com`

---

## 1. Ephemeral E2E Orders Exercised & Cleaned After Browser Suites

These orders were created through live Chromium runs against compiled production servers (`:3000`, `:4000`, `:5173`) and subsequently cleaned from PostgreSQL by automated test teardown / `cleanup_audit.mjs` (`totalOrders: 8` baseline):

| Order Number | Payment Method | Suite / Task | Workflow Verified |
| :--- | :--- | :--- | :--- |
| `MSC-2026-609697` | `CASH_ON_DELIVERY` | `pw_master_ui_e2e.mjs` (`task-4478`) | Buyer `naseefac786@gmail.com` checkout -> Order placement -> `NotificationOutbox` `EMAIL` queued |
| `MSC-2026-839015` | `CASH_ON_DELIVERY` | `pw_lifecycle_and_support_e2e.mjs` (`task-4592`) | Full lifecycle `FULFILLING` -> `SHIPPED` (`UAE-TRK-582aa5`) -> `DELIVERED`, returns (`RET-2026-411879`, `RET-2026-575029`), store credit (`CREDIT-RET-232156`), support chat (`SUP-2026-468510`) |
| `MSC-2026-673436` | `CASH_ON_DELIVERY` | `pw_payment_settings_e2e.mjs` (`task-4944`) | Admin `Record COD Collection` (`admin-cod-collect-btn`) + duplicate `409 ALREADY_COLLECTED` guard |

---

## 2. Persisted Baseline Orders Found in Neon (`naseefac786@gmail.com`)

Verified directly via Prisma query on Neon PostgreSQL:

| Order Number | Order Status | Payment Provider | Payment Status | Amount (AED) |
| :--- | :--- | :--- | :--- | :--- |
| `MSC-2026-331848` | `PENDING` | `CASH_ON_DELIVERY` | `INITIATED` | `620` |
| `MSC-2026-199386` | `PAYMENT_FAILED` | `CASH_ON_DELIVERY` | `INITIATED` | `620` |
| `MSC-2026-281073` | `PAYMENT_FAILED` | `CASH_ON_DELIVERY` | `INITIATED` | `1750` |
| `MSC-2026-391856` | `PAYMENT_FAILED` | `CREDIT_CARD` | `INITIATED` | `1750` |
| `MSC-2026-852363` | `PAYMENT_FAILED` | `CREDIT_CARD` | `INITIATED` | `845` |
| `MSC-2026-784914` | `PAYMENT_FAILED` | `CREDIT_CARD` | `INITIATED` | `835` |

---

## 3. Pending Live Stripe Test Mode Transactions

Live `sk_test_...` Checkout Sessions (`cs_test_...`), PaymentIntents (`pi_...`), and Stripe Refunds (`re_...`) remain **BLOCKED** pending Stripe Test Mode credentials & `stripe` CLI (`BLK-01`, `BLK-02`).
