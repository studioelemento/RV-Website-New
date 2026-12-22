# Inventory Reservation & Payment Lifecycle Architecture (Phase 5D)

## Two-Stage Stock Protection Model

RV Brothers separates temporary checkout/payment stock holds from physical inventory deduction:

1. **Stage 1 — Shopping Cart / Buy Now**: Zero stock reservation (`CartItem` does not deduct or lock SKU supply).
2. **Stage 2 — Order Preparation (`PENDING_PAYMENT`)**: Preparing an order creates an `InventoryReservation` (`status: ACTIVE`, default TTL `INVENTORY_RESERVATION_TTL_MINUTES = 15`) and logs an `InventoryMovement` (`type: RESERVATION`) without decrementing `ProductVariant.stockQuantity`.
3. **Stage 3 — Verified Payment (`PAID` / `CONFIRMED`)** *(invoked in Phase 10 Razorpay verification; tested directly in Phase 5D)*: Transitions `InventoryReservation` to `CONSUMED` and deducts `ProductVariant.stockQuantity` with `InventoryMovement` (`type: SALE`).

## Available-to-Sell Calculation

Implemented in `backend/src/db/inventory.ts` (`getActiveReservedQuantityMap`, `withAvailableStock`):

$$\text{availableStock}(\text{variant}) = \max\bigl(0,\ \text{variant.stockQuantity} - \sum_{\substack{\text{status}=\text{ACTIVE} \\ \text{expiresAt} > \text{now}}} \text{reservation.quantity}\bigr)$$

- Cart, Buy Now, Checkout, and Order Preparation services all read through `withAvailableStock` so reserved units cannot be claimed by concurrent shoppers.
- Physical `ProductVariant.stockQuantity` remains untouched until verified `PAID` settlement.

## Concurrency & Row Locking

All mutating order and payment transitions execute under `Prisma.TransactionIsolationLevel.ReadCommitted` inside `withCartTx` (`backend/src/db/cart.ts`):

- **Why `ReadCommitted`**: Under MySQL's default `REPEATABLE READ`, prior non-locking reads inside the same transaction establish an older MVCC snapshot that prevents `SELECT ... FOR UPDATE` followers from observing newly committed `InventoryReservation` rows. `ReadCommitted` paired with explicit row locks guarantees linearizable availability checks under concurrent traffic.
- **Deterministic lock order**: `lockVariantRowsInOrder` acquires `SELECT id FROM ProductVariant WHERE id = ? FOR UPDATE` sorted lexicographically by `variantId`, eliminating deadlocks across multi-item carts.

## Expiry & Late Payment Safeguards

- **Two-layer expiry protection**:
  1. **Query-time exclusion**: `getActiveReservedQuantityMap` filters strictly on `status: "ACTIVE"` and `expiresAt > now`, ensuring expired reservations stop blocking available-to-sell inventory immediately even before background cleanup executes.
  2. **Scheduled maintenance sweep (`runExpiryAndPrivacyCleanup`, `npm --workspace backend run maintenance:cleanup`)**: Implemented in `backend/src/services/maintenance/cleanup.ts` and `backend/scripts/maintenance-cleanup.ts`, idempotently sweeping overdue `PENDING_PAYMENT` orders (`reservationExpiresAt <= now`) via `expirePendingOrderReservation`. Concurrent/repeated invocations safely lock each order row (`FOR UPDATE`) and avoid double-releasing coupons or stock.

Implemented in `expirePendingOrderReservation` and `recordVerifiedOrderPayment` (`backend/src/services/orders/orders.ts`):

- **Reservation expiry**: Transitions `Order` (`PENDING_PAYMENT` -> `EXPIRED`, `paymentStatus = EXPIRED`), `InventoryReservation` (`ACTIVE` -> `EXPIRED`), `PaymentAttempt` (`PENDING`/`PROCESSING` -> `EXPIRED`), releases any `CouponRedemption` (`APPLIED` -> `RELEASED`, decrementing `Coupon.usedCount`), and logs an `InventoryMovement` (`RELEASE`) restoring availability cleanly.
- **Duplicate payment protection**: `recordVerifiedOrderPayment` checks `stockDeductedAt !== null` or matching `gatewayPaymentId` and returns `"already_processed"` idempotently so duplicate webhooks never double-deduct stock, while rejecting `amount_mismatch` and `currency_mismatch`.
- **Late payment after expiry**: If verified payment arrives after the order expired or reservations are no longer active, `recordVerifiedOrderPayment` records the payment notice (`PaymentStatus = PAID`) and audit trail **without** auto-confirming the order or deducting potentially re-allocated stock (`kind: "late_payment_expired_reservation"`), flagging the case for manual owner review/refund.
- **Production scheduling requirement**: Deploy an external cron/worker to invoke `npm --workspace backend run maintenance:cleanup` periodically (e.g., every 1–5 minutes) since Next.js route handlers do not run persistent in-process schedulers.
