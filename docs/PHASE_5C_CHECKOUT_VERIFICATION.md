# Phase 5C — Premium Guest Checkout Verification

## 1. Visual Direction & Shell Architecture

- **Approved Visual Standard**: Contemporary Corporate Editorial matching Phase 5B (`/cart` and `CartDrawer`) — `Plus Jakarta Sans` headings (`-0.025em` tracking), `Inter` controls (`16px` / `1rem` base input font size preventing mobile browser auto-zoom, `tabular-nums` for prices and GSTIN), White rounded form sections (`1.25rem` radius, subtle hairline borders), Soft Stone (`#F4F5F2`) supporting disclosures, Muted Sage (`#EAEFE9`) Order Summary, Forest Green (`#2C6B43`) verified savings and validation check accents, and Soft Sage (`#EAF2EC`) validation-ready confirmation surface.
- **Simplified Checkout Shell**: Implemented under `website/src/app/(checkout)/` (`layout.tsx`, `checkout/page.tsx`) with `noindex` metadata, retaining the genuine RV Brothers logo, contextual back navigation (`Return to shopping cart` -> `/cart` for regular cart checkout; `Return to <Product Name>` -> `/shop/<slug>` for Buy Now checkout), compact progress indicator (`Cart / Product › Checkout › Confirmation (upcoming)`), and accessible policy footer links without altering `<SiteHeader>` or `<SiteFooter>` on other pages.
- **Desktop & Mobile Composition**:
  - Desktop (`>= 1024px`): Two-column layout (`1.78fr` / `1fr` — ~64% checkout details / ~36% sticky Muted Sage Order Summary + `Need assistance?` `/contact` link).
  - Mobile (`< 1024px`): Collapsible Muted Sage Order Summary bar near the top (`Show order summary` / `Hide order summary` + live product subtotal, `aria-expanded`, `aria-controls="checkout-mobile-summary-panel"`) followed by natural single-column form sections and primary action without sticky bottom bars obscuring fields.

## 2. Functional & Security Architecture Verified

- **Entry Modes**:
  - **Regular Cart Checkout (`/checkout`)**: Entered from `/cart` and `CartDrawer` **Proceed to checkout**; blocks empty carts, expired sessions, and any cart with `requiresAttention` / unavailable items (displaying both the blocking state panel and item-level availability notices without silently dropping items).
  - **Direct Buy Now (`/checkout?source=buy-now`)**: Entered from `ProductDetailView` **Buy Now** via `POST /api/buy-now` (`rvb_buy_now_intent` `HttpOnly` cookie); includes only the selected SKU and quantity, preserves the customer's regular `Cart` and header badge count untouched, keeps an independent `CheckoutDraft` (`directPurchaseIntentId`), and carries zero private tokens in the URL.
- **Form Sections & Validation**:
  - **Contact information**: Unicode-compatible `Full name`, `Email address`, and Indian `Mobile number` (`+91` / `0` / 10-digit normalization to `+91XXXXXXXXXX`), with `"No account creation required"` and zero password/registration/OTP/marketing fields.
  - **Delivery address**: Fixed `"India"` country, street/building address, optional locality and landmark, 6-digit Indian PIN code format check (without claiming PIN serviceability or fake city/state lookups), city/town, and all `36` canonical Indian States & Union Territories.
  - **Billing information**: Checked-by-default `"Billing address is the same as delivery address"`; unchecking reveals full independent billing fields, preserves typed separate billing values in client memory if toggled within the active page view, and scrubs separate billing database columns to `NULL` whenever `sameAsDelivery` is active.
  - **Optional Business GST Invoice**: Restrained disclosure `"I require a business GST invoice"` revealing `Registered business name` and `15`-character `GSTIN` validated against official Indian state prefixes, PAN structure, and Modulo-36 weighted check digit (explicitly distinguishing local format check from live GST portal verification).
  - **Delivery Method, Payment & Policies**: Truthful `"Standard delivery"` (`Pending configuration`), planned configuration-driven `"Online payment (Razorpay)"` + `PaymentTrustStrip` (zero card/CVV fields, zero active Cash on Delivery, `RAZORPAY_INTEGRATION_VERIFIED` production gating preserved), unchecked Terms & Privacy acknowledgement with preview-placeholder disclosure, and truthful **"Validate checkout details"** action confirming no order created and no payment collected.
- **Database Migration & Privacy**:
  - Applied additive migration `20261218000700_guest_checkout_draft` (`7` total migrations applied, `No difference detected.`, `CheckoutDraft_validated_subtotal_valid` `CHECK` constraint verified).
  - Server-side `CheckoutDraft` uses a 24-hour TTL (`CHECKOUT_DRAFT_TTL_HOURS=24`), scrubs all personal columns to `NULL` upon expiry while preserving 30-day `CartItem` rows, and writes zero PII to `localStorage` or `sessionStorage`.

