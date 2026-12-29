# Order Creation & Lifecycle Architecture (Phase 5D)

## Overview

Phase 5D establishes the server-authoritative order creation, immutable financial/tax/shipping snapshot, payment-bound inventory reservation, guest order viewing, and customer cancellation-request foundation without enabling live payment processing (deferred to Phase 10) or full administration workflows (deferred to Phases 8–9).

- **Shared contract**: [`shared/orders.ts`](../shared/orders.ts) (`orderCookieName`, `orderSessionHeader`, `PublicCommercialQuote`, `PublicOrderDetail`, `OrderStatus`, `PaymentStatus`, `CancellationRequestStatus`).
- **Database schema & migration**: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) and [`backend/prisma/migrations/20261218000800_order_commercial_foundation/migration.sql`](../backend/prisma/migrations/20261218000800_order_commercial_foundation/migration.sql).

## Core Domain Rules (Owner Confirmed)

1. **GST-inclusive product pricing**: All product selling prices already include GST; tax is extracted using integer-paise/BigInt arithmetic rather than added twice.
2. **Online payment only via Razorpay**: `PaymentGateway = "RAZORPAY"`. Zero Cash on Delivery (COD). Live Razorpay payment initiation/capture activates in Phase 10.
3. **Exclusively weight-based shipping**: Combined shipment weight (`SUM(SKU weightGrams × quantity)`) selects a single active `ShippingWeightSlab`. Zero destination, PIN code, distance, courier zone, or free-shipping threshold logic.
4. **No mandatory customer accounts**: Guest checkout orders issue an opaque 256-bit `HttpOnly` cookie (`rvb_order_session`), stored in MySQL strictly as a SHA-256 `guestAccessTokenHash`.
5. **Payment-bound inventory reservations**: Order preparation reserves stock without immediately deducting `ProductVariant.stockQuantity`; verified successful payment confirms the order and deducts physical stock once.
6. **Cancellation requests require admin review**: Customers submit a `CancellationRequest` (`PENDING_REVIEW`) which requires owner/admin approval in Phase 9 before cancelling the order or releasing confirmed stock.

## Checkout-to-Order Flow (`POST /api/v1/orders`)

Implemented in `createOrderFromCheckout` (`backend/src/services/orders/orders.ts`):

1. **Source & session lock**: Locks the active `Cart` (`CART`) or `DirectPurchaseIntent` (`BUY_NOW`) row (`SELECT ... FOR UPDATE`) using `Prisma.TransactionIsolationLevel.ReadCommitted` to ensure full linearizability across concurrent requests.
2. **Idempotency protection**: Verifies optional `idempotencyKey` (`UUIDv4`) bound to the caller's `cartId` or `directPurchaseIntentId`; identical retries return HTTP `200` with the existing `PublicOrderDetail` without creating duplicates or double-reserving stock, while cross-session key reuse returns `409 ORDER_CONFLICT`.
3. **Deterministic SKU lock**: Locks all referenced `ProductVariant` rows sorted ascending by `id` (`lockVariantRowsInOrder`) and reads active un-expired `InventoryReservation` totals via `getActiveReservedQuantityMap`.
4. **Revalidation & fixture isolation**: Enforces `isPreviewFixture` isolation (fixture items only use fixture shipping slabs & fixture coupons; genuine items block unless `RAZORPAY_INTEGRATION_VERIFIED=true`), validates SKU availability & stock (`effectiveAvailableStock >= quantity`), and recomputes the full authoritative commercial quote (`buildCommercialQuote`).
5. **`quoteRevision` concurrency guard**: Compares the freshly computed SHA-256 `quoteRevision` against client-submitted `quoteRevision`. Any price, coupon, slab, or place-of-supply mismatch aborts the order creation and returns `409 COMMERCIAL_QUOTE_CHANGED` so the customer reviews the updated totals.
6. **Immutable snapshot creation**: Atomically writes `Order` (`PENDING_PAYMENT` / `PENDING`), `OrderAddress` (`DELIVERY` + `BILLING`), `OrderItem` rows (capturing exact SKU, HSN, GST rate, unit/line regular & effective prices, allocated coupon discount, taxable amount, GST split, unit/line shipping weight), `InventoryReservation` (`ACTIVE`, default `INVENTORY_RESERVATION_TTL_MINUTES=15`), `CouponRedemption` (incrementing `Coupon.usedCount` under row lock if applied), initial `PaymentAttempt` (`RAZORPAY`, `PENDING`), and `OrderStatusHistory`.
7. **Source conversion & PII cleanup**: Marks the originating `Cart` or `DirectPurchaseIntent` and `CheckoutDraft` as `CONVERTED` (`convertedAt`), scrubbing personal fields from `CheckoutDraft` while retaining immutable order records. Preserves regular `Cart` untouched during `BUY_NOW` conversions.

## Payment and order status (`/checkout/orders/[orderReference]`)

- The checkout displays the server total once GST-inclusive prices and weight-based shipping are known. Delivery state remains required for the GST split and address validation. A changed total requires review before submission.
- After successful order creation, the website passes the order reference once in memory to the protected order route. The route opens Razorpay for an eligible, unexpired pending order with payments enabled. Refreshes and direct visits offer manual payment. An interrupted verification takes priority over a new attempt.
- The compact pending screen shows the amount, reference and reservation countdown. View order details expands the items, addresses, summary and cancellation request. Shipping weight and slab details remain in the server record.
- Protected SSR & API relays refuse unauthenticated or wrong-session visitors (`HTTP 403` / `"Order session protection"`). Never exposes confirmed-order copy prior to verified payment.

## Phase 9A Admin Order Management Extensions

- Extends orders with manual shipment tracking (`OrderShipment`, `isManualEntry = true`, safe `http://`/`https://` URLs), pre-dispatch address correction snapshots (`OrderAddressCorrection`), append-only internal notes (`OrderNote`), post-dispatch returns/replacements (`ReturnCase`, `ReturnCaseItem`, `ReturnCaseEvent`, `ReturnCaseEvidence`), decimal-safe full/partial refunds (`OrderRefund`, `OrderRefundItem`, `OrderRefundStatusHistory`), and idempotent notification outbox (`NotificationEvent`).
- Guest-facing order responses (`mapPublicOrderDetail`) expose only customer-visible `shipments` and `timeline` entries (`customerFacing = true` or `GUEST`/`SYSTEM`), never internal notes or admin email addresses. See [Admin order management](ADMIN_ORDER_MANAGEMENT.md) and [Order status lifecycle](ORDER_STATUS_LIFECYCLE.md).
