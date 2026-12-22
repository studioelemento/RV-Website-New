# Phase 5B — Premium Shopping Cart Page & Cart Drawer Verification

## 1. Visual Direction & Design System Compliance

- **Approved Visual Direction**: Contemporary Corporate Editorial — minimalist, product-focused, spacious without excessive vertical gaps, and free of WooCommerce-style bordered tables, aggressive promotional banners, or nested cards.
- **Palette**:
  - Core RV Brothers palette: Midnight Blue (`#102B3F`), Petrol Blue (`#294B60`), Soft Stone (`#F4F5F2`), White (`#FFFFFF`), Graphite (`#171B1E`), Muted Slate (`#697378`), Border (`#E2E6E8`).
  - Cart supporting accents: Muted Sage (`#EAEFE9`) on the `/cart` Order Summary surface, Forest Green (`#2C6B43`) on verified included savings and addition checkmark, Soft Sage (`#EAF2EC`) on `Add to Cart` drawer confirmation and price-update notices.
- **Typography**: `Plus Jakarta Sans` headings (`-0.025em` editorial tracking) paired with `Inter` interface copy and `font-variant-numeric: tabular-nums` across quantities, unit prices, line subtotals, and summary totals.

## 2. Shopping Cart Page (`/cart`) & Cart Drawer Architecture

- **Route & Shell**: `website/src/app/(preview)/cart/page.tsx` (`noindex` metadata) and `cart-page-view.tsx` reuse the approved `SiteHeader` and `SiteFooter` unchanged and remain gated behind `ENABLE_SITE_PREVIEW` in production (`HTTP 404` by default).
- **Desktop & Mobile Composition**:
  - Desktop (`>= 1024px`): Two-column layout (`minmax(0, 1.8fr)` / `minmax(0, 1fr)` — ~64% / 36%) with sticky right-column Order Summary (`top: 6.5rem`) that clears the sticky header and footer.
  - Mobile: Stacked reading order (`Breadcrumb & Heading -> Selected Products -> Continue Shopping & Clear Cart -> Order Summary -> Need Assistance`).
- **Cart Item Presentation (`CartLineList`)**:
  - Refined white surface (`border-radius: 1.25rem`) with hairline dividers; `120px` desktop (`7.5rem`) and `84px` mobile (`5.25rem`) square Soft Stone (`#F4F5F2`) rounded product image wells linking to `/shop/[slug]`.
  - Brand eyebrow, full genuine product title link, variation attributes + verified package metadata, current unit price + restrained strikethrough regular price when on active sale, rounded capsule quantity stepper (`QuantityCapsule`), backend-calculated line subtotal, and understated text `Remove` action.
- **Clear Cart Confirmation (`ClearCartDialog`)**:
  - Native modal `<dialog>` (`"Clear your shopping cart?"` / `"All selected products will be removed."` / `Cancel` / `Clear cart`) that preserves cart items on `Cancel` or `Escape`, clears only after confirmed `DELETE /api/cart/items` persistence, and restores focus cleanly.
- **Order Summary (`CartSummary`) & Assistance (`CartAssistance`)**:
  - Muted Sage (`#EAEFE9`) surface (`YOUR PURCHASE` / `Order summary`), `Product subtotal` showing included purchasable item count, paise-exact display-only `Savings included` derived from backend `regularPrice` vs `unitPrice` without double-deducting, `Delivery: Calculated at checkout`, prominent `Current subtotal`, and `"Delivery and final charges will be confirmed at checkout."`.
  - No coupon input is displayed in Phase 5B; summary spacing accommodates a future expandable coupon control.
  - `Proceed to checkout` uses full-width Midnight Blue styling and remains safely unavailable (`aria-disabled="true"`, no `/checkout` link) until Phase 5C guest checkout is implemented (`isCheckoutPreviewEnabled() === false`).
  - `CartAssistance` (`"Need assistance?"` / `"We’re here to help with your order."`) links to `/contact` without inventing phone numbers or operating hours.
