# Admin Review API Reference (Phase 8B)

All endpoints live under `backend/src/app/api/v1/admin/reviews/` and are exposed to the admin browser exclusively through the same-origin proxy `admin/src/app/api/reviews/[[...slug]]/route.ts` with authenticated session + MFA verification (`requireAuthenticatedAdmin`) and `Cache-Control: no-store`.

## Endpoints

### `GET /api/v1/admin/reviews`
- **Permission**: `reviews.read`
- **Query parameters**: `status` (`ALL | PENDING | APPROVED | REJECTED | HIDDEN | SPAM`), `search`, `productId`, `rating` (`1..5`), `source` (`WEBSITE | WOOCOMMERCE`), `fromDate`, `toDate`, `sort` (`newest | oldest | rating_desc | rating_asc`), `page`, `limit`, `fixturePreview` (`1` honoured outside production).
- **Response**: `{ summary, items, products, total, page, limit, totalPages }`.

### `GET /api/v1/admin/reviews/[id]`
- **Permission**: `reviews.read`
- **Response**: Full `AdminReviewDetail` including private `authorEmail`, `product`, `verifiedPurchase`, `moderationHistory`, and official `reply` (with `histories`). Returns `404` when missing.

### `POST /api/v1/admin/reviews/[id]/moderate`
- **Permission**: `reviews.moderate`
- **Origin & payload**: Enforces admin origin and `<= 16 KiB` JSON body `{ action: "APPROVE" | "REJECT" | "HIDE" | "RESTORE" | "SPAM" | "RETURN_TO_PENDING", reason?: string }`.
- **Behaviour**: Validates transition via `resolveModerationTargetStatus`, writes `ProductReview.status`, updates `publishedAt` on initial approval, inserts `ReviewModerationHistory`, writes `AdminAuditLog` (`PRODUCT_REVIEW_MODERATED`), returns updated `AdminReviewDetail` (or `422 INVALID_STATUS_TRANSITION`).

### `POST /api/v1/admin/reviews/bulk`
- **Permission**: `reviews.moderate`
- **Body**: `{ reviewIds: string[], action: "APPROVE" | "REJECT" | "HIDE" | "RESTORE" | "SPAM" | "RETURN_TO_PENDING", reason?: string }` (`1..50` items).
- **Behaviour**: Applies per-review transition validation inside a transaction (`updatedIds`, `skipped` reasons) and appends audit/history entries cleanly (`PRODUCT_REVIEW_BULK_MODERATED`).

### `POST /api/v1/admin/reviews/[id]/reply` & `PATCH /api/v1/admin/reviews/[id]/reply`
- **Permission**: `reviews.moderate`
- **`POST` body**: `{ body: string, publish?: boolean }` (validated plain text `5–2,000` chars via `validateOfficialReplyBody`, rejecting `<`/`>` HTML angle brackets).
- **`PATCH` body**: `{ visible: boolean }`.
- **Behaviour**: Enforces `"Response from RV Brothers"` official attribution, maintains `ReviewReplyHistory`, writes `AdminAuditLog` (`PRODUCT_REVIEW_REPLY_SAVED`, `PRODUCT_REVIEW_REPLY_PUBLISHED`, `PRODUCT_REVIEW_REPLY_UNPUBLISHED`), and returns refreshed `AdminReviewDetail`.
