# MUSCHIO — Release Blockers & Scope Boundaries

This document separates verified capabilities from genuine environmental blockers observed during execution.

---

## Active Release Blockers (Environment / Credentials Required)

| ID | Blocker | Affected Scope | Why Blocked Locally | Resolution Required |
| :--- | :--- | :--- | :--- | :--- |
| **BLK-01** | Missing Stripe API & Webhook Keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_ENABLED=false`) | Phases 7, 8, 18, 21 (live Stripe Checkout session creation, real `4242...` card charges, sandbox Apple/Google Pay wallets, Stripe Test API full/partial refunds, Stripe decline test cards) | Neither `apps/api/.env` nor `apps/storefront` has Stripe keys configured. Automated HTTP-mocked tests (`stripe-lifecycle-mocked.spec.ts`, `stripe-security.spec.ts`) cover backend logic, but **live Stripe API & Hosted Checkout network round-trips are NOT executed**. | Supply Stripe Test Mode keys (`sk_test_...`, `whsec_...`) for staging verification, then Live keys (`sk_live_...`) for production activation. |
| **BLK-02** | Stripe CLI Absent (`STRIPE_CLI=NOT_INSTALLED`) | Local live webhook forwarding (`stripe listen`) | `Get-Command stripe` confirmed Stripe CLI binary is absent on the workstation. | Install Stripe CLI and run `stripe listen --forward-to http://localhost:4000/api/v1/webhooks/stripe` alongside test keys. |
| **BLK-03** | External Gmail Inbox Read Access Unavailable (`naseefac786@gmail.com`) | Phase 23 / `EML-*` actual inbox delivery confirmation | Local runtime configures `SMTP_HOST=smtppro.zoho.com` (`465`) and queues `NotificationOutbox` rows (with `EMAIL` records observed), but we have no authenticated mailbox reader for `naseefac786@gmail.com` to verify final inbox arrival, threading, and spam placement. | Owner (`naseefac786@gmail.com`) or staging test mailbox check after sending real test transactions. |
| **BLK-04** | Delivery Disabled by Default in `.env.example` (`DELIVERY_ENABLED=false`) | Checkout courier selection & shipping calculation | Intentionally fail-closed until operational shipping rules/rates are approved (`DELIVERY.md`). During local E2E runs, delivery rules were temporarily injected via runtime environment only. | Configure approved UAE `DELIVERY_RULES_JSON` and set `DELIVERY_ENABLED=true` in production environment variables before launch. |
| **BLK-05** | Playwright WebKit & Physical Mobile Hardware Not Executed | Cross-engine iOS Safari / Apple Pay Express UI verification on physical devices | `webkit-2388` browser binary is absent on Windows workstation, and Apple Pay requires Apple device / HTTPS domain verification in Stripe Dashboard. | Run `npx playwright install webkit` and smoke-test checkout/PDP on iPhone Safari (and Chrome Android for Google Pay) with TLS + verified domain. |

---

## Known Non-Blocking Advisories (Verified / Accepted with Context)

1. **Hosted Checkout Wallet Granularity:** Toggle controls for `applePayEnabled` and `googlePayEnabled` hide/block those methods inside Muschio's storefront UI and `POST /api/v1/checkout`, whereas Stripe's hosted `checkout.stripe.com` page follows Stripe Dashboard payment-method rules unless Payment Element / Payment Method Configurations (`pmc_...`) are adopted. Surfaced transparently in Admin Health Panel (`PaymentService.getHealthSnapshot()`).
2. **`reviews.spec.ts` Opt-In Guard:** `apps/api/test/reviews.spec.ts` skips its 5 tests unless `RUN_DATABASE_INTEGRATION_TESTS=true` (`29 passed | 1 skipped (30 files)` in `task-4969`).
3. **ESLint / Bundle Advisories:** `apps/storefront` lint previously reported 4 non-blocking warnings (`0` errors) and Vite Admin bundle chunk exceeded 500 kB (`index-BhWJ7X5-.js` `901.73 kB`).
