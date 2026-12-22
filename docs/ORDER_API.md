# Order & Commercial API Contract (Phase 5D)

All public endpoints follow RV Brothers' same-origin website relay pattern (`/api/...` -> backend `/api/v1/...`), return JSON `{ ok: true, data }` or `{ ok: false, error: { code, message, fields? } }` with `Cache-Control: no-store`, reject non-JSON/oversized payloads (`16 KiB` limit), reject tampered financial/system keys, and enforce exact `Origin` checks and process-local rate limiting (`429` + `Retry-After`) on mutations.

## Checkout Commercial Integration

### `GET /api/checkout?source=cart|buy-now` -> `GET /api/v1/checkout`
- Extended `PublicCheckoutState` with:
  - `commercial: PublicCommercialQuote | null` (product subtotal, sale savings, coupon state & discount, discounted product total, GST-inclusive taxable & tax split breakdown, weight-based shipping calculation, final payable amount when `commercialReady`, and `quoteRevision`).
  - `orderPreparationEnabled: boolean` (enabled in development or when `ENABLE_ORDER_PREVIEW=true` alongside cart & checkout preview flags).
  - `draft.appliedCouponCode: string | null`.

### `POST /api/checkout/coupon` -> `POST /api/v1/checkout/coupon`
- **Request**: `{ source: "cart" | "buy-now", code: string | null }` (`null` or empty removes applied coupon).
- **200 OK**: `{ ok: true, data: { checkout: PublicCheckoutState, message } }` (normalized code persisted on `CheckoutDraft.appliedCouponCode`).
- **422 Unprocessable**: `INVALID_COUPON` (code invalid, inactive, expired, min purchase shortfall, ineligible products, fixture boundary mismatch, or usage exhausted). Refreshed `checkout` state returned alongside error.
- **404 / 409 / 429**: Expired/missing session or rate limited.

## Guest Orders

Gated behind `NODE_ENV === "development"` or `ENABLE_CART_PREVIEW=true && ENABLE_CHECKOUT_PREVIEW=true && ENABLE_ORDER_PREVIEW=true` (`404 NOT_FOUND` otherwise).

### `POST /api/orders` -> `POST /api/v1/orders`
- **Headers forwarded**: `Origin`, `x-cart-session` / `x-buy-now-session`, `x-order-session` (`rvb_order_session` cookie).
- **Request**: Complete validated contact/delivery/billing/GST/policy checkout details + `summaryRevision`, `quoteRevision`, optional `couponCode`, optional UUID `idempotencyKey`.
- **Responses**:
  - `201 Created` (`kind: "created"`) / `200 OK` (`kind: "idempotent"`): `{ ok: true, data: { order: PublicOrderDetail } }`. Website relay sets `HttpOnly; SameSite=Lax; Path=/` cookie `rvb_order_session` (30-day TTL, `Secure` in production) from `x-issued-order-session` and clears converted `rvb_cart_session` or `rvb_buy_now_intent` cookies.
  - `404 CHECKOUT_SESSION_EXPIRED`: Cart/Buy Now missing or expired (clears stale session cookie).
  - `409 COMMERCIAL_QUOTE_CHANGED`: Commercial inputs changed since summary loaded (`quoteRevision` mismatch); caller reloads quote before retrying.
  - `409 ORDER_CONFLICT`: Duplicate `idempotencyKey` used by a different session.
  - `422 INVALID_ORDER_INPUT | ITEMS_UNAVAILABLE | INSUFFICIENT_STOCK | INVALID_COUPON | COMMERCIAL_CONFIG_ERROR`: Validation failure, concurrent stock exhaustion, invalid coupon, missing shipping slab/SKU weight, or unconfigured supplier GST state.

### `GET /api/orders/[orderReference]` -> `GET /api/v1/orders/[orderReference]`
- Requires valid `rvb_order_session` cookie (`x-order-session` header).
- **200 OK**: `{ ok: true, data: { order: PublicOrderDetail } }`.
- **403 `ORDER_ACCESS_DENIED`**: Missing or non-matching guest session token (never leaks customer PII or order totals).
- **404 `ORDER_NOT_FOUND`**: Unknown or syntactically invalid `orderReference`.

### `POST /api/orders/[orderReference]/cancellation-requests` -> `POST /api/v1/orders/[orderReference]/cancellation-requests`
- Requires valid `rvb_order_session` cookie + valid `Origin`.
- **Request**: `{ reason: string }` (plain text, `10–500` chars; HTML/control chars rejected).
- **201 Created**: `{ ok: true, data: { order: PublicOrderDetail } }` with new `CancellationRequest` (`status: "PENDING_REVIEW"`).
- **403 `ORDER_ACCESS_DENIED`** / **404 `ORDER_NOT_FOUND`** / **422 `CANCELLATION_NOT_ELIGIBLE`** (e.g., pending request already exists or status non-cancellable).
- Phase 9A extends `PublicOrderDetail` with optional customer-facing `shipments` (`isManualEntry`, safe `http://`/`https://` `trackingUrl`) and `timeline` (`customerFacing = true` / `GUEST` / `SYSTEM` events only). Authenticated admin endpoints live under `/api/v1/admin/{orders,cancellations,returns,refunds}/*`; see [Admin order API](ADMIN_ORDER_API.md).
