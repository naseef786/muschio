# MUSCHIO — Return & Refund Workflow E2E Report

**Browser Evidence:** `pw_lifecycle_and_support_e2e.mjs` (`task-4592`)  
**API Integration Tests:** `apps/api/test/returns-and-refunds.spec.ts` (`5/5` passed), `stripe-lifecycle-mocked.spec.ts` (`3/3` passed), `payment-settings.spec.ts` (`3/3` passed) in `task-4969`

---

## Verified Return, Inspection & Refund Capabilities (`RET-*` / `REF-*`)

| Check | Workflow Stage | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **RET-01** | 7-day return submission & RMA generation (`RET-YYYY-XXXX`) | **PASS** | `pw_lifecycle_and_support_e2e.mjs` (`RET-2026-411879`, `RET-2026-575029`); `returns-and-refunds.spec.ts` #1 passed (`task-4969`). |
| **RET-02** | Over-quantity return rejection | **PASS** | `pw_lifecycle_and_support_e2e.mjs` (`task-4592`): quantity above order item limit rejected with `400`. |
| **RET-03** | Return logistics progression (approval, pickup scheduled, collected, received) | **PASS** | Verified in `returns-and-refunds.spec.ts` #2 (`task-4969`) and browser tracker (`customer_track_returns_582aa5.png`). |
| **RET-04** | Physical inspection disposition & idempotent restock (`RESTOCK_SELLABLE`) | **PASS** | `task-4592`: opened package blocked restock; pristine inspection restocked once (`pristineReturnRestockedOnce: true`); `returns-and-refunds.spec.ts` #3 passed. |
| **REF-01** | Luxury Store Credit voucher issuance (`CREDIT-RET-*`) | **PASS** | `pw_lifecycle_and_support_e2e.mjs` (`CREDIT-RET-232156`) + `returns-and-refunds.spec.ts` #4 passed (`task-4969`). |
| **REF-02** | Manual/COD refund reconciliation & reference validation | **PASS** | `pw_lifecycle_and_support_e2e.mjs`: manual refund reference validated; `returns-and-refunds.spec.ts` #5 marked order `REFUNDED`. |
| **REF-03** | Automated Stripe refund (`refundOrder`), duplicate rejection & `charge.refunded` webhook | **PASS (Mocked HTTPS Boundary)** | `stripe-lifecycle-mocked.spec.ts` #2 & #3 passed (`task-4969`), including when Admin pauses `stripeEnabled=false` (`payment-settings.spec.ts` #3). |
| **REF-04** | Live Stripe Test API full & partial refund against sandbox charge | **BLOCKED** | Awaiting Stripe Test Mode keys & `stripe` CLI (`BLK-01`, `BLK-02`). |
