# Phase 5D — Order Creation and Commercial Calculation Verification

**Status**: **Phase 5D implemented and awaiting owner approval.** (Phase 5C verified & formally approved by owner prior to Phase 5D.)

## 1. Migration & Schema Verification

- Applied additive migration `backend/prisma/migrations/20261218000800_order_commercial_foundation/migration.sql` cleanly (`8 migrations found in prisma/migrations`, `Database schema is up to date!`, `prisma migrate diff --exit-code` returned `0 / No difference detected.`).
- Added `CheckoutDraft.appliedCouponCode` plus 10 models (`ShippingWeightSlab`, `Coupon`, `CouponProduct`, `CouponCategory`, `Order`, `OrderAddress`, `OrderItem`, `OrderStatusHistory`, `PaymentAttempt`, `InventoryReservation`, `CouponRedemption`, `CancellationRequest`) with MySQL `CHECK` constraints and `ON DELETE RESTRICT` integrity.
- Preserved genuine database baseline completely untouched (`4` products with `purchaseEnabled = false`, `4` SKUs, `3` brands, `1` category, `78` `WOOCOMMERCE` `APPROVED` reviews + `1` owner `WEBSITE` `PENDING` review + `79` moderation history rows, `3` enquiries).

## 2. Commercial, Service & Concurrency Verification

Executed `verify-phase5d-services.ts` (`ALL Phase 5D service verification checks PASSED cleanly`):

- **GST-inclusive extraction & place-of-supply**: Verified integer-paise/BigInt half-up extraction (`5%`, `12%`, `18%`, `0%`), `taxable + gst === lineDiscountedGross`, `INTRA_STATE_SGST` (`KL -> KL`), `INTRA_STATE_UTGST` (`CH -> CH`, `AN -> AN`, `LD -> LD`), `INTER_STATE_IGST` (`KL -> KA`), and `UNCONFIGURED` blocking when supplier state is missing.
- **Weight-based shipping**: Verified inclusive boundaries (`1 g`, `499 g -> ₹50`; `500 g`, `999 g -> ₹60`; `1000 g`, `5000 g -> ₹90`), combined shipment weight sum (`180 g × 2 + 160 g × 1 = 520.00 g -> ₹60.00`), strict destination/PIN/state independence (`KL`, `KA`, `CH` identical shipping charge), zero free-shipping threshold (`₹4,020` order still charged `₹60.00`), missing-weight rejection (`SHIPPING_WEIGHT_MISSING`), gap rejection (`SHIPPING_SLAB_UNAVAILABLE` at `5001 g`), active overlap detection (`validateShippingSlabWrite`), gap diagnostics (`analyzeShippingWeightSlabs`), and fixture isolation (`isPreviewFixture` slabs never match genuine SKUs).
- **Coupons & pro-rata rounding**: Verified `PREVIEW50` (fixed `₹50`), `PREVIEW10` (`10%` max `₹150` -> `₹136.80` on `₹1,368`), Hamilton largest-remainder pro-rata line allocation (`[1667, 1667, 1666]` for `5000` paise), and zero effect of coupons on shipping weight or shipping charge.
- **Concurrency, idempotency & expiry**: Caught and fixed a MySQL `REPEATABLE READ` consistent-snapshot race under simultaneous order submissions (`ReadCommitted` + sorted `FOR UPDATE` row locks -> 2 parallel orders competing for `stockQuantity = 2` resulted in exactly `1 created` + `1 insufficient_stock`, zero oversell). Verified duplicate payment idempotency (stock decremented once `2 -> 0`), reservation expiry (`PENDING_PAYMENT -> EXPIRED` releasing held stock cleanly), late payment webhook rejection (`late_payment_expired_reservation`), session ownership checks (`found` vs `unauthorized`), and guest `PENDING_REVIEW` cancellation requests.
- **Catalogue integrity**: `npm --workspace backend run catalogue:verify` passed after Phase 5D changes.

## 3. End-to-End Browser & Security Verification

Executed `verify-phase5d.mjs` in headless Microsoft Edge against live `backend` (`3001`) and `website` (`3000`) preview servers (`ALL Phase 5D interactive Edge browser checks PASSED!`):

- PDP `Add to Cart` (`2× Nutri Mix 150g` + `1× Ginger Can` = `520.00 g`, `₹1,368`) -> `/checkout` auto-updates `CGST ₹50.59 + SGST (KL) ₹50.59` and `IGST (KL -> KA)` with shipping locked at `₹60`.
- Coupon entry & rejection (`INVALID99` rejected inline, `PREVIEW50` applied `-₹50` -> `₹1,318 + ₹60 = ₹1,378`).
- Unavailable/missing shipping slab deactivates `"Prepare unpaid test order"` with clear blocking alert (`SHIPPING_SLAB_UNAVAILABLE`).
- Full checkout submission redirects cleanly to `/checkout/orders/RVB-...`, displays `PENDING_PAYMENT` / `PENDING` reservation timer, immutable line/HSN/GST/weight snapshot (`360.00 g`, `160.00 g`), and submits guest cancellation request (`PENDING_REVIEW`).
- Unauthenticated `GET /api/orders/[ref]` returns HTTP `403`, unauthenticated SSR shows `"Order session protection"` without customer PII, and zero horizontal overflow verified across `360px`, `390px`, `412px`, `768px`, `1024px`, `1280px`, `1440px`, and `1920px`.

## 4. Visual Previews (`docs/previews/phase-5d-*.png`)

- [Desktop shipping & GST summary](previews/phase-5d-checkout-shipping.png)
- [Coupon applied on checkout](previews/phase-5d-checkout-coupon.png)
- [Full Muted Sage commercial breakdown](previews/phase-5d-commercial-summary.png)
- [Unavailable shipping slab block](previews/phase-5d-shipping-unavailable.png)
- [Mobile checkout summary (390px)](previews/phase-5d-mobile-commercial-checkout.png)
- [Prepared unpaid test order & cancellation request](previews/phase-5d-pending-order.png)
