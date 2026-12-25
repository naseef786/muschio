# MUSCHIO — Stripe Production Activation Guide

This checklist governs safe activation of Stripe payments and transactional notifications in production without any code changes.

---

## 1. Required Environment Variables per Deployed Service

All secrets must be stored strictly in host secret managers (never committed to git, client bundles, or logs). Reference [`.env.example`](file:///d:/Projects/muschio/.env.example).

### `apps/api` (Backend REST API) & `apps/storefront` (Next.js App Router on Vercel)

| Variable | Value / Format | Required By | Notes |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL pooled connection URI | `api`, `storefront` | Supabase transaction pooler with `pgbouncer=true` and SSL |
| `DIRECT_URL` | PostgreSQL session or direct URI | `api` (migrations) | Used by `prisma migrate deploy` |
| `PAYMENTS_ENABLED` | `true` (set last, after keys exist) | `api`, `storefront` | Keep `false` until keys are verified |
| `PAYMENT_PROVIDER` | `stripe` | `api`, `storefront` | Server gateway selector |
| `STRIPE_SECRET_KEY` | `sk_live_...` (or `sk_test_...` for staging) | `api`, `storefront` | Must remain server-only |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` | `api`, `storefront` | Used for HMAC SHA-256 verification (`verifyStripeSignature`) |
| `JWT_SECRET` | 32+ char random string | `api`, `storefront` | Customer session signing |
| `ADMIN_JWT_SECRET` | 32+ char random string | `api`, `storefront` | Admin session signing |
| `CRON_SECRET` | 32+ char random string | `api`, `storefront` | Outbox/background job auth |
| `DELIVERY_ENABLED` | `true` / `false` | `api`, `storefront` | Fails closed if `false` or rules invalid |
| `DELIVERY_RULES_JSON` | JSON array of UAE courier policies | `api`, `storefront` | Validated by `DeliveryRulesSchema` |
| `EMAIL_FROM` / `SMTP_*` / `SENDGRID_*` | Verified sender credentials | `api` | Outbox worker dispatch |
| `CLOUDINARY_URL` & `CLOUDINARY_*` | Cloudinary media credentials | `api`, `storefront` | Upload signing & asset management |

### `apps/admin` (Vite Static SPA)

- Set `VITE_API_URL` (and public `VITE_CLOUDINARY_*` values if used) **only** if Admin is hosted on a separate origin from `storefront`.
- **Never** add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `JWT_SECRET`, or `DATABASE_URL` to `VITE_*` or `NEXT_PUBLIC_*` variables.

---

## 2. Stripe Dashboard Webhook Setup

1. In **Stripe Dashboard → Developers → Webhooks**, add endpoint:
   - Production URL: `https://<production-domain>/api/v1/webhooks/stripe`
   - *(Adjust path only if `/api/v1` is mounted behind a distinct API subdomain.)*
2. Subscribe to minimum required events implemented in `PaymentService.handleStripeWebhook()`:
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `charge.refunded`
3. Copy the endpoint **Signing secret** (`whsec_...`) into `STRIPE_WEBHOOK_SECRET` on both `apps/api` and `apps/storefront`.

---

## 3. Cutover Sequence (Staging First, Then Live)

1. Verify Prisma migrations are applied: `npx prisma migrate status` (`6` migrations applied, up to date).
2. Deploy with `STRIPE_SECRET_KEY` (`sk_test_...` first on staging), `STRIPE_WEBHOOK_SECRET`, and `PAYMENTS_ENABLED=true`.
3. Redeploy/restart both `api` and `storefront` so environment updates take effect.
4. Sign in to Admin (`SUPER_ADMIN`) → **Settings → Payments → Payment Methods**, inspect the Health Panel (mode, masked suffix, deployment safeguard `ON`), and configure enabled methods and COD rules.
5. Execute a staging end-to-end smoke check (`CREDIT_CARD`, webhook `checkout.session.completed` -> `200`, refund -> `charge.refunded`, and one controlled email confirmation).
6. Swap `sk_test_...` -> `sk_live_...` and staging webhook secret -> live endpoint `whsec_...`, redeploy, confirm **Mode: `LIVE`** in Admin Health Panel, and execute one supervised live small-value verification (if operationally approved).
7. **Instant Operational Emergency Off-Switch (Zero Redeploy):** A `SUPER_ADMIN` can toggle off `stripeEnabled` in **Admin → Settings → Payments** at any time to pause new Stripe checkouts while keeping webhooks and refunds for prior orders working.
