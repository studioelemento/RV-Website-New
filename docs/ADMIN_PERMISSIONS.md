# Admin role-based access control & permissions

## RBAC database model

Authorization inside the administration backend is enforced dynamically against MySQL tables owned by `backend/prisma/schema.prisma`:

- **`AdminRole`**: Named roles (`key`, `name`, `description`, `isSystem`).
- **`AdminPermission`**: Canonical permission catalogue (`key`, `module`, `action`, `description`).
- **`AdminRolePermission`**: Many-to-many join between roles and permissions.
- **`AdminUserRole`**: Many-to-many assignment of roles to administrator accounts (`assignedById` audit metadata).

Client-supplied role names, permission arrays, and session state are never trusted; `requireAuthenticatedAdmin(request, requiredPermission)` validates the session server-side, resolves all active roles and permissions from MySQL via `loadAdminProfile`, and enforces `hasAdminPermission(state.admin, requiredPermission)`.

## Permission catalogue (`63` keys in `shared/admin.ts`)

| Module | Permission Keys |
| --- | --- |
| Dashboard | `dashboard.read` |
| Orders | `orders.read`, `orders.customer_pii`, `orders.update`, `orders.cancel`, `orders.returns`, `orders.refund`, `orders.refund.approve` |
| Products & SKUs | `products.read`, `products.create`, `products.update`, `products.publish`, `variants.read`, `variants.manage` |
| Categories & Brands | `categories.read`, `categories.manage`, `brands.read`, `brands.manage` |
| Inventory | `inventory.read`, `inventory.adjust` |
| Customers & Reviews | `customers.read`, `customers.pii`, `customers.consent`, `reviews.read`, `reviews.moderate` |
| Invoices & Credit Notes | `invoices.read`, `invoices.issue` |
| Coupons & Enquiries | `coupons.read`, `coupons.manage`, `enquiries.read`, `enquiries.manage` |
| Insights & Corporate | `articles.read`, `articles.create`, `articles.update`, `articles.publish`, `corporate.read`, `corporate.update` |
| Media & Policies | `media.read`, `media.manage`, `policies.read`, `policies.create`, `policies.update`, `policies.publish` |
| SEO & Reports | `seo.read`, `seo.configure`, `reports.read`, `reports.export` |
| Shipping, Tax & Payments | `shipping.read`, `shipping.configure`, `tax.read`, `tax.configure`, `payments.read`, `payments.configure` |
| Admin, Roles & Audit | `admin_accounts.read`, `admin_accounts.manage`, `roles.read`, `roles.manage`, `audit_logs.read` |
| Integrations | `integrations.read`, `integrations.manage` |
| Notifications & Scheduled Tasks | `notifications.read`, `notifications.manage`, `scheduled_tasks.read` |

## `SUPER_ADMIN` role & final-account safeguards

- `seedRbacCatalogue` idempotently ensures all `50` permission keys exist and remain granted to `SUPER_ADMIN` (`isSystem: true`).
- Protected account administration actions (`updateAdminAccountStatus`, `assignAdminAccountRoles`) enforce `countOtherActiveSuperAdmins`:
  - The sole remaining `ACTIVE` `SUPER_ADMIN` **cannot** be suspended, locked, deactivated (`CANNOT_DISABLE_FINAL_SUPER_ADMIN`), or stripped of the `SUPER_ADMIN` role (`CANNOT_REMOVE_FINAL_SUPER_ADMIN`).
- Requests lacking the required permission return HTTP `403 FORBIDDEN` and record an `ADMIN_PERMISSION_DENIED` entry in `AdminAuditLog`.

## Phase 7B UI & route permission enforcement

