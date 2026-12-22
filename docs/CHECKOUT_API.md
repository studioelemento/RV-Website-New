# Guest Checkout API (Phase 5C)

## Access Gating & Security

- **Website relays (`/api/checkout*`)**: Active in `NODE_ENV=development`; in restricted staging require `ENABLE_SITE_PREVIEW=true`, `ENABLE_CART_PREVIEW=true`, and `ENABLE_CHECKOUT_PREVIEW=true`. Default production returns HTTP `404`.
- **Backend endpoints (`/api/v1/checkout*`)**: Active in `NODE_ENV=development`; outside development require both `ENABLE_CART_PREVIEW=true` and `ENABLE_CHECKOUT_PREVIEW=true`. Default production returns HTTP `404`.
- **Mutating requests (`PATCH`, `POST`)**: Require exact `Origin` matching `WEBSITE_URL` / `NEXT_PUBLIC_SITE_URL` (`403 ORIGIN_NOT_ALLOWED`), `application/json` (`415`), `<= 16 KiB` body (`413`), and pass a process-local rate limiter (`45` mutations/min -> `429 RATE_LIMITED` + `Retry-After`).
- **Session transport & caching**: Website relays forward `rvb_cart_session` and `rvb_buy_now_intent` cookies strictly via server-to-server headers (`x-cart-session`, `x-buy-now-session`). Expired sessions return `x-clear-cart-session: 1` or `x-clear-buy-now-session: 1` so the website relay clears stale `HttpOnly` cookies (`Max-Age=0`). All responses enforce `Cache-Control: no-store`.

## Endpoints

| Website Relay | Backend Endpoint | Method | Purpose |
| --- | --- | --- | --- |
| `/api/checkout?source=cart\|buy-now` | `/api/v1/checkout?source=cart\|buy-now` | `GET` | Retrieve authoritative checkout items, subtotal, verified sale savings, active 24-hour `CheckoutDraft` (lazy — zero DB writes when absent), delivery/payment/policy metadata, and `summaryRevision`. |
| `/api/checkout/details` | `/api/v1/checkout/details` | `PATCH` | Save or update a partial/in-progress `CheckoutDraft` (24-hour TTL) scoped strictly to the active `Cart` or `DirectPurchaseIntent`. |
| `/api/checkout/validate` | `/api/v1/checkout/validate` | `POST` | Perform complete backend validation of session ownership, SKU eligibility/stock/prices (`summaryRevision`), contact, Indian address/PIN/state, billing preference, optional Modulo-36 GSTIN, and policy acknowledgement (`orderCreated: false`, `paymentCollected: false`). |

## Request & Response Contracts

### `PATCH /api/checkout/details`
```json
{
  "source": "cart",
  "contact": { "fullName": "Aarti Nair", "email": "aarti@example.in", "mobile": "+919876543210" },
  "delivery": {
    "country": "IN",
    "addressLine1": "14 Kowdiar Gardens",
    "locality": "Kowdiar",
    "landmark": "Near Palace Gate",
    "postalCode": "695003",
    "city": "Thiruvananthapuram",
    "stateCode": "KL"
  },
  "billing": {
    "sameAsDelivery": true,
    "fullName": "",
    "country": "IN",
    "addressLine1": "",
    "locality": "",
    "landmark": "",
    "postalCode": "",
    "city": "",
    "stateCode": ""
  },
  "gst": { "requested": false, "businessLegalName": "", "gstin": "" },
  "policyAcknowledged": false
}
```
- Rejects any client monetary, tax, shipping, session, or order fields with HTTP `422`.
- When `billing.sameAsDelivery` is `true`, separate billing columns are persisted as `NULL` in MySQL.

### `POST /api/checkout/validate`
Accepts the `PATCH` payload plus:
```json
{
  "summaryRevision": "32-char-server-revision-hash",
  "idempotencyKey": "optional-uuid-v4"
}
```
- **Success (`200`)**:
  ```json
  {
    "ok": true,
    "data": {
      "checkout": { "...PublicCheckoutState..." },
      "validation": {
        "ready": true,
        "orderCreated": false,
        "paymentCollected": false,
        "notice": "Checkout details are validated and ready. No order has been created, no payment has been collected, and final shipping and tax calculations remain pending.",
        "validatedAt": "2026-12-18T..."
      }
    }
  }
  ```

### Error Status Codes
- `400`: Invalid `source` parameter or malformed JSON (`INVALID_CHECKOUT_SOURCE`, `INVALID_JSON`)
- `403`: Disallowed `Origin` (`ORIGIN_NOT_ALLOWED`)
- `404`: Checkout disabled, missing/expired cart session, or missing/expired Buy Now intent (`NOT_FOUND`, `CHECKOUT_SESSION_EXPIRED`)
- `409`: Live item price or quantity changed since `summaryRevision` (`CHECKOUT_PRICE_UPDATED`, returns refreshed `data.checkout` while preserving saved draft fields)
- `413` / `415`: Payload `> 16 KiB` or unsupported `Content-Type`
- `422`: Field validation error (`INVALID_CHECKOUT_INPUT` with `error.fields`), tampered forbidden keys, or unavailable/out-of-stock items (`CHECKOUT_ITEMS_UNAVAILABLE` with refreshed `data.checkout`)
- `429`: Rate limit exceeded (`RATE_LIMITED` + `Retry-After`)
- `503`: Upstream service or MySQL unavailable (`CHECKOUT_UNAVAILABLE`)
