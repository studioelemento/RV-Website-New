# Coupon Redemption & Checkout Concurrency Lifecycle (Phase 8B)

## State Machine (`CouponRedemptionStatus`)

| State | Meaning | Counts Toward `usageLimit` & `perCustomerUsageLimit`? |
| --- | --- | --- |
| `APPLIED` | Attached atomically to a `PENDING_PAYMENT` order awaiting Razorpay verification | Yes (`Coupon.usedCount` incremented under row lock on order creation) |
| `REDEEMED` | Confirmed upon verified paid order completion (`recordVerifiedOrderPayment`) | Yes (permanent usage record with snapshot discount) |
| `RELEASED` | Order expired (`expirePendingOrderReservation` / `maintenance:cleanup`) or admin cancelled/refunded | No (`Coupon.usedCount` decremented safely with `gt: 0` guard when released from `APPLIED`) |

## Transactional Concurrency Safeguards (`backend/src/services/commercial/coupons.ts`, `orders.ts`)

1. Checkout (`validateCheckoutSubmission`, `saveCheckoutDraftDetails`) validates coupon eligibility, `isDraft`, `archivedAt`, schedule, scope, minimum spend, global limit, and per-customer limit whenever contact email/mobile or cart items change. If the guest updates checkout email or mobile after applying a coupon that now exceeds `perCustomerUsageLimit`, the checkout API clears/rejects the stale coupon safely without creating an order.
2. During `createOrderFromCheckout` (`Prisma.TransactionIsolationLevel.ReadCommitted`), `resolveCouponDiscount` acquires a MySQL `SELECT ... FOR UPDATE` row lock on the target `Coupon` row (`lockRow: true`).
3. Concurrent orders competing for the last global or per-customer usage slot serialize behind the MySQL row lock; the second transaction observes the incremented `usedCount` / matching `CouponRedemption` count and receives `COUPON_USAGE_LIMIT_REACHED` (`422`), preventing over-redemption.
4. `CouponRedemption` persists `customerEmailNormalized` and `customerMobileNormalized` alongside `discountAmountInr` and `orderId` (`ON DELETE RESTRICT`).

## Guest Identity Matching & Phase 9 Scope Boundary

- Per-customer usage tracking matches non-`RELEASED` redemptions where `customerEmailNormalized` equals the submitted normalized email OR `customerMobileNormalized` equals the normalized Indian mobile (`+91...`), using dedicated indexed columns on `CouponRedemption`.
- **Known guest-checkout limitation**: Without mandatory customer accounts, guests submitting a different email and a different mobile number are treated as distinct guest identities.
- **Historical order preservation**: Deactivating, editing, or archiving a coupon in `/coupons` never modifies existing `Order.couponCode`, `Order.couponDiscountInr`, `OrderItem.couponDiscountAllocatedInr`, or `CouponRedemption` totals.
- Admin payment settlement reconciliation and admin cancellation-driven `REDEEMED` -> `RELEASED` workflows are completed alongside Phase 9 Orders Management and Phase 10 Razorpay Integration.
