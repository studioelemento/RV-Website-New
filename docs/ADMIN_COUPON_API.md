# Admin Coupon API Reference (Phase 8B)

All endpoints live under `backend/src/app/api/v1/admin/coupons/` and are relayed through `admin/src/app/api/coupons/[[...slug]]/route.ts` with authenticated session + MFA enforcement (`requireAuthenticatedAdmin`) and `Cache-Control: no-store`.

## Endpoints

### `GET /api/v1/admin/coupons`
- **Permission**: `coupons.read`
- **Query parameters**: `status` (`ALL | ACTIVE | SCHEDULED | EXPIRED | USAGE_LIMIT_REACHED | INACTIVE | DRAFT | ARCHIVED`), `discountType` (`ALL | FIXED | PERCENTAGE`), `search`, `validFrom`, `validTo`, `sort` (`newest | code_asc | code_desc | usage_desc | ends_asc`), `page`, `limit`, `fixturePreview` (`1` honoured in development only).
- **Response**: `{ summary, items, products, categories, total, page, limit, totalPages }`.

### `POST /api/v1/admin/coupons`
- **Permission**: `coupons.manage`
- **Body**: `{ code, description, discountType, discountValue, maxDiscountInr, minPurchaseInr, scope, productIds, categoryIds, startsAt, endsAt, usageLimit, perCustomerUsageLimit, isDraft, isActive }`.
- **Responses**: `201` created `AdminCouponItem`, `409 COUPON_CODE_EXISTS` on duplicate normalized code, `422` on schema/business-rule validation error.

### `GET /api/v1/admin/coupons/[id]`
- **Permission**: `coupons.read`
- **Response**: Usage report & redemption details (`CouponRedemption` records, `completedCount`, `appliedCount`, `redeemedCount`, `releasedCount`, `confirmedDiscountTotalInr`, `activeHoldDiscountTotalInr`) alongside coupon metadata.

### `PATCH /api/v1/admin/coupons/[id]`
- **Permission**: `coupons.manage`
- **Body**: Same validated fields plus `expectedUpdatedAt`.
- **Responses**: `200` updated coupon, `409 CONCURRENCY_CONFLICT` if stale, `409 COUPON_CODE_LOCKED` if renaming a code with existing redemptions, `409 COUPON_ARCHIVED` if archived without explicit restore.

### `POST /api/v1/admin/coupons/[id]/status`
- **Permission**: `coupons.manage`
- **Body**: `{ action: "ACTIVATE" | "DEACTIVATE" | "ARCHIVE" | "RESTORE", expectedUpdatedAt? }`.
- **Behaviour**: Updates `isActive`, `isDraft`, and `archivedAt`, records `COUPON_ACTIVATED`, `COUPON_DEACTIVATED`, `COUPON_ARCHIVED`, or `COUPON_RESTORED`, and never mutates historical `Order` or `CouponRedemption` records.

### `POST /api/v1/admin/coupons/[id]/duplicate`
- **Permission**: `coupons.manage`
- **Behaviour**: Clones discount/scope settings into an inactive non-fixture coupon with suffix `-COPY` (or `-COPY-N`), zeroed `usedCount`, and `COUPON_DUPLICATED` audit log.
