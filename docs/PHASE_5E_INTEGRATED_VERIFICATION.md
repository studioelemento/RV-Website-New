# Phase 5E — Integrated Shopping and Checkout Verification

- **Phase 5D approval recorded**: Phases 5A, 5B, 5C, and 5D are confirmed formally approved by the owner.
- **Verification Status**: **Phase 5E verification completed. Phase 5 awaiting final owner approval.** All Phase 5E automated service, concurrency, maintenance-cleanup, security, production-isolation, fixture-lifecycle, UI/responsive, E2E browser, and **fresh 8-migration replay (`rvbrothers_phase5e_verify`)** checks **passed**.

## 1. Fresh Migration Replay Status (Passed)

- **Isolated target verification**: Connected directly to owner-provisioned empty database `rvbrothers_phase5e_verify` (`SELECT DATABASE() === 'rvbrothers_phase5e_verify'`, MySQL `8.0.46`, `0` initial tables) via process-scoped `DATABASE_URL` without altering `.env` files or touching working schema `rvbrothers`.
- **Migration replay (`prisma migrate deploy`)**: All `8` tracked Prisma migrations executed cleanly in chronological order (`EXIT 0`):
  1. `20261210000100_initial_enquiries`
  2. `20261210000200_product_catalogue`
  3. `20261216000300_product_short_description_items`
  4. `20261217000400_product_supporting_content`
  5. `20261217000500_product_review_submissions`
  6. `20261217000600_shopping_cart_foundation`
  7. `20261218000700_guest_checkout_draft`
  8. `20261218000800_order_commercial_foundation`
- **Post-replay parity & constraint inspection**:
  - `prisma migrate status`: `8 migrations found in prisma/migrations`, `Database schema is up to date!`.
  - `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`: `0 / No difference detected.`.
  - `information_schema` counts: `40` tables, `48` foreign keys, `41` unique constraints, `35` `CHECK` constraints, `86` non-primary indexes; verified `CHECK` enforcement (`ProductReview.rating = 6` rejected).
- **Fresh import, idempotency & service suite on `rvbrothers_phase5e_verify`**:
  - `catalogue:import` Run 1 & Run 2: `4` products, `78` reviews imported idempotently with zero duplicates (`CATALOGUE_VERIFY_ISOLATED_DB=rvbrothers_phase5e_verify` added as explicit opt-in in `catalogue-import.ts` / `catalogue-verify.ts`).
  - `verify-phase5e-services.ts` & `npm run maintenance:cleanup`: Passed cleanly against the freshly migrated schema.
- **Temporary database cleanup SQL** (safe to remove; contains test baseline only):
  ```sql
  REVOKE ALL PRIVILEGES ON rvbrothers_phase5e_verify.* FROM '<app_db_user>'@'localhost';
  DROP DATABASE IF EXISTS rvbrothers_phase5e_verify;
  FLUSH PRIVILEGES;
  ```

## 2. Working Database Integrity Snapshot (Verified Unchanged)

- `4` genuine products (`greenbae-nutri-mix`, `greenbae-veggie-vitals`, `hairoca-hair-oil`, `micae-ginger-can`) — all `purchaseEnabled = false`, null `hsnCode`, `gstRate`, `weightGrams`, `lengthMm`, `widthMm`, `heightMm`.
- `3` genuine brands (`greenbae`, `hairoca`, `micae`), `1` FMCG category.
- `78` approved legacy `WOOCOMMERCE` reviews (`18` / `11` / `47` / `2`) + `1` owner-submitted `WEBSITE` `PENDING` review (`79` moderation history rows), `3` enquiries (`3` history rows, `0` notes).
- Authorised preview fixtures preserved for review: `preview-fixture-nutri-mix` (`150 g` + `300 g`), `preview-fixture-ginger-reserve` (`10 cans`), `3` `isPreviewFixture = true` shipping slabs (`0–499 g: ₹50`, `500–999 g: ₹60`, `1000–5000 g: ₹90`), and `2` `isPreviewFixture = true` coupons (`PREVIEW50`, `PREVIEW10`).

## 3. Defects Found & Resolved During Phase 5E

1. **Unreturned abandoned reservation & CheckoutDraft PII sweep gap (Medium)**:
   - *Finding*: `getActiveReservedQuantityMap` already excluded expired rows at query time, and `scrubExpiredCheckoutDraftData` ran lazily on returning `/checkout` requests, but no batch maintenance sweep existed to transition abandoned overdue orders (`PENDING_PAYMENT -> EXPIRED`), release `CouponRedemption` (`usedCount`), write `RELEASE` `InventoryMovement` rows, or scrub expired `CheckoutDraft` PII if the guest never returned.
   - *Fix*: Added transactional, idempotent `runExpiryAndPrivacyCleanup` (`backend/src/services/maintenance/cleanup.ts`) and CLI entry point `npm --workspace backend run maintenance:cleanup` (`backend/scripts/maintenance-cleanup.ts`). Verified safe concurrent idempotency in `verify-phase5e-services.ts`.
