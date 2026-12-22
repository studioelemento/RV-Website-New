# Admin coupon management architecture (Phase 8B)

## Overview

Admin Coupon Management runs under `(shell)/coupons` (`admin/src/components/coupons/coupons-management-view.tsx`, `coupon-editor-modal.tsx`, `coupon-usage-panel.tsx`) backed by `backend/src/services/admin/coupons.ts`, `shared/admin-coupons.ts`, `backend/src/services/commercial/coupons.ts`, and `/api/v1/admin/coupons/*`.

## Derived Effective Status & Lifecycle (`deriveEffectiveCouponStatus`)

Coupon records track persistent flags (`isActive`, `isDraft`, `startsAt`, `endsAt`, `usageLimit`, `usedCount`, `archivedAt`) and resolve display status dynamically:

- `ARCHIVED`: `archivedAt !== null` (permanently deactivated; omitted from checkout validation while preserving historical `Order` and `CouponRedemption` joins).
- `DRAFT`: Saved incomplete/staged configuration (`isDraft = true`, `isActive = false`), rejected at checkout.
- `INACTIVE`: Deactivated (`isActive = false`, `isDraft = false`), rejected at checkout.
- `SCHEDULED`: Active with `startsAt > now`.
- `EXPIRED`: Active with `endsAt !== null && endsAt <= now`.
- `USAGE_LIMIT_REACHED`: Active with `usageLimit !== null && usedCount >= usageLimit`.
- `ACTIVE`: Active within configured schedule and remaining global quota.

## Coupon Configuration Rules (`validateCouponSavePayload`)

- **Code**: Trimmed, uppercased, uniqueness-enforced (`[A-Z0-9_-]`, `3–40` chars). Existing codes linked to `CouponRedemption` rows are locked (`COUPON_CODE_LOCKED` on attempted rename) to preserve financial order snapshots.
- **Discount Types**: `FIXED` (INR, `> 0`) or `PERCENTAGE` (`> 0` and `<= 100` with optional `maxDiscountInr > 0`). Discounts apply strictly to eligible product subtotals (`lineGrossPaise`) and never reduce or replace weight-based `ShippingWeightSlab` charges or free-shipping thresholds.
- **Minimum Purchase**: Optional `minPurchaseInr >= 0` (checked against eligible product subtotal using exact integer paise).
- **Applicability Scope**:
  - `ALL`: Applies to all non-fixture sellable items.
  - `SELECTED_PRODUCTS`: Linked through `CouponProduct` (`productIds`).
  - `SELECTED_CATEGORIES`: Linked through `CouponCategory` (`categoryIds`).
- **Schedule & Limits**: Optional `startsAt` / `endsAt` (`endsAt > startsAt`), optional global `usageLimit >= 1`, and optional `perCustomerUsageLimit >= 1` (enforced across non-released guest `APPLIED` and `REDEEMED` holds using normalized email/mobile identity).
- **Optimistic Concurrency & Duplication**: Updates require matching `expectedUpdatedAt` (`409 CONCURRENCY_CONFLICT`). Duplicating a coupon (`POST /api/v1/admin/coupons/[couponId]/duplicate`) generates a unique copy code (`-COPY`, `-COPY-2`, ...) in inactive non-fixture state (`isActive = false`, `isDraft = false`, `usedCount = 0`).

## Audit & Security Hygiene

- All coupon writes (`COUPON_CREATED`, `COUPON_UPDATED`, `COUPON_ACTIVATED`, `COUPON_DEACTIVATED`, `COUPON_ARCHIVED`, `COUPON_RESTORED`, `COUPON_DUPLICATED`) record `AdminAuditLog` metadata using key `couponCode` (never `code`, avoiding secret-key redaction in `audit.ts`).
- Isolated preview fixtures (`isPreviewFixture = true`, e.g., `PREVIEW50`, `PREVIEW10`) are filtered out of genuine admin coupon summaries by default (visible in development only via `?fixturePreview=1`).
