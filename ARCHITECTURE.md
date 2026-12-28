# System Architecture — Muschio Luxury E-Commerce Platform

## Monorepo Dependency Graph

```
                   +------------------------+
                   |    @muschio/config     |
                   +-----------+------------+
                               |
               +---------------+---------------+
               |                               |
               v                               v
     +-------------------+           +-------------------+
     |  @muschio/types   |           |   @muschio/ui     |
     +---------+---------+           +---------+---------+
               |                               |
       +-------+-------+---------------+-------+
       |               |               |
       v               v               v
+--------------+ +-----------+ +---------------+
|   apps/api   | |apps/store | |  apps/admin   |
+--------------+ +-----------+ +---------------+
```

## Commerce Invariants
1. **Decimal Monetary Precision**: No floating-point math is used for price, tax, discount, or payment amounts.
2. **Deterministic Locking**: Inventory reservations hold a 15-minute TTL created inside a transactional `SELECT FOR UPDATE` block in PostgreSQL.
3. **Dedicated Notes Discovery**: `/notes/[slug]` queries published perfumes joined directly via the `ProductNote` table.
4. **Payment Idempotency**: Payment provider webhooks check existing `WebhookEvent.eventId` before triggering order state changes.
5. **Separation of Stock**: Sealed inventory and tester sample vials have distinct counters in the `Inventory` table.

## Shop catalog

The localized shop routes render 12 published products per page. The API package runs one parameterized PostgreSQL statement for the page, full filtered count, availability counts and filter options. It reads card variants only for the page. The sort includes a unique tie-breaker so equal prices and timestamps have a consistent order. Search, filters and sort are recorded in the URL. Numbered pages use offset pagination to support direct links.

The browser makes one storefront navigation request for a new page or submitted filter change. The shop has zero browser requests to the product-list API and no periodic catalog polling. Card links opt out of automatic detail prefetch. Image delivery and shared layout traffic are separate. The shop query runs on each server render and uses the current database state. Checkout validates price and inventory independently.

The previous shop loaded up to 100 products on the server, fetched another batch on hydration, and refreshed that batch every five seconds while visible. All client filtering and pagination operated on that subset. The local Supabase verification found 769 published products and 27 unpublished products. The last public page was page 65 with one product.

Operators maintain publication, pricing, stock and media through the existing admin. The admin catalog currently loads its product collection in one request and paginates the table locally. That request and the public shop use separate read paths.
