# MUSCHIO — Transactional Email & Notification Outbox Report

**Email Service Config Observed:** `apps/api/.env` targets `SMTP_HOST=smtppro.zoho.com` (`SMTP_PORT=465`) alongside PostgreSQL `NotificationOutbox` persistence (`apps/api/src/services/notification.service.ts`).  
**API Tests:** `apps/api/test/email-service.spec.ts` (`17/17` passed), `notifications-and-lifecycle.spec.ts` (`5/5` passed) in `task-4969`

---

## Verified Outbox, Templates & Security (`EML-*`)

| Check | Description | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **EML-01** | Transactional event template catalog across order, payment, cancel, return, refund & support states | **PASS** | `email-service.spec.ts` (`17/17` passed, `task-4969`); `NotificationEventType` covers 24 lifecycle events (`ORDER_PLACED` .. `SUPPORT_HUMAN_REPLY`). |
| **EML-02** | Buyer `naseefac786@gmail.com` outbox persistence on checkout & lifecycle events | **PASS** | Observed `NotificationOutbox` `EMAIL` jobs persisted for `naseefac786@gmail.com` (`MSC-2026-609697`, `task-4478`, plus `admin_email_outbox_582aa5.png` in `task-4592`). |
| **EML-03** | Email webhook signature enforcement | **PASS** | Unsigned email status webhooks rejected with `401` (`pw_lifecycle_and_support_e2e.mjs`, `task-4592`). |
| **EML-04** | Final Gmail inbox delivery verification (`naseefac786@gmail.com`) | **BLOCKED** | External inbox reading for `naseefac786@gmail.com` is unavailable locally (`BLK-03`); SMTP/outbox dispatch was exercised programmatically, while inbox arrival awaits recipient confirmation. |
