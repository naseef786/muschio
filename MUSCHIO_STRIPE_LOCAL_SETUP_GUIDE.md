# MUSCHIO — Stripe Local Setup Guide (Test Mode)

This guide covers enabling Stripe Test Mode (`sk_test_...` / `whsec_...`) locally for Muschio's Express API (`apps/api`) and Next.js Storefront (`apps/storefront`).

---

## Prerequisites

1. **Stripe Account (Test Mode):** Access to Stripe Dashboard in Test Mode to obtain a Test Secret Key (`sk_test_...`).
2. **Stripe CLI:** Required locally to forward signed webhook events (`checkout.session.completed`, `checkout.session.expired`, `charge.refunded`) to `localhost`.
   - Windows installation example (Scoop/Winget or official release binary): ensure `stripe --version` resolves on `PATH`.
   - Login: `stripe login`

> **Current Local Environment Observation:** As verified during this session, `stripe` CLI is not installed (`STRIPE_CLI=NOT_INSTALLED`) and Stripe secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_ENABLED`) are unset in local `.env` files. Follow the steps below once credentials are ready.

---

## Step 1 — Start Webhook Forwarding (Stripe CLI)

Open a dedicated terminal and start forwarding webhooks to your local API or storefront proxy:

```powershell
stripe listen --forward-to http://localhost:4000/api/v1/webhooks/stripe --events checkout.session.completed,checkout.session.expired,charge.refunded
```

*(If testing through the storefront Next.js proxy on port `3000`, point `--forward-to http://localhost:3000/api/v1/webhooks/stripe` and ensure both apps share the same `STRIPE_WEBHOOK_SECRET`.)*

Copy the `whsec_...` signing secret printed by `stripe listen`.

---

## Step 2 — Configure Local Environment Variables (Never Commit Secrets)

Add the Stripe Test Mode keys to **both** local runtime `.env` files (`apps/api/.env` and `apps/storefront/.env.local`):

```env
# Stripe Test Mode
PAYMENTS_ENABLED=true
PAYMENT_PROVIDER=stripe
STRIPE_SECRET_KEY="sk_test_YOUR_TEST_SECRET_KEY"
STRIPE_WEBHOOK_SECRET="whsec_YOUR_CLI_SIGNING_SECRET"

# Delivery Rules (required alongside checkout if testing delivery selection locally)
DELIVERY_ENABLED=true
DELIVERY_RULES_JSON='[{"id":"uae-standard","country":"AE","name":"White-Glove UAE Courier","nameAr":"توصيل الإمارات السريع","feeFils":0,"freeAboveFils":50000,"minBusinessDays":1,"maxBusinessDays":2}]'
```

Also verify local URLs match the services you are running:

```env
API_URL="http://localhost:4000"
STOREFRONT_URL="http://localhost:3000"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
CORS_ORIGIN="http://localhost:3000,http://localhost:5173"
```

---

## Step 3 — Start Services & Verify Admin Health Panel

```powershell
pnpm build
# Terminal 1: API
pnpm --filter @muschio/api start
# Terminal 2: Storefront
pnpm --filter @muschio/storefront start
# Terminal 3: Admin
pnpm --filter @muschio/admin preview -- --port 5173
```

1. Log in as `SUPER_ADMIN` in **Admin (`http://localhost:5173`) → Settings → Payments → Payment Methods**.
2. Confirm the Health Panel shows **Mode: `TEST`**, deployment safeguard `ON`, credentials configured, and masked key suffix.
3. Ensure **Stripe Online Gateway** (`stripeEnabled`) and desired payment methods are toggled ON and saved.

---

## Step 4 — Verify Test Mode Checkout & Refund

1. Visit `http://localhost:3000/en`, add an item to bag, go to `/en/checkout`, and place an order for `naseefac786@gmail.com` selecting Credit/Debit Card.
2. Complete Stripe Hosted Checkout with a Stripe test card (`4242 4242 4242 4242`, any future expiry, any 3-digit CVC).
3. Observe `stripe listen` delivering `checkout.session.completed` -> `200`, order payment status advancing to `CAPTURED`/`PAID`, and stock transitioning from `reservedQuantity` to committed deduction.
4. Trigger a full or partial refund in Admin Order Detail and confirm `charge.refunded` reconciliation updates order/refund state and enqueues email notification.
