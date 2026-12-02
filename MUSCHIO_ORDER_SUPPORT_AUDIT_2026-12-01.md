# Muschio Order, Delivery, Return, and Support Audit

**Audit date:** 2026-12-01  
**Source baseline:** `ab6f150` (`fixed chat bot issues`)  
**Release decision:** **NO-GO** until the blocked production and legal gates below are closed.

## Executive result

The local implementation now fails closed when delivery is not explicitly configured, limits checkout addresses to the UAE, adds the missing human-support schema migration, and removes email/phone-only authorization from customer order lookup, cancellation, and returns. Unsupported fixed return windows, free-return promises, and automatic courier-booking language were removed from the main storefront and return email.

The live storefront does not yet demonstrate these changes. On 2026-12-01, `https://www.muschio.ae/en` still rendered GCC-wide delivery and fixed/free return claims. No deployment or production-data change was authorized or performed.

## Requirement matrix

| Area | Status | Evidence | Remaining gate |
|---|---|---|---|
| UAE-only checkout contract | PASS (source) | Shared address schema accepts only `AE`; checkout uses the same literal country. | Browser E2E in a runnable host. |
| Product-card image ratio | PASS (source), NOT VISUALLY TESTED | Shared product cards and collection sliders use a 4:5 image area; loading skeletons now match it. | Responsive visual QA at 375, 390, 768, 1024, and 1440 px in both locales. |
| Explore the Houses | PASS (source), NOT VISUALLY TESTED | Home and A-Z brand directory use the requested heading, two/mobile and five/desktop grid, logo/name fallback, whole-card links, search, and letter filters; no local `Official Atelier Partner` string remains. | Admin-to-storefront logo mutation and visual browser proof. |
| Banner management | PASS (source), NOT END-TO-END TESTED | Existing admin/API/storefront code covers desktop/mobile images, visibility, placement, previews, fallback, ordering, and layout metadata. | Admin mutation/persistence/storefront browser sequence and orphan metadata inspection against a test database. |
| Server-authoritative delivery pricing | PASS (source) | Checkout obtains the selected service and exact fee from `DeliveryService`; invalid service ids do not fall back. | Configure approved UAE rules in a non-production test environment. |
| Delivery inactive by default | PASS (source) | Both `DELIVERY_ENABLED=true` and valid `DELIVERY_RULES_JSON` are required; missing or invalid configuration returns no services. | Operations approval before activation. |
| Guest order lookup privacy | PASS (source) | Email and phone matching were removed. Access requires the signed-in owner or the signed checkout session backed by an inventory reservation. | Add OTP/signed-link recovery for customers who lose the checkout session (TRUST-003). |
| Cancellation authorization | PASS (source) | Customer cancellation uses the same signed owner/session proof and preserves row locking and lifecycle checks. | Automated route and concurrency tests. |
| Return authorization | PASS (source) | Customer returns use signed owner/session proof; admin creation has an explicit authorized bypass. | Counsel-approved eligibility policy and browser E2E. |
| Return promises and courier claims | PASS (source copy) | Fixed seven-day, free-return, and automatic collection promises were removed from primary storefront surfaces and confirmation email. | Legal approval and bilingual policy pages (TRUST-001). |
| Human support schema | PASS (migration authored) | Migration creates conversation/message tables, status/sender enums, indexes, and foreign keys. | Reconcile and apply on an isolated Neon branch; do not apply directly to production. |
| Guest support order linking | PASS (source) | Guests can send general messages but cannot attach an order/return by supplying contact data. Signed-in owners may link their own order. | Automated authorization tests. |
| Media filenames and collisions | PASS (source), NOT INTEGRATION-TESTED | Upload IDs retain a normalized recognizable base, `overwrite=false` prevents replacement, collisions retry with suffixes, and the original filename is stored through Cloudinary `filename_override` and exposed to library search. | Test duplicate/concurrent and Arabic filenames against a non-production Cloudinary folder. |
| Return inventory disposition | PASS (source) | Only inspected pristine/sealed items can increment saleable stock. Inventory and ledger failures now roll back the inspection instead of being swallowed. | Transaction/concurrency integration tests. |
| Polling and Vercel load | IMPROVED | Global admin order polling was reduced from 4.5 seconds to 15 seconds and remains foreground-only; active support polling remains scoped to the support view. | Measure request volume in preview and replace polling with scoped realtime when approved. |
| Next proxy method integrity | PARTIAL | Support routes are method-scoped; return creation is POST-only and PATCH returns 405. | Complete the SEC-002 method/RBAC matrix for every proxy route. |
| Collections visible on home | EXPLAINED, NOT MUTATED | Home lists only collections marked `isFeatured` and containing published products. A third admin collection can therefore be absent by design. | Inspect production collection flags/product publication on an isolated/read-only connection; no production mutation was authorized. |
| Live deployment parity | FAIL | Live output observed on the audit date still contains stale GCC and return claims. | Deploy only after explicit approval and all release gates pass. |
| Local TypeScript validation | PASS | Direct TypeScript checks passed for shared types, API, admin, and storefront after rebuilding API declarations. | Run the normal monorepo gate in CI. |
| Prisma schema validation | PASS | `prisma validate` completed successfully. | Migration rehearsal on an isolated Neon branch. |
| Automated tests | BLOCKED BY HOST | Vitest cannot load its config because esbuild child-process creation fails with Windows `spawn EPERM`. | Run in CI or a host that permits esbuild child processes. |
| Visual/browser QA | BLOCKED BY HOST | Local Next startup and the integrated browser host are unavailable in this session. | Test 320 px, 390 px, desktop, English, Arabic/RTL, light/dark, and keyboard flows in a runnable environment. |

## Security decisions

- Knowing an order number, email address, or phone number is not sufficient to read or mutate an order.
- Guest access is bound to the signed storefront session used at checkout and verified through its retained reservation.
- A lost guest session deliberately fails closed. OTP or a short-lived signed recovery link remains required for recovery.
- Admin return creation is separate from customer ownership checks and remains protected by admin authentication and the order-manager role.
- No production database, external service, delivery provider, payment provider, or deployment was changed during this audit.

## Verification performed

```powershell
pnpm --filter @muschio/types exec tsc --noEmit
pnpm --filter @muschio/api exec tsc --noEmit
pnpm --filter @muschio/api exec tsc
pnpm --filter @muschio/admin exec tsc --noEmit
pnpm --filter @muschio/storefront exec tsc --noEmit
pnpm --filter @muschio/api exec prisma validate
git diff --check
```

Vitest was attempted for the delivery and storefront-access suites but stopped at configuration startup with `spawn EPERM`; no test cases executed.

## Required next sequence

1. Run the migration and full automated suite on an isolated Neon branch/CI environment.
2. Complete the Next proxy route-by-method RBAC matrix and negative authorization tests.
3. Implement OTP or short-lived signed-link guest order recovery.
4. Obtain UAE counsel approval for privacy, terms, cookies, shipping, and returns/refunds pages.
5. Verify every authenticity, provenance, delivery, payment, address, phone, and social claim against owned evidence.
6. Perform responsive English/Arabic browser E2E and accessibility checks.
7. Only then request explicit approval for deployment and production configuration.