## 3. Executed Automated & Browser Verification

| Check | Command / Script | Result |
| --- | --- | --- |
| Workspace ESLint | `npm run lint` | Passed (`0` errors, `0` warnings across `website` and `backend`) |
| TypeScript check | `npm run typecheck` | Passed (`next typegen && tsc --noEmit` in both workspaces) |
| Production builds | `npm run build` | Passed (`website` + `backend` Next.js 16.5.1 builds) |
| Prisma migration & diff | `npm run prisma:deploy`, `prisma:status`, `prisma migrate diff --exit-code` | Passed (`7 migrations found`, `Database schema is up to date!`, `No difference detected.`) |
| Phase 5C service & DB suite | `scratch/verify-phase5c-services.ts` | Passed: `+91` mobile normalization, Unicode names (`आरती नायर`, `അനിൽ കുമാർ`), PIN checks, Modulo-36 GSTIN valid/invalid checksum & state checks, tampered-key (`unitPrice`, `gstAmount`, `shippingCharge`, `cartId`, `orderNumber`) rejection, MySQL `CHECK` constraint enforcement, Cart vs Buy Now draft isolation, `sameAsDelivery` column scrubbing, `summaryRevision` price-change (`409`) & OOS (`422`) detection, 24h expiry PII scrubbing, zero `InventoryMovement` rows, clean rollback |
| Phase 5A cart service suite | `scratch/verify-phase5a-services.ts` | Passed |
| Catalogue integrity | `npm run catalogue:verify` | Passed (`4` genuine products, `4` SKUs, `78` WooCommerce reviews + rollback fixtures verified) |
| Phase 5C E2E & Edge suite | `scratch/verify-phase5c.mjs` | Passed: production HTTP `404` safeguards on `/checkout` & `/api/checkout*` even when `ENABLE_CART_PREVIEW=true` if `ENABLE_CHECKOUT_PREVIEW=false`; `503` backend outage error panel (never empty cart); empty-cart & OOS `ITEMS_REQUIRE_ATTENTION` blocking states; `CartDrawer` -> `/checkout` flow; mobile collapsed & expanded summary; empty submit validation banner + first-invalid focus; separate billing + toggle memory; business GSTIN validation; 24h server draft reload restoration & `0` `localStorage`/`sessionStorage` PII; validation success confirmation; isolated `Buy Now` (`/checkout?source=buy-now`) preserving regular cart count (`3`); 8-width responsive sweep (`360`, `390`, `430`, `768`, `1024`, `1280`, `1440`, `1920px`) across 7 routes (`0` overflow, `0` broken images, `0` unexpected console errors) |
| Working DB baseline parity | `scratch/phase4e-baseline.ts` | Passed (`4` genuine products with `purchaseEnabled = false`, `4` genuine SKUs, `3` genuine brands, `78` `WOOCOMMERCE` `APPROVED` reviews + `1` owner `WEBSITE` `PENDING` review, `3` enquiries intact alongside the `2` active preview fixtures) |

## 4. Visual Evidence (`docs/previews/`)

- `docs/previews/phase-5c-checkout-desktop.png`
- `docs/previews/phase-5c-checkout-mobile.png`
- `docs/previews/phase-5c-mobile-summary-expanded.png`
- `docs/previews/phase-5c-separate-billing-address.png`
- `docs/previews/phase-5c-business-gst-details.png`
- `docs/previews/phase-5c-checkout-validation-errors.png`
- `docs/previews/phase-5c-checkout-validation-success.png`
- `docs/previews/phase-5c-buy-now-checkout.png`
- `docs/previews/phase-5c-checkout-unavailable-state.png`

## 5. Unresolved Commercial Policies & Phase 5D Readiness

- **Pending owner commercial decisions (for Phase 5D / Phase 10)**: Serviceable PIN-code coverage, shipping charge rules & free-shipping thresholds, GST-inclusive vs GST-exclusive SKU tax treatment, coupon rules, business GST invoice issuance workflow, Cash on Delivery availability, inventory reservation timing, final legal policy text approval, and genuine product commercial attributes (`hsnCode`, `gstRate`, `stockQuantity`, weights/dimensions, `purchaseEnabled`).
- **Phase 5D integration readiness**: `CheckoutDraft` (`VALIDATED` state, contact, delivery, billing preference, optional GSTIN, policy acknowledgement timestamps/versions, `validatedSubtotal`) and both checkout sources (`Cart` and `DirectPurchaseIntent`) are ready for Phase 5D order snapshot creation and commercial calculation models.