- **Global Right-Side Cart Drawer (`CartDrawer` & `CartUiProvider`)**:
  - Native modal `<dialog id="site-cart-drawer">` (`width: min(100%, 29rem)` desktop, `100%` on narrow mobile `<= 480px`), White scrollable item body + pinned Soft Stone (`#F4F5F2`) summary footer respecting `env(safe-area-inset-bottom)`.
  - Smooth `260–280ms` CSS slide/backdrop transitions respecting `prefers-reduced-motion: reduce`, body scroll lock (`body:has(.cart-drawer[open])`), Escape and backdrop click dismissal, focus trapping, and deterministic focus restoration to the invoking control.

## 3. Shared State, Header, Add to Cart, Loading/Error & Notice Behaviour

- **Single Authoritative State**: Both `/cart`, `CartDrawer`, `SiteHeader`, and `ProductDetailView` consume `CartProvider` / `useCart()` backed by `/api/cart*` (`website/src/components/cart/cart-context.tsx`). No second cart store or `localStorage` pricing exists.
- **SSR & Outage Distinction**: `getInitialCart()` (`website/src/lib/cart-relay.ts`) returns `{ cart, failed }`. When a guest has an `rvb_cart_session` cookie and the upstream backend is unreachable during SSR (`failed: true`), `CartProvider` enters `status: "loading"` (rendering balanced two-column `CartSkeleton` + Muted Sage summary skeleton) and retries client-side, transitioning on failure to `CartLoadError` (`"We couldn’t load your cart."` + `Try again`) — never misrepresenting a backend outage as an empty cart. Stale post-load refresh failures display `CartStaleNotice` and mask unconfirmed subtotals as `"—"`. Expired sessions or missing items (`HTTP 404` on mutation) trigger automatic `refreshCart()` re-sync.
- **Header Interaction**: `SiteHeader` cart control (`button.cart-link`) preserves approved header geometry and badge styling, closes any open header disclosures, and opens `CartDrawer` (empty or populated) without showing an addition toast.
- **Add to Cart Flow**: Confirmed `POST /api/cart/items` persistence on `/shop/[slug]` updates shared cart state and header badge, opens `CartDrawer`, and displays a Soft Sage + Forest Green confirmation banner (`"<Product Name> added to your cart."`) inside the drawer while avoiding duplicate inline banners on the product page. Failed additions do not open the drawer and preserve variation/quantity selections with inline error feedback.
- **Price-Change & Availability Notices**: `priceChanged` renders a Soft Sage notice (`"Price updated. Unit price updated from ..."`). `requiresAttention` renders a restrained alert notice (e.g. `"This item is currently out of stock."`), marks the excluded line subtotal (`Not included`), excludes it from `Product subtotal`, and keeps checkout blocked (`"Resolve the highlighted items to continue."`).

## 4. Isolated Preview Configuration

- All four genuine catalogue products (`greenbae-nutri-mix`, `greenbae-veggie-vitals`, `micae-ginger-can`, `hairoca-hair-oil`) remain untouched with `purchaseEnabled = false`.
- Added opt-in local-only preview helper `backend/scripts/cart-preview-fixture.ts` (`npm run cart:preview-fixture -- seed` / `npm run cart:preview-fixture -- clean`), strictly blocked when `NODE_ENV=production` and restricted to `localhost` / `127.0.0.1`, seeding clearly labelled isolated preview items (`preview-fixture-nutri-mix` variable `150 g Jar` ₹399 -> ₹349 sale + `300 g Family Jar` ₹699, and `preview-fixture-ginger-reserve` ₹670) using existing `/products/*.png` public assets.

## 5. Executed Verification & Results

