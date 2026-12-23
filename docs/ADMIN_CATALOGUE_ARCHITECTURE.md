# Admin catalogue architecture (Phase 8A)

## Workspace boundaries

- **`shared/admin-catalogue.ts`**: Shared product, variant, taxonomy, media, SEO, GST breakdown, and inventory contracts/validators used across `backend/`, `admin/`, and `website/`.
- **`shared/rich-text.ts`**: Shared strict allowlist HTML parser and serializer (`p`, `h2`–`h4`, `ul`, `ol`, `li`, `strong`, `b`, `em`, `i`, `u`, `br`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `a`, `img`, `blockquote`), explicitly supporting `/media/catalogue/...` and verified `/products/...` images while stripping scripts, event handlers, and inline styles.
- **`backend/src/services/admin/`**: Transactional services (`catalogue-products.ts`, `catalogue-product-validation.ts`, `catalogue-taxonomy.ts`, `catalogue-inventory.ts`, `catalogue-media.ts`) enforcing server-side RBAC, optimistic concurrency (`expectedUpdatedAt` -> `409 CONCURRENCY_CONFLICT`), slug history redirects, and `AdminAuditLog` entries.
- **`admin/src/components/catalogue/`**: Operational UI modules rendered under `(shell)/products*` and proxied cleanly via `admin/src/app/api/catalogue/[...slug]/route.ts`. No direct Prisma or MySQL access exists inside `admin/`.

## Lifecycle & safeguards

- Draft saving (`DRAFT`), store visibility (`VISIBLE`/`HIDDEN`), publication (`PUBLISHED`/`ARCHIVED`), and customer purchasing (`purchaseEnabled`) are independently controlled.
- Enabling `purchaseEnabled` enforces `PUBLISHED` + `VISIBLE` status, valid 4/6/8-digit `hsnCode` and `gstRate` (`0–100%`), positive regular price, managed positive or backorder-enabled stock, positive packaged `weightGrams`, and at least one matching active `ShippingWeightSlab`. Package dimensions are optional and must be positive when supplied.
- Products with historical orders, carts, reservations, or stock movements cannot destructively convert `SIMPLE` ↔ `VARIABLE` or delete/rename referenced SKUs; archiving is used instead.
- Featured homepage ordering respects `Product.featuredOrder` (`asc`) capped at `4` eligible featured items.
- **Preview & media boundary (Phase 8B)**: `BACKEND_MEDIA` assets attached strictly to draft/hidden/archived/deleted products or standalone unattached library uploads return `404` on public endpoints unless accompanied by an authenticated admin session or an unexpired HMAC-signed media preview grant (`?grant=`) bound to an active non-revoked preview snapshot (`AdminPreviewSnapshot.revokedAt IS NULL`), served with `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex, nofollow`.
