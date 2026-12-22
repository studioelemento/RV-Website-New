# Order Status Lifecycle (Phase 9A)

## Independent Status Dimensions

Order fulfilment status (`OrderStatus`), payment verification status (`PaymentStatus`), and refund lifecycle status (`RefundStatus`) are maintained independently so financial settlement never corrupts physical fulfilment state and vice versa.

## Valid Operational Transitions (`resolveOrderNextActions`)

`PENDING_PAYMENT` -> (verified payment webhook in Phase 10) -> `CONFIRMED` -> `PROCESSING` -> `PACKED` -> `SHIPPED` -> `DELIVERED`

| Current `OrderStatus` | Allowed Admin Action | Target Status | Mandatory Guards |
| --- | --- | --- | --- |
| `PENDING_PAYMENT` | *(None)* | — | Unpaid orders cannot be processed, packed, or shipped (`INVALID_ORDER_TRANSITION`). |
| `CONFIRMED` | `BEGIN_PROCESSING` | `PROCESSING` | Requires `paymentStatus IN (PAID, PARTIALLY_REFUNDED)` and no open cancellation hold (unless documented override). |
| `PROCESSING` | `MARK_PACKED` | `PACKED` | Requires paid order and no open cancellation hold (unless documented override). Records `packedAt`. |
| `PACKED` | `MARK_SHIPPED` | `SHIPPED` | Requires recorded primary `OrderShipment` and no open cancellation hold (`overrideCancellationHold` cannot bypass shipment). Records `shippedAt`. |
| `SHIPPED` / `OUT_FOR_DELIVERY` | `CONFIRM_DELIVERY` | `DELIVERED` | Records `deliveredAt` and marks primary shipment delivered. |
| `DELIVERED` / `CANCELLED` / `EXPIRED` | *(Terminal)* | — | Cannot revert to `PROCESSING` or be fulfilled again. |

## Concurrency & History Guarantees

- Every transition runs inside `Prisma.TransactionIsolationLevel.ReadCommitted` with `SELECT ... FROM Order WHERE id = ? FOR UPDATE` (`lockOrderRow`) and optional `expectedUpdatedAt` optimistic concurrency check (`409 CONCURRENCY_CONFLICT`).
- Every change writes an append-only `OrderStatusHistory` row (`previousOrderStatus`, `orderStatus`, `previousPaymentStatus`, `paymentStatus`, `actorType`, `actorAdminId`, `actorEmail`, `customerFacing`, `reason`) and an `AdminAuditLog` entry (`ORDER_STATUS_UPDATED`).