| Check | Command / Script | Result |
| --- | --- | --- |
| Workspace ESLint | `npm run lint` | Passed (`0` errors, `0` warnings across `website` and `backend`) |
| TypeScript check | `npm run typecheck` | Passed (`next typegen && tsc --noEmit` in both workspaces) |
| Production builds | `npm run build` | Passed (`website` + `backend` Next.js 16.5.1 builds) |
| Prisma schema & status | `npm run prisma:validate`, `npm run prisma:status` | Passed (`6 migrations found`, `Database schema is up to date!`, zero new migrations required) |
| Catalogue verification | `npm run catalogue:verify` | Passed (genuine 4 products, 4 SKUs, 78 WooCommerce reviews + rollback fixtures verified) |
| Phase 5A cart service suite | `scratch/verify-phase5a-services.ts` | Passed (DB constraints, stock caps, price changes, Buy Now isolation, rollback clean) |
| Phase 5B E2E & Edge suite | `scratch/verify-phase5b.mjs` | Passed: default production `404` on `/cart` & `/api/cart`; skeleton loading & `503` outage `CartLoadError`; empty `/cart` & empty drawer (`Escape`, backdrop, focus return); `Add to Cart` -> auto-drawer + Soft Sage toast (suppressed on header open and on `422` failure); drawer quantity update & `View shopping cart`; populated `/cart` desktop/mobile Muted Sage summary & `₹100` verified savings; `Clear cart` confirmation cancel & confirm; `priceChanged` (`₹699 -> ₹725`) & `OUT_OF_STOCK` (`Not included`) notices; last-item `Remove` -> `"A fresh start."`; 8-width responsive sweep (`360`, `390`, `430`, `768`, `1024`, `1280`, `1440`, `1920px`) across `/cart`, `/`, `/businesses/fmcg-health-essentials`, `/shop/greenbae-nutri-mix`, `/contact` (`0` overflow, `0` broken images, `0` unexpected console errors); strict fixture cleanup |
| Isolated preview CLI | `npm run cart:preview-fixture -- seed` / `clean` | Passed (seeds & removes isolated preview rows cleanly) |
| Working DB snapshot | `scratch/phase4e-baseline.ts` | Passed (`4` products, `4` SKUs, `3` brands, `1` category, `78` `WOOCOMMERCE` `APPROVED` reviews + `1` owner `WEBSITE` `PENDING` review, `3` enquiries intact) |

## 6. Visual Evidence (`docs/previews/`)

- `docs/previews/phase-5b-cart-desktop.png`
- `docs/previews/phase-5b-cart-mobile.png`
- `docs/previews/phase-5b-drawer-desktop.png`
- `docs/previews/phase-5b-drawer-mobile.png`
- `docs/previews/phase-5b-empty-cart-desktop.png`
- `docs/previews/phase-5b-empty-cart-mobile.png`
- `docs/previews/phase-5b-clear-cart-confirmation.png`
- `docs/previews/phase-5b-add-to-cart-success.png`
- `docs/previews/phase-5b-cart-availability-notice.png`
- `docs/previews/phase-5b-cart-loading-state.png`

## 7. Remaining Limitations & Phase 5C Integration Requirements

- **Checkout & Buy Now destination**: `isCheckoutPreviewEnabled()` remains `false` during Phase 5B so `Proceed to checkout` (in `/cart` and `CartDrawer`) and `Buy Now` (on `/shop/[slug]`) stay safely disabled until Phase 5C implements the Guest Checkout interface at `/checkout`.
- **Phase 5C integration points**:
  1. Replace the `/checkout` placeholder (`website/src/app/(preview)/checkout/page.tsx`) with the Guest Checkout experience consuming either `GET /api/buy-now` (when entered from direct `Buy Now`) or `GET /api/cart` (regular cart checkout).
  2. Gate `/checkout` and `isCheckoutPreviewEnabled()` behind an explicit preview flag (`ENABLE_CHECKOUT_PREVIEW=true` in staging preview; active in development once Phase 5C is implemented) while keeping `Proceed to checkout` blocked whenever `cart.hasUnavailableItems` or `stale` is true.
  3. Revalidate SKU availability, prices, and commercial eligibility server-side on checkout load and submission.
- **Commercial & operational prerequisites**: Genuine product purchasing remains disabled (`purchaseEnabled = false`) pending owner confirmation of HSN codes, GST rates, stock quantities, and shipping weights/dimensions; coupon validation, GST/shipping calculation, order creation (Phase 5D), and live Razorpay / shipping integration (Phase 10) remain scheduled for subsequent phases.
