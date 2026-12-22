# Guest Checkout Architecture (Phase 5C)

## Overview

Phase 5C implements a single-page guest checkout experience and server-side checkout preparation architecture for RV Brothers Business Consortium without requiring customer registration, passwords, OTPs, or marketing opt-ins, and without introducing order creation, invoice numbers, payment transactions, or inventory reservations (scheduled for Phase 5D and Phase 10).

- **Shared contract**: `shared/checkout.ts` (`PublicCheckoutState`, `PublicCheckoutDraft`, `indianStatesAndUts` [36 canonical Indian States & UTs with GST state prefixes], `normalizeIndianMobile`, `normalizeIndianPinCode`, `validateGstinFormat` with Modulo-36 check-digit verification, and Unicode-safe name validators).
- **Database model**: `CheckoutDraft` (`backend/prisma/schema.prisma`, additive migration `20261218000700_guest_checkout_draft` with MySQL `CHECK` constraint `CheckoutDraft_validated_subtotal_valid`).
- **Route & Shell**: Dedicated App Router group `website/src/app/(checkout)/` (`/checkout`, `noindex` metadata, gated behind `ENABLE_SITE_PREVIEW`, `ENABLE_CART_PREVIEW`, and `ENABLE_CHECKOUT_PREVIEW` outside development) rendering a distraction-free simplified checkout header (genuine RV Brothers logo + contextual return route) and accessible policy footer without modifying the global `<SiteHeader>` or `<SiteFooter>` used across other pages.

## Two Isolated Checkout Entry Modes

1. **Regular Shopping Cart (`source = "cart"`, default `/checkout`)**:
   - Entered via **Proceed to checkout** on `/cart` or inside the global `CartDrawer`.
   - Authenticates strictly via the existing `rvb_cart_session` `HttpOnly` cookie (`x-cart-session` server-to-server relay header).
   - Blocks progression whenever the cart is empty, expired, stale, or has any line with `requiresAttention` / `!purchasable` (never silently dropping unavailable items to proceed with a partial order).
2. **Direct Buy Now (`source = "buy-now"`, `/checkout?source=buy-now`)**:
   - Entered from `ProductDetailView` (**Buy Now** button), which persists/replaces an isolated `DirectPurchaseIntent` (`POST /api/buy-now` -> `rvb_buy_now_intent` `HttpOnly` cookie) before navigating to `/checkout?source=buy-now`.
   - Includes only the selected SKU and quantity, preserves the visitor's regular `Cart` and header badge count untouched, and provides a contextual return link directly back to `/shop/[slug]`.
   - `?source=buy-now` carries no private token; ownership is resolved strictly from `rvb_buy_now_intent` (`x-buy-now-session`).
   - `CheckoutDraft` associates via separate `@unique` nullable foreign keys (`cartId` for `CART`, `directPurchaseIntentId` for `BUY_NOW`), ensuring switching between Cart checkout and Buy Now checkout can never overwrite the other source's draft.

## Privacy, Retention & PII Scrubbing

- **24-hour draft retention (`CHECKOUT_DRAFT_TTL_HOURS=24`)**: Personal checkout information (name, email, normalized `+91` mobile, delivery/billing addresses, optional business name and GSTIN) uses a short 24-hour server-side retention window rather than the 30-day shopping-cart lifetime.
- **Zero browser storage**: Personal checkout details are never written to `localStorage`, `sessionStorage`, URL query parameters, analytics payloads, or console logs.
- **Automatic PII scrubbing on expiry**: When an expired `CheckoutDraft` (`expiresAt <= now`) is encountered, `scrubExpiredCheckoutDraftData()` (`backend/src/db/checkout.ts`) marks `status = "EXPIRED"` and overwrites all personal contact, address, and GSTIN columns with `NULL` while leaving active 30-day `CartItem` selections intact. Because returning requests alone only scrub drafts when a guest revisits `/checkout`, `runExpiryAndPrivacyCleanup` (`npm --workspace backend run maintenance:cleanup`) also performs idempotent batch scrubbing across expired drafts and sessions when invoked by a scheduled production worker.
- **Same-as-delivery billing enforcement**: When `billingSameAsDelivery` is `true`, the backend stores `NULL` across all separate billing columns so stale separate billing data can never be retained or applied accidentally (while active client React state preserves typed separate billing fields if temporarily toggled within the same page view).
- **No abandoned-cart marketing**: Collected checkout contact details are strictly for future order fulfillment and communication once an order is explicitly placed in Phase 5D.

## Authoritative Pricing, Stock & Revision Guards

- **Server-authoritative pricing**: Every `GET /api/v1/checkout`, `PATCH /api/v1/checkout/details`, and `POST /api/v1/checkout/validate` recomputes live SKU availability, `isPurchasable` commercial eligibility, `Prisma.Decimal` unit/line/product subtotals, and verified sale `includedSavings` without double-deducting discounts.
- **Client tampering rejection**: Payloads containing monetary, tax, shipping, session, or order fields (`unitPrice`, `productSubtotal`, `gstAmount`, `shippingCharge`, `cartId`, `orderNumber`, etc.) are rejected with HTTP `422`.
- **`summaryRevision` optimistic price/quantity guard**: `PublicCheckoutState` includes a server-computed SHA-256 fingerprint (`summaryRevision`) of the authoritative SKUs, quantities, and unit prices. If prices or quantities change while the customer is completing `/checkout`, `POST /api/v1/checkout/validate` saves their entered draft details and returns HTTP `409 CHECKOUT_PRICE_UPDATED` with the refreshed `PublicCheckoutState`, requiring the customer to review the updated summary before validation succeeds.
- **Zero premature stock reservation**: Validating checkout sets `CheckoutDraft.status = "VALIDATED"` (`validatedAt`, `validatedSubtotal`, `validationKey` idempotency, policy acknowledgement timestamp and policy versions) inside a row-locked MySQL transaction (`SELECT ... FOR UPDATE`) without creating `Order` rows or `InventoryMovement` deductions.

## Phase 5D & Phase 10 Integration Points

- **Phase 5D (Order Creation & Commercial Calculations)**: Will consume a `VALIDATED` (or freshly revalidated) `CheckoutDraft` + source (`Cart` or `DirectPurchaseIntent`), compute confirmed shipping and GST line/order snapshots once commercial policies are confirmed, create immutable `Order` and `OrderItem` snapshot records, transition `CheckoutDraft.status` and `Cart.status` / `DirectPurchaseIntent.status` to `CONVERTED` (`convertedAt`), and apply confirmed inventory allocation rules.
- **Phase 10 (Payments & Shipping)**: Will connect live Razorpay order/payment verification (`RAZORPAY_INTEGRATION_VERIFIED=true`) and courier serviceability / rate calculation to the extensible `deliveryMethods` and `payment` contracts in `PublicCheckoutState`.
