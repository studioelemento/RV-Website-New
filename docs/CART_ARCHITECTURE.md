# Shopping Cart & Direct Purchase Architecture (Phases 5A & 5B)

## Overview

Phase 5A establishes persistent guest shopping cart functionality and the direct-purchase ("Buy Now") foundation for RV Brothers Business Consortium without requiring customer registration, login, passwords, or wishlists, and without reserving inventory prematurely.

- **Database models**: `Cart`, `CartItem`, `CartActionKey`, and `DirectPurchaseIntent` (`backend/prisma/schema.prisma`, additive migration `20261217000600_shopping_cart_foundation`).
- **Shared contract**: `shared/cart.ts` (`PublicCart`, `PublicCartItem`, `PublicDirectPurchaseIntent`, `defaultCartLifetimeDays = 30`, `defaultBuyNowLifetimeHours = 24`, cookie/header identifiers).
- **Zero premature stock deduction**: `CartItem` and `DirectPurchaseIntent` do not create `InventoryMovement` rows or decrement `ProductVariant.stockQuantity`. Authoritative availability and pricing are revalidated at read time, cart mutation time, future checkout (Phase 5C), and order creation (Phase 5D).

## Guest Session Security Model

- **Cryptographically random tokens**: New guest sessions generate a 256-bit CSPRNG secret (`crypto.randomBytes(32).toString("base64url")`) on the backend (`backend/src/security/cart-session.ts`).
- **Hashed persistence**: Only the SHA-256 hex digest (`sessionTokenHash` / `tokenHash`) is stored in MySQL; raw tokens never live in database tables, `localStorage`, URL query strings, or JSON response bodies.
- **Same-origin host-only cookies**: Website relays issue host-only `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (in `NODE_ENV=production`) cookies (`rvb_cart_session` for 30 days default via `CART_SESSION_TTL_DAYS`, and `rvb_buy_now_intent` for 24 hours via `BUY_NOW_INTENT_TTL_HOURS`).
- **Server-to-server relay**: Website API relays and Server Components forward cookie credentials to `backend` strictly via server headers (`x-cart-session` / `x-buy-now-session`). Issued or cleared session flags are returned in internal server-to-server response headers (`x-issued-cart-session`, `x-clear-cart-session`, etc.) so frontend JS never sees raw session tokens.
- **Lazy creation & expiry**: `GET /api/cart` without an existing session returns `emptyPublicCart()` (`200`) with zero DB writes and zero `Set-Cookie` headers. Expired carts (`expiresAt <= now` or `status !== "ACTIVE"`) are marked `EXPIRED`, rejected from mutations (`404`), and cause the website relay to clear the stale cookie (`Max-Age=0`) cleanly.

## Pricing, Stock, Concurrency & Idempotency

- **Backend-authoritative pricing**: Unit prices, active sale windows, regular prices, and `Prisma.Decimal` line/product subtotals are recomputed from `ProductVariant` via `cataloguePrice` and `priceText`. Client-submitted monetary/cart-ID keys (`unitPrice`, `price`, `cartId`, etc.) are rejected with HTTP `422`.
- **Price change detection**: `CartItem.observedUnitPrice` snapshots the validated unit price when an item is added or updated. When the authoritative effective price changes later (e.g., sale window starts or expires), `PublicCartItem` sets `priceChanged: true` with a customer-facing price-update notice while billing the new current price.
- **Stock & purchasing safeguards**: Every add/update/Buy Now validates `isActive`, `publication === "PUBLISHED"`, `visibility === "VISIBLE"`, `catalogueAvailability`, `isPurchasable` (HSN, GST rate, shipping weight/dimensions, `purchaseEnabled`), and `maxOrderQuantity` (`<= 10` and `<= stockQuantity` when stock-managed without backorder). All four original catalogue items remain `purchaseEnabled = false` (`ITEM_NOT_PURCHASABLE`).
- **Availability changes after adding**: If an already-carted variant later becomes out of stock, inactive, or exceeds remaining stock, the item stays visible in the cart marked `requiresAttention: true` and `purchasable: false` without silently swapping SKUs.
- **Concurrency & idempotency**: Cart mutations acquire a row lock on the parent `Cart` row (`SELECT id FROM Cart WHERE id = ? FOR UPDATE`) and read `CartItem` / `CartActionKey` with `SELECT ... FOR UPDATE` inside a MySQL transaction, preventing InnoDB `REPEATABLE READ` stale snapshots from bypassing stock limits under concurrent requests. Duplicate retries matching `(cartId, actionKey)` return HTTP `200` with unchanged quantities (`409` on payload mismatch).

## Buy Now Foundation & Future Phases

- `DirectPurchaseIntent` isolates a direct-purchase item + quantity behind its own `rvb_buy_now_intent` cookie (`POST /api/buy-now`), leaving the customer's regular `Cart` untouched.
- **Phase 5B UI integration (Approved)**:
  - `getInitialCart()` (`website/src/lib/cart-relay.ts`) returns `{ cart, failed }` so `CartProvider` distinguishes a genuine empty cart from an upstream SSR backend outage (`status: "loading"` -> client retry -> `"error"` vs `"ready"`, plus `stale: true` when a previously loaded cart fails a subsequent refresh, and automatic `refreshCart()` when a mutation returns HTTP `404`).
  - `CartUiProvider` (`website/src/components/cart/cart-ui-context.tsx`) coordinates global `CartDrawer` open/close state, focus restoration, and contextual `addedProductName` confirmation (set strictly after confirmed `Add to Cart` persistence).
  - `/cart` (`website/src/app/(preview)/cart/page.tsx`, `cart-page-view.tsx`) and `CartDrawer` (`website/src/components/cart/cart-drawer.tsx`, `cart-parts.tsx`, `cart.css`) consume the single shared `useCart()` context for quantity updates, item removal, modal `Clear cart` confirmation, paise-exact verified sale savings display, and `priceChanged` / `requiresAttention` (`Not included`) notices.
  - Opt-in local development fixture CLI `backend/scripts/cart-preview-fixture.ts` (`npm run cart:preview-fixture -- <seed|clean>`, blocked in `NODE_ENV=production`) enables interactive populated-cart and checkout previews without altering the four genuine purchase-disabled catalogue items. See [PHASE_5B_CART_UI_VERIFICATION.md](PHASE_5B_CART_UI_VERIFICATION.md).
- **Phase 5C Guest Checkout integration (Implemented)**:
  - `checkoutFunctionalityEnabled()` (`website/src/lib/cart-preview.ts`) activates **Proceed to checkout** (`/checkout`) on `/cart` and `CartDrawer` (when items are eligible and non-stale) and connects the product page **Buy Now** button (`POST /api/buy-now` -> `/checkout?source=buy-now`) in development and explicit checkout preview (`ENABLE_CHECKOUT_PREVIEW=true`).
  - `CheckoutDraft` links 1-to-1 via nullable `@unique` `cartId` / `directPurchaseIntentId` with a 24-hour TTL and automatic PII scrubbing on expiry. See [CHECKOUT_ARCHITECTURE.md](CHECKOUT_ARCHITECTURE.md) and [CHECKOUT_API.md](CHECKOUT_API.md).
- **Phase 5D consumption**: Order creation will consume a validated `CheckoutDraft` + source (`Cart` or `DirectPurchaseIntent`), compute confirmed shipping/GST snapshots, convert `CheckoutDraft.status` and `Cart.status` / `DirectPurchaseIntent.status` to `CONVERTED` (`convertedAt`), and capture inventory movements on order creation.

## Future Expired-Cart Cleanup & Admin Foundations

- Future scheduled maintenance can delete or archive rows where `status IN ('EXPIRED', 'ABANDONED') AND updatedAt < NOW() - INTERVAL 90 DAY` using foreign-key-safe child cleanup (`CartActionKey` -> `CartItem` -> `Cart`) without touching `Orders`, `ProductReview`, `Enquiry`, or `Product`.
- Phase 9 Sales Administration may later add aggregate cart metrics, conversion reporting, and configurable `CART_SESSION_TTL_DAYS`, without collecting personal contact details during guest cart browsing or sending unsolicited abandoned-cart messages.