2. **Checkout Order Summary laptop viewport height & concise Shipping label (Owner UI feedback + stabilization)**:
   - *Finding*: Sticky desktop `.co-summary` exceeded a `720px`-tall laptop viewport, pushing `Final payable total` below the fold, and showed weight/slab parentheses in the Checkout Shipping label.
   - *Fix*: Compacted desktop `.co-summary` & `.co-grand-row` proportions and added `max-height: calc(100dvh - 5.5rem)` safety scroll on `.co-side-col` in `website/src/components/checkout/checkout.css`, and simplified the label to `Shipping` in `website/src/components/checkout/checkout-view.tsx`. Verified `laptopSummaryRect.bottom <= 720` in headless Edge.
3. **Optional payment currency guard (Low)**:
   - *Fix*: Added explicit `currency_mismatch` check in `recordVerifiedOrderPayment` (`backend/src/services/orders/orders.ts`) and covered it in `verify-phase5e-services.ts`.
4. **Pre-existing Phase 5C rollback test query scoping under populated preview carts**:
   - *Finding*: `verify-phase5c-services.ts` queried `findFirst({ where: { source: "CART" } })`, matching pre-existing dev fixture carts instead of the rollback transaction's newly created cart. Scoped query to `{ source: "CART", cart: { items: { some: { variantId: v1.id } } } }`.

## 4. Verification Matrix & Executed Commands

| Suite / Command | Outcome | Scope & Notes |
| --- | --- | --- |
| `npm --workspace backend run typecheck` & `lint` | Passed (`0` errors) | Run cleanly after code changes |
| `npm --workspace website run typecheck` & `lint` | Passed (`0` errors) | Run cleanly after code changes |
| `npm --workspace backend run build` & `website` `build` | Passed (`0` errors) | All Next.js static & dynamic routes compiled cleanly |
| `npm audit --audit-level=low` | Passed (`0` vulnerabilities) | Workspace root + packages |
| `npm --workspace backend run prisma:status` & `migrate diff` | Passed (`8 migrations`, `0` diff) | Local `rvbrothers` schema in sync |
| `npm --workspace backend run catalogue:verify` | Passed | Genuine catalogue/reviews + rollback variation checks |
| `verify-phase5a-services.ts` | Passed | Rollback-only cart, Buy Now, pricing, concurrency |
| `verify-phase5c-services.ts` | Passed | Rollback-only checkout validation, GSTIN, PII expiry |
| `verify-phase5d-services.ts` | Passed | Shipping boundaries, GST splits, oversell race, duplicate pay, late pay |
| `verify-phase5e-services.ts` | Passed | `EMPTY_SELECTION`, `1–5001g` bounds, `0%/5%/18%`, concurrent coupon race, historical immutability, concurrent maintenance cleanup & PII scrub, currency/amount mismatch |
| `npm --workspace backend run maintenance:cleanup` | Passed | Dry-run sweep returned `{ scannedOverdueOrders: 0, scrubbedDraftCount: 0 }` cleanly |
| `cart:preview-fixture -- clean` -> `seed` | Passed | Verified complete fixture cleanup & reseed parity |
| `verify-phase5e-prod.mjs` (`NODE_ENV=production`) | Passed | Verified HTTP `404` defaults across 19 routes, partial-flag blocking, CLI production block, genuine SKU `purchasable === false` |
| `verify-phase5e.mjs` (Edge CDP headless) | Passed | Corporate & 4 genuine PDPs regression, Search, `/cart`, Regular Cart -> Order -> Cancellation Request, independent Buy Now preserving regular cart, 8 widths (`360–1920px`), `1280×720` fit, `0` console errors, `0` broken images, `0` browser-storage PII |
| Fresh Replay on `rvbrothers_phase5e_verify` | **Passed** | All 8 migrations, `0` diff, `40` tables, `catalogue:import` × 2, `verify-phase5e-services.ts`, `maintenance:cleanup` |

## 5. Performance & Browser Observations (Localhost Dev Only)

- Measured cold/warm `next dev` navigations on `http://localhost:3000`: `/` `1541ms`, `/about` `1274ms`, `/businesses` `894ms`, vertical pages `832–964ms`, `/contact` `1041ms`, `/shop/greenbae-nutri-mix` `5171ms` (initial cold Turbopack route compile), subsequent compiled PDPs `1037–1413ms`. *These are localhost development measurements only and do not represent production SLAs.*
- All mocked/simulated provider checks (`recordVerifiedOrderPayment`, Razorpay pending UI state, fixture slabs/coupons, `PREVIEW_SUPPLIER_STATE_CODE=KL`) remain strictly isolated to non-production/test contexts.

## 6. Visual Evidence (`docs/previews/phase-5e-*.png`)

- [Regular cart & checkout flow](previews/phase-5e-cart-checkout-flow.png)
- [Independent Buy Now checkout](previews/phase-5e-buy-now-checkout.png)
- [Weight-based shipping fit (`1280×720`)](previews/phase-5e-weight-based-shipping.png)
- [Coupon `PREVIEW50` applied](previews/phase-5e-coupon-applied.png)
- [Complete Muted Sage commercial summary](previews/phase-5e-commercial-summary.png)
- [Pending-payment order & cancellation request](previews/phase-5e-pending-payment-order.png)
- [Mobile checkout (`390px`)](previews/phase-5e-mobile-checkout.png)
- [Unavailable shipping slab guard](previews/phase-5e-shipping-unavailable.png)