- Client-side navigation filtering (`filterAdminNavigationForProfile` in `admin/src/lib/navigation.ts`) hides modules and parent groups inaccessible to the signed-in administrator without inventing additional permission keys beyond the `50`-key Phase 7A catalogue.
- Menu visibility never replaces server-side authorization: every `(shell)/` route invokes `checkAdminRoutePermission` on the server (`admin/src/lib/admin-auth-guard.ts`), returning `<AdminAccessDeniedPanel />` (with masked `Access Restricted` breadcrumbs and zero restricted module metadata exposed) when a direct URL is opened without permission. See [Admin navigation architecture](ADMIN_NAVIGATION_ARCHITECTURE.md).
- Phase 7C dashboard analytics (`GET /api/v1/admin/dashboard`) enforces `dashboard.read` at the route boundary and filters every individual dashboard section server-side (`reports.read`, `orders.read`, `orders.cancel`, `customers.read`, `enquiries.read`, `reviews.read`, `inventory.read`, `products.read`, `articles.read`), returning `null` for unauthorized sections rather than exposing restricted summary counts or financial totals. See [Admin analytics API](ADMIN_ANALYTICS_API.md).
- Phase 8A catalogue endpoints (`/api/v1/admin/catalogue/*`) enforce existing keys cleanly without adding unapproved permissions: `products.read`/`create`/`update`/`publish`, `variants.read`/`manage`, `categories.read`/`manage`, `brands.read`/`manage`, `inventory.read`/`adjust`, `media.read`/`manage`, `tax.configure`, and `seo.configure`. Granular mutations inside `saveAdminProduct` verify sub-permissions when publication status, HSN/GST, or `purchaseEnabled` change. See [Admin catalogue API](ADMIN_CATALOGUE_API.md).
- Phase 8B endpoints (`/api/v1/admin/reviews/*`, `/api/v1/admin/coupons/*`) enforce existing keys `reviews.read` / `reviews.moderate` and `coupons.read` / `coupons.manage`, preserving private reviewer emails strictly for authorized `reviews.read` calls while keeping audit trails free of raw sensitive fields. See [Admin review API](ADMIN_REVIEW_API.md) and [Admin coupon API](ADMIN_COUPON_API.md).
- Phase 9B adds 5 granular keys (`customers.pii`, `customers.consent`, `invoices.read`, `invoices.issue`, `reports.export`, bringing total to `58` keys granted exclusively to `SUPER_ADMIN` by `seedRbacCatalogue`). See [Admin customer API](ADMIN_CUSTOMER_API.md), [Invoice architecture](INVOICE_ARCHITECTURE.md), and [Admin reports architecture](ADMIN_REPORTS_ARCHITECTURE.md).
- Phase 10A Supplementary adds 2 granular keys (`integrations.read`, `integrations.manage`, bringing total to `60` keys granted exclusively to `SUPER_ADMIN` by `seedRbacCatalogue`). See [Centralised integrations](CENTRALISED_INTEGRATIONS.md).
- Phase 10B adds 3 granular keys (`notifications.read`, `notifications.manage`, `scheduled_tasks.read`, bringing total to `63` keys granted exclusively to `SUPER_ADMIN` by `seedRbacCatalogue`). See [Phase 10B verification](PHASE_10B_VERIFICATION.md).
- Phase 11A reuses the existing `63`-key catalogue with zero new permission keys: `corporate.read`/`corporate.update` (`/website/homepage`, `/website/corporate-pages`, `/api/v1/admin/cms/pages*`), `articles.read`/`articles.update`/`articles.publish` (`/website/insights`, `/api/v1/admin/articles`), `media.read`/`media.manage` (`/website/media`, `/api/v1/admin/cms/media`), `policies.read`/`policies.update`/`policies.publish` (`/website/policies`, `/api/v1/admin/policies`), and `enquiries.read`/`enquiries.manage` (`/enquiries`, `/api/v1/admin/enquiries*`). See [Website CMS architecture](WEBSITE_CMS_ARCHITECTURE.md).
- Phase 11B also reuses the existing `63`-key catalogue with zero new permission keys: `corporate.read`/`corporate.update` (`/settings/general`, `/api/v1/admin/settings/website`), `seo.read`/`seo.configure` (`/website/seo`, `/api/v1/admin/seo/{pages,redirects}`), and `integrations.read`/`integrations.manage` (`/settings/integrations`, `/api/v1/admin/integrations/google-analytics`). See [Website settings architecture](WEBSITE_SETTINGS_ARCHITECTURE.md).
