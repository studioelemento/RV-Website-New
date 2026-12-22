# Commercial Calculations, GST Extraction & Coupons (Phase 5D)

## Monetary Precision Rules

- **No binary floating-point math for financial totals**: All pricing, discount allocations, GST extraction, shipping charges, and final payable totals are calculated in exact integer paise (`1 INR = 100 paise`) using `BigInt` intermediate arithmetic (`backend/src/services/commercial/tax.ts`) and persisted in MySQL `DECIMAL(12, 2)` columns.

## GST-Inclusive Product Pricing Extraction

Every displayed product price in RV Brothers includes GST (`inclusive: true`). GST is **never** added on top of selling prices.

Implemented in `extractInclusiveGstPaise` (`backend/src/services/commercial/tax.ts`):

1. **Discounted line gross**: `lineDiscountedGrossPaise = max(0, lineGrossPaise - couponDiscountAllocatedPaise)` (coupon discounts reduce the GST-inclusive transaction value before tax extraction).
2. **Half-up integer/BigInt extraction**:
   $$\text{taxablePaise} = \left\lfloor \frac{\text{lineDiscountedGrossPaise} \times 10000 + \lfloor(10000 + \text{rateBps}) / 2\rfloor}{10000 + \text{rateBps}} \right\rfloor$$
   $$\text{totalGstPaise} = \text{lineDiscountedGrossPaise} - \text{taxablePaise}$$
   This guarantees `taxablePaise + totalGstPaise === lineDiscountedGrossPaise` for every order line and sum.

### Tax Supply Type & Place of Supply

Implemented via `resolveTaxSupplyComponents` (`shared/orders.ts`) and `resolveConfiguredSupplierStateCode` (`backend/src/services/commercial/tax.ts`):

- **Configured Supplier State**: Read from `SUPPLIER_GST_STATE_CODE` (or `PREVIEW_SUPPLIER_STATE_CODE` only outside `NODE_ENV=production`). Never guessed or inferred from customer delivery data alone.
- **`UNCONFIGURED`**: When either supplier state or destination state is absent, `tax.supplyType = "UNCONFIGURED"` and `configComplete = false` (blocking confirmed payable calculation and order preparation while preserving exact total inclusive GST extraction).
- **`INTRA_STATE_SGST`**: Supplier state equals place-of-supply state and the state/UT has an independent legislature (`CGST` + `SGST` split `floor(gst/2)` and `gst - cgst`).
- **`INTRA_STATE_UTGST`**: Supplier state equals place-of-supply and territory is a legislature-free Indian UT (`AN`, `CH`, `DD`, `LA`, `LD` -> `CGST` + `UTGST`).
- **`INTER_STATE_IGST`**: Supplier state differs from place-of-supply (`IGST = totalGstPaise`).

## Coupon Discount & Pro-Rata Allocation

Implemented in `resolveCouponDiscount` (`backend/src/services/commercial/coupons.ts`):

- Supports `FIXED` (INR cap) and `PERCENTAGE` (`0–100%` with optional `maxDiscountInr` ceiling).
- Single active coupon per checkout/order (`normalized` uppercase `A-Z0-9_-`, `3–40` chars).
- Enforces `isActive`, `!isDraft`, `archivedAt === null`, `startsAt`/`endsAt` validity window, global `usageLimit > usedCount` (with MySQL row lock `SELECT ... FOR UPDATE` on `Coupon` during order creation), optional `perCustomerUsageLimit` matched against normalized email/mobile across non-`RELEASED` `CouponRedemption` rows, optional `CouponProduct` / `CouponCategory` scope filters, and `minPurchaseInr` against eligible lines only.
- Checkout contact/email/mobile updates (`saveCheckoutDraftDetails`, `validateCheckoutSubmission`) revalidate any currently applied `appliedCouponCode` so identity changes cannot bypass `perCustomerUsageLimit`. See [Coupon redemption lifecycle](COUPON_REDEMPTION_LIFECYCLE.md).
- Strictly enforces fixture isolation (`isPreviewFixture` coupons only apply to all-fixture carts, never genuine customer orders).
- **Pro-rata line distribution (`allocateProRataPaise`)**: Distributes coupon paise across eligible lines in proportion to line gross amounts using Hamilton's largest-remainder tie-breaking (`BigInt` remainders, deterministic line-index order), guaranteeing the sum of line allocations equals `discountPaise` to the exact paisa.
- **Weight neutrality**: Coupons never alter SKU shipping weights, combined shipment weight, or the matched `ShippingWeightSlab`.

## `quoteRevision` Tamper & Staleness Guard

`buildCommercialQuote` (`backend/src/services/commercial/quote.ts`) hashes the canonicalized items, effective prices, coupon result, GST supply mode, shipping slab/charge, and final payable amount with SHA-256 into `quoteRevision`. Order submission fails with HTTP `409 COMMERCIAL_QUOTE_CHANGED` if any commercial input changes between quote rendering and order submission.
