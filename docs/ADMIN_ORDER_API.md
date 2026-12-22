# Admin Order API Reference (Phase 9A)

All endpoints live under `backend/src/app/api/v1/admin/` and are proxied exclusively through same-origin `admin/` relays (`/api/orders/[[...slug]]`, `/api/cancellations/[[...slug]]`, `/api/returns/[[...slug]]`, `/api/refunds/[[...slug]]`) with session + MFA enforcement (`requireAuthenticatedAdmin`), admin `Origin` checks on mutations, `16 KiB` JSON limits, and `Cache-Control: no-store`.

## Orders & Fulfilment

| Method & Route | Permission | Description |
| --- | --- | --- |
| `GET /api/v1/admin/orders` | `orders.read` | Paginated orders + summary metrics (`search`, `orderStatus`, `paymentStatus`, `refundFilter`, `fromDate`, `toDate`, `sort`, `page`, `limit`, dev-only `fixturePreview=1`). Masks email/mobile without `orders.customer_pii`. |
| `GET /api/v1/admin/orders/[id]` | `orders.read` | Full order snapshot (`id` or `orderReference`). Redacts contact/address/GSTIN without `orders.customer_pii`. |
| `POST /api/v1/admin/orders/[id]/status` | `orders.update` | Executes validated lifecycle action (`BEGIN_PROCESSING`, `MARK_PACKED`, `MARK_SHIPPED`, `CONFIRM_DELIVERY`) with `expectedUpdatedAt` concurrency guard (`409 CONCURRENCY_CONFLICT`). |
| `POST /api/v1/admin/orders/[id]/shipment` | `orders.update` | Records or updates manual shipment details (`courierName`, `trackingNumber`, `http://`/`https://` `trackingUrl`, dates, notes). |
| `POST /api/v1/admin/orders/[id]/notes` | `orders.update` | Appends a private internal `OrderNote` (never exposed publicly). |
| `POST /api/v1/admin/orders/[id]/address` | `orders.update` + `orders.customer_pii` | Pre-dispatch address correction preserving the original snapshot in `OrderAddressCorrection`. |

## Cancellations, Returns & Refunds

| Method & Route | Permission | Description |
| --- | --- | --- |
| `GET /api/v1/admin/cancellations` | `orders.cancel` | Lists cancellation requests + status summary. |
| `POST /api/v1/admin/cancellations/[id]/review` | `orders.cancel` | `UNDER_REVIEW`, `APPROVE` (optional `restorePhysicalStock` gated by `inventory.adjust`), or `REJECT` (requires meaningful reason). |
| `GET /api/v1/admin/returns` | `orders.returns` | Lists return & replacement cases. |
| `POST /api/v1/admin/returns` | `orders.returns` | Registers a support-assisted post-dispatch return/replacement case preventing over-claiming item quantities. |
| `GET /api/v1/admin/returns/[id]` | `orders.returns` | Fetches return case detail including items, events, evidence metadata, replacement shipments, and refunds. |
| `PATCH /api/v1/admin/returns/[id]` | `orders.returns` | Advances return workflow (`RECEIVED` -> `UNDER_REVIEW` -> `APPROVED`/`REJECTED` -> `RESOLUTION_IN_PROGRESS` -> `RESOLVED`), optionally queueing a linked refund obligation. |
| `POST /api/v1/admin/returns/[id]/reconcile` | `orders.returns` + `inventory.adjust` | Records item inspection disposition; only `RESTOCKED_SELLABLE` increments `ProductVariant.stockQuantity`. |
| `POST /api/v1/admin/returns/[id]/replacement` | `orders.returns` + `orders.update` | Records a linked replacement shipment and consumes replacement stock without creating a duplicate sale or coupon use. |
| `GET /api/v1/admin/refunds` | `orders.refund` | Lists refund records + summary counts. |
| `POST /api/v1/admin/refunds` | `orders.refund` | Prepares a `FULL` or `PARTIAL` refund request bounded by remaining refundable balance (`idempotencyKey` supported). |
| `GET /api/v1/admin/refunds/[id]` | `orders.refund` | Fetches refund detail and immutable `OrderRefundStatusHistory`. |
| `POST /api/v1/admin/refunds/[id]/decide` | `orders.refund.approve` | Dual-control approval (`APPROVE`, `MARK_AWAITING_INITIATION`, `REJECT`, `CANCEL`). Live Razorpay settlement execution/completion is deferred to Phase 10. |
