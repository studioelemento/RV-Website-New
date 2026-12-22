# Cancellation, Return & Replacement Management (Phase 9A)

## Cancellation Review (`CancellationRequest`)

- Pre-dispatch guest cancellation requests (`PENDING_REVIEW`) move cleanly through manual review (`UNDER_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN`).
- Rejection always requires a meaningful reason (`REJECTION_REASON_REQUIRED`). No automated rejections occur based on timing or product category.
- **No cancellation charges**: Approved cancellations always preserve `INR 0.00` cancellation fee rules.
- **Unpaid cancellation**: Releases active `InventoryReservation` holds (`RELEASED`) and `APPLIED` coupon holds (`RELEASED`, decrementing `Coupon.usedCount` with `gt: 0` guard) without creating any fictional refund record.
- **Paid pre-dispatch cancellation**: Creates a `REQUESTED` full `OrderRefund` obligation via `createAdminRefundRequest` while leaving `Order.paymentStatus` unchanged until verified settlement completes. Physical stock is restored only when explicitly requested (`restorePhysicalStock = true`) and authorized (`inventory.adjust`). Completed `REDEEMED` coupon usage is **never** automatically reversed (pending owner confirmation on coupon reuse policy).

## Returns & Replacements (`ReturnCase`)

- Supports post-dispatch cases (`SHIPPED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `RETURNED`) across issue categories `DAMAGED`, `INCORRECT`, `MISSING`, `DEFECTIVE`, `LEGAL_OTHER`, and `CHANGE_OF_MIND`.
- Preserves the approved policy restricting voluntary change-of-mind returns for FMCG items without automatically blocking valid statutory consumer remedies.
- The 48-hour preferred reporting window is informational guidance only and is **never** used as an automatic rejection deadline. Unboxing videos are never mandatory.
- **State machine (`RETURN_CASE_ALLOWED_TRANSITIONS`)**:
  `RECEIVED` -> `UNDER_REVIEW` / `APPROVED` / `REJECTED`; `UNDER_REVIEW` -> `APPROVED` / `REJECTED`; `APPROVED` -> `RESOLUTION_IN_PROGRESS` / `RESOLVED`; `RESOLUTION_IN_PROGRESS` -> `RESOLVED`.
- **Quantity protection**: Non-rejected case quantities per `OrderItem` cannot exceed original ordered quantity (`EXCEEDS_CLAIMABLE_QTY`).
- **Inventory reconciliation (`reconcileReturnItemInventory`)**: Requires `orders.returns` + `inventory.adjust` and an explicit inspection reason. `QUARANTINED_DAMAGED`, `EXPIRED_WRITEOFF`, and `NOT_RETURNED` never increment sellable stock (`NON_SELLABLE_RESTOCK_BLOCKED`). Only `RESTOCKED_SELLABLE` adds back to `ProductVariant.stockQuantity` with a `RETURN` movement and prevents double-restocking (`restockedQuantity <= quantity`).
- **Replacement fulfilment (`recordReplacementShipment`)**: Links to `returnCaseId`, deducts replacement SKU stock atomically (`ADJUSTMENT` movement), and never creates a duplicate paid `Order` or consumes coupons twice.
