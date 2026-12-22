# Admin review management architecture (Phase 8B)

## Overview

Admin Product Review Management runs under `(shell)/reviews` (`admin/src/components/reviews/reviews-management-view.tsx` and `review-detail-panel.tsx`) backed by `backend/src/services/admin/reviews.ts`, `shared/admin-reviews.ts`, and `/api/v1/admin/reviews/*` relayed via `/api/reviews/*`.

## Listing, Filtering & Summary Counts

- **Summary counters**: Total reviews, Pending queue, and Approved (published) reviews (`GET /api/v1/admin/reviews`).
- **Status tabs**: `ALL`, `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`, `SPAM`.
- **Filters & server sorting**: Full-text search (reviewer name, email, title, review body, product name/slug), Product filter (`productId`), Star Rating (`1–5`), Source (`WEBSITE` / `WOOCOMMERCE`), inclusive submission date range (`fromDate` / `toDate`), sorting (`newest`, `oldest`, `rating_desc`, `rating_asc`), and server pagination (`page`, `limit`).

## Controlled Moderation Lifecycle (`shared/admin-reviews.ts`)

`resolveModerationTargetStatus` enforces server-side state transitions via `ALLOWED_REVIEW_MODERATION_ACTIONS`:

| Current Status | Allowed Actions |
| --- | --- |
| `PENDING` | `APPROVE` -> `APPROVED`, `REJECT` -> `REJECTED`, `SPAM` -> `SPAM` |
| `APPROVED` | `HIDE` -> `HIDDEN`, `RETURN_TO_PENDING` -> `PENDING`, `SPAM` -> `SPAM` |
| `REJECTED` | `APPROVE` -> `APPROVED`, `RETURN_TO_PENDING` -> `PENDING`, `SPAM` -> `SPAM` |
| `HIDDEN` | `RESTORE` -> `APPROVED`, `REJECT` -> `REJECTED`, `RETURN_TO_PENDING` -> `PENDING`, `SPAM` -> `SPAM` |
| `SPAM` | `RETURN_TO_PENDING` -> `PENDING`, `APPROVE` -> `APPROVED`, `REJECT` -> `REJECTED` |

- Negative 1-star and 2-star reviews are permitted and never auto-rejected.
- Original customer rating, title, and body remain immutable across moderation and replies.
- Single and bulk moderation (`POST /api/v1/admin/reviews/[id]/moderate`, `POST /api/v1/admin/reviews/bulk`) execute transactionally (`ReadCommitted`), append immutable `ReviewModerationHistory` rows (`fromStatus`, `toStatus`, `reason`, `actorAdminId`, `actorEmail`), and write `AdminAuditLog` entries (`PRODUCT_REVIEW_MODERATED`, `PRODUCT_REVIEW_BULK_MODERATED`).
- Public counts, rating distributions, and `/shop/[slug]` reviews dynamically read only `status = APPROVED` rows (`publishedAt` recorded on first approval).

## Privacy, Verification Evidence & Compliance Review

- Private reviewer email (`authorEmail`), moderation notes, and internal history are returned only to authenticated administrators with `reviews.read`. Public APIs (`public-response.ts`) never return `authorEmail`, moderator identities, or moderation notes.
- Purchase verification inspects genuine non-fixture `Order` records in `PAID` or `PARTIALLY_REFUNDED` status matching the reviewer email and product. When `verifiedPurchase` is `false`, the public API omits `verifiedPurchase` completely rather than fabricating `Verified Purchase` badges.
- Migrated WooCommerce testimonials containing health/therapeutic statements can be hidden (`HIDE`) with compliance review reasons while preserving historical records and `ReviewModerationHistory`.

## Official Company Replies (`Response from RV Brothers`)

- Public replies always attribute `authorLabel = "Response from RV Brothers"` (`OFFICIAL_REVIEW_REPLY_AUTHOR`), never administrator names or email addresses.
- Plain-text reply content (`5–2,000` chars) is validated via `validateOfficialReplyBody` (HTML tags and angle brackets rejected).
- Replies support `POST` (`{ body, publish }`) and `PATCH` (`{ visible }`) on `/api/v1/admin/reviews/[id]/reply`, recording `createdByAdminId`/`createdByEmail`, `updatedByAdminId`/`updatedByEmail`, `publishedAt`, `unpublishedAt`, `AdminAuditLog` events (`PRODUCT_REVIEW_REPLY_SAVED`, `PRODUCT_REVIEW_REPLY_PUBLISHED`, `PRODUCT_REVIEW_REPLY_UNPUBLISHED`), and immutable `ReviewReplyHistory` snapshots (`CREATED`, `CREATED_AND_PUBLISHED`, `EDITED`, `EDITED_AND_PUBLISHED`, `PUBLISHED`, `UNPUBLISHED`).
- Replies target `APPROVED` reviews; if a reply is saved while hidden/pending, only visible (`isVisible = true`) replies on `APPROVED` reviews appear publicly on `/shop/[slug]`.
