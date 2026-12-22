# Admin catalogue APIs (Phase 8A)

All `/api/v1/admin/catalogue/*` backend endpoints require `guardAdminRequest`, valid authenticated MFA `AdminSession`, `Origin` verification on mutations, per-endpoint RBAC checks, and `Cache-Control: no-store`. Same-origin relays inside `admin/` run via [route.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/app/api/catalogue/%5B...slug%5D/route.ts).

## Products

| Method & Path | Permission | Behaviour |
| --- | --- | --- |
| `GET /api/v1/admin/catalogue/products` | `products.read` | Server-driven search (`name`, `slug`, `sku`), brand/category/type/publication/purchase/stock filters, sorting, pagination (`1–50`), and compact stats. Excludes `preview-fixture-catalogue` unless `fixturePreview=1` in non-production. |
| `POST /api/v1/admin/catalogue/products` | `products.create` | Creates draft or published product with structured tab/field validation (`422` issues array). |
| `GET /api/v1/admin/catalogue/products/[id]` | `products.read` | Full editor DTO including active checkout reservations and commercial `purchaseReadiness` checklist. |
| `PATCH /api/v1/admin/catalogue/products/[id]` | `products.update` (+ sub-perms) | Transactional update enforcing `expectedUpdatedAt` concurrency (`409`), `products.publish` for publication changes, `tax.configure` for HSN/GST/`purchaseEnabled`, and `ProductSlugHistory` on published slug renames. |
| `POST /api/v1/admin/catalogue/products/[id]/duplicate` | `products.create` | Clones product as `DRAFT` / `HIDDEN` / `purchaseEnabled: false` with `-COPY` draft SKUs and zero copied stock/reviews/orders/history. |
| `POST /api/v1/admin/catalogue/products/[id]/status` | `products.publish` | Archives (`HIDDEN`, `purchaseEnabled: false`, unfeatured) or restores to `DRAFT`. |
| `POST /api/v1/admin/catalogue/products/bulk` | `products.update` / `products.publish` | Safe per-record `archive`, `restore`, `feature`, `unfeature` bulk actions only (no unrestricted bulk pricing/stock/purchase changes). |
| `POST /api/v1/admin/catalogue/products/preview` | `products.read` | Stores short-lived (`10` min) `AdminPreviewSnapshot` keyed by hashed 256-bit capability token for `/shop/preview/[token]`. |

## Taxonomy, Attributes, Media & Inventory

- **Categories**: `GET/POST /api/v1/admin/catalogue/categories`, `PATCH /api/v1/admin/catalogue/categories/[id]` (`categories.read` / `categories.manage`; prevents parent hierarchy cycles, protects `fmcg`, supports safe archive with optional `reassignToCategoryId`).
- **Brands**: `GET/POST /api/v1/admin/catalogue/brands`, `PATCH /api/v1/admin/catalogue/brands/[id]` (`brands.read` / `brands.manage`; prevents archiving brands referenced by published products).
- **Attributes**: `GET/POST /api/v1/admin/catalogue/attributes`, `PATCH /api/v1/admin/catalogue/attributes/[id]` (`variants.read` / `variants.manage`; blocks removing/renaming option values referenced by existing `VariantAttributeValue` rows).
- **Media**: `GET/POST /api/v1/admin/catalogue/media`, `DELETE /api/v1/admin/catalogue/media/[id]` (`media.read` / `media.manage`; multipart image validation, SHA-256 deduplication, archives rather than deleting referenced assets), plus read-only binary endpoint `GET /api/v1/media/catalogue/[key]`.
- **Inventory**: `GET /api/v1/admin/catalogue/inventory`, `POST /api/v1/admin/catalogue/inventory/adjust`, `GET /api/v1/admin/catalogue/inventory/movements` (`inventory.read` / `inventory.adjust`; row-locked `FOR UPDATE` transactional adjustments respecting active reservations).
