# Shopping Cart & Direct Purchase API (Phase 5A)

## Access Gating & Security

- **Website relays**: Active in `NODE_ENV=development`; in production/staging require both `ENABLE_SITE_PREVIEW=true` and `ENABLE_CART_PREVIEW=true`. Default production returns HTTP `404`.
- **Backend endpoints**: Active in `NODE_ENV=development`; outside development require `ENABLE_CART_PREVIEW=true`. Default production returns HTTP `404`.
- **Mutating requests (`POST`, `PATCH`, `DELETE`)**: Require `Origin` matching configured `WEBSITE_URL` / `NEXT_PUBLIC_SITE_URL` (`403` otherwise), `application/json` for JSON endpoints (`415`), `<= 8 KiB` body (`413`), and pass a process-local rate limiter (`60` mutations/min -> `429` + `Retry-After`).
- **Headers**: All responses set `Cache-Control: no-store`. Outage or DB failures return sanitised HTTP `503`.
- **SSR relay helper (`getInitialCart()` in `website/src/lib/cart-relay.ts`)**: When no `rvb_cart_session` cookie exists, returns `{ cart: emptyPublicCart(), failed: false }` without calling the backend. When a session cookie exists and the backend is unreachable or returns `5xx`, returns `{ cart: emptyPublicCart(), failed: true }` so the Phase 5B client `CartProvider` shows skeleton loading and a recoverable error state rather than misrepresenting an outage as an empty cart. For Phase 5C guest checkout endpoints (`/api/v1/checkout*` and `/api/checkout*`), see [CHECKOUT_API.md](CHECKOUT_API.md).

## Endpoints

| Website Relay | Backend Endpoint | Method | Purpose |
| --- | --- | --- | --- |
| `/api/cart` | `/api/v1/cart` | `GET` | Retrieve current guest cart or empty cart (lazy — zero DB writes without valid session). |
| `/api/cart/items` | `/api/v1/cart/items` | `POST` | Add SKU + integer `quantity` (`1..10`) to cart (combines same SKU lines, validates stock & price). |
| `/api/cart/items` | `/api/v1/cart/items` | `DELETE` | Clear all items in active cart. |
| `/api/cart/items/[itemId]` | `/api/v1/cart/items/[itemId]` | `PATCH` | Set exact line `quantity` (`1..10`) scoped strictly to active session's cart. |
| `/api/cart/items/[itemId]` | `/api/v1/cart/items/[itemId]` | `DELETE` | Remove single item scoped strictly to active session's cart. |
| `/api/buy-now` | `/api/v1/buy-now` | `GET` | Retrieve active isolated `DirectPurchaseIntent`, or `null`. |
| `/api/buy-now` | `/api/v1/buy-now` | `POST` | Create/replace isolated `DirectPurchaseIntent` without modifying regular `Cart`. |
| `/api/buy-now` | `/api/v1/buy-now` | `DELETE` | Cancel active `DirectPurchaseIntent` and clear cookie. |

## Request & Response Contracts

- **`POST /api/cart/items` & `POST /api/buy-now` JSON body**:
  ```json
  { "sku": "SKU-CODE", "quantity": 2, "idempotencyKey": "uuid-v4-optional" }
  ```
  Rejects client price/discount/cartId fields with HTTP `422`.
- **`PATCH /api/cart/items/[itemId]` JSON body**:
  ```json
  { "quantity": 3 }
  ```
- **Success payload (`{ ok: true, data: { cart } }`)**:
  - `cart`: `{ items, totalQuantity, lineCount, productSubtotal, currency: "INR", hasUnavailableItems, hasPriceChanges, expiresAt }`
  - Each item includes `itemId`, `sku`, `productSlug`, `productName`, `brandName`, `packageInformation`, `image`, `attributes`, `quantity`, `maxOrderQuantity`, `availability`, `purchasable`, `unitPrice`, `regularPrice`, `onSale`, `lineSubtotal`, `observedUnitPrice`, `priceChanged`, `requiresAttention`, and `notice`.
- **Error codes**:
  - `400`: Invalid route parameter or malformed JSON (`INVALID_CART_ITEM`, `INVALID_JSON`)
  - `403`: Origin mismatch (`ORIGIN_NOT_ALLOWED`)
  - `404`: Route disabled, unknown SKU, missing item, cross-cart item, or expired cart (`NOT_FOUND`, `SKU_NOT_FOUND`, `CART_ITEM_NOT_FOUND`, `CART_SESSION_EXPIRED`)
  - `409`: Reused `idempotencyKey` with different payload (`CART_CONFLICT`)
  - `413` / `415`: Body > `8 KiB` or non-JSON `Content-Type`
  - `422`: Validation failure, tampered fields, inactive variant, non-purchasable item, or stock/order quantity exceeded (`INVALID_CART_INPUT`, `ITEM_UNAVAILABLE`, `ITEM_NOT_PURCHASABLE`, `QUANTITY_LIMIT_EXCEEDED`)
  - `429`: Rate limit exceeded (`RATE_LIMITED` + `Retry-After`)
  - `503`: Service or database unavailable (`CART_UNAVAILABLE`, `BUY_NOW_UNAVAILABLE`)
