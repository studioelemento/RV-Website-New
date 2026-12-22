# Admin navigation architecture

## Shared authenticated shell (`(shell)`)

All protected administration routes reside under `admin/src/app/(shell)/` sharing a single Server Component layout ([layout.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/app/(shell)/layout.tsx)):

- Enforces `requireAdminShellSession()` (`adminFeaturesEnabled()`, valid backend-validated `AdminSession`, `status === "ACTIVE"`, and completed mandatory `mfaEnabled === true`).
- Missing sessions redirect to `/login`; stale/revoked `rvb_admin_session` cookies redirect to `/session-expired`.
- Public authentication screens (`/login`, `/mfa/enrol`, `/mfa/verify`, `/forgot-password`, `/reset-password`, `/activate`, `/access-denied`, `/session-expired`) remain outside `(shell)/`.
- Reads the plain non-secret `rvb_admin_sidebar` UI cookie (`"collapsed"` vs `"expanded"`) server-side from `@/lib/navigation` (outside `"use client"` boundaries so SSR matches client hydration cleanly with zero flash or mismatch).

## Typed module & permission mapping (`admin/src/lib/navigation.ts`)

| Group | Item | Route | Children & Required Phase 7A Permission Keys |
| --- | --- | --- | --- |
| `WORKSPACE` | Dashboard | `/dashboard` | `dashboard.read` |
| `COMMERCE` | Orders | `/orders` | **All Orders** (`/orders`, `orders.read`), **Cancellation Requests** (`/orders/cancellations`, `orders.cancel`), **Returns & Refunds** (`/orders/returns`, `orders.refund`) |
| `COMMERCE` | Products | `/products` | **All Products** (`/products`, `products.read`), **Categories** (`/products/categories`, `categories.read`), **Brands** (`/products/brands`, `brands.read`), **Attributes** (`/products/attributes`, `variants.read`), **Inventory** (`/products/inventory`, `inventory.read`) |
| `COMMERCE` | Customers | `/customers` | `customers.read` |
| `COMMERCE` | Reviews | `/reviews` | `reviews.read` |
| `COMMERCE` | Coupons | `/coupons` | `coupons.read` |
| `BUSINESS & WEBSITE` | Enquiries | `/enquiries` | `enquiries.read` |
| `BUSINESS & WEBSITE` | Website | `/website/homepage` | **Homepage** (`/website/homepage`, `corporate.read`), **Corporate Pages** (`/website/corporate-pages`, `corporate.read`), **Insights** (`/website/insights`, `articles.read`), **Media Library** (`/website/media`, `media.read`), **Website Policies** (`/website/policies`, `policies.read`), **SEO Settings** (`/website/seo`, `seo.read`) |
| `BUSINESS & WEBSITE` | Reports | `/reports` | `reports.read` |
| `SYSTEM` | Settings | `/settings/general` | **General Settings** (`/settings/general`, `corporate.read`), **Shipping** (`/settings/shipping`, `shipping.read`), **Taxes** (`/settings/taxes`, `tax.read`), **Payments** (`/settings/payments`, `payments.read`), **Notifications** (`/settings/notifications`, `orders.update` or `enquiries.manage`) |
| `SYSTEM` | Administration | `/administration/administrators` | **Administrators** (`/administration/administrators`, `admin_accounts.read`), **Roles & Permissions** (`/administration/roles`, `roles.read`), **Audit Logs** (`/administration/audit-logs`, `audit_logs.read`), **Security** (`/administration/security`, `admin_accounts.read` or `audit_logs.read`) |

## Responsive & permission behaviour

- **Desktop (`>= 64rem` / `1024px`)**: `240px` expanded Midnight Navy sidebar collapsing smoothly to `72px` icon-only rail with keyboard/hover `<AdminTooltip />` labels, independently scrollable navigation (`5px` scrollbar without arrows), reduced-motion compliance, and persistent `rvb_admin_sidebar` cookie preference.
- **Mobile & Tablet (`< 64rem`)**: Off-canvas Midnight Navy drawer (`<aside role="dialog">`), dark backdrop dismissal, `Escape` dismissal, focus trapping, focus restoration to the hamburger toggle button, body scroll locking, and automatic close on link navigation.
- **Top Bar & Account Menu**: Sticky white header (`60px`) showing a single responsive sidebar/drawer toggle, permission-aware `AdminBreadcrumbs` (masking unpermitted URLs as `Access Restricted`), and account dropdown (`My Account`, `Security & Audit` when permitted, and `Sign Out`). Fictional notification badges and non-functional search controls are omitted cleanly (future search/notification designs remain reserved for Phase 7C/Phase 10).
- **Direct URL Enforcement**: Every protected route calls `checkAdminRoutePermission(...)` on the server; unauthorised direct URL visits render `<AdminAccessDeniedPanel />` (`Permission Required (HTTP 403)`) without leaking restricted module metadata.
