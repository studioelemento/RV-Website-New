# Phase 11 Final Integrated Verification & Pre-Launch Checklist

Phase 11 (11A + 11B + Final Integrated Verification) completes **all planned feature development** for the RV Brothers Business Consortium platform.

## 1. Isolated 20-Migration Replay (`rvbrothers_phase11b_verify`) — PASSED

- Verified `SELECT DATABASE() = 'rvbrothers_phase11b_verify'` and `0` initial tables.
- Replayed all **20 tracked Prisma migrations** (`prisma migrate deploy`, `prisma migrate status` = up to date, `prisma migrate diff --exit-code` = `0` / `No difference detected.`).
- Schema statistics: **`109` tables**, **`108` foreign keys**, **`98` unique constraints**, **`72` `CHECK` constraints**.
- Verified idempotency & non-overwrite guarantees:
  - `policy:seed` ×2: `created: 4 -> skipped: 4`
  - `seedRbacCatalogue` ×2: `63` permission keys
  - `ensureDefaultCmsPagesSeeded` never overwrites admin-edited CMS sections
  - `ensureDefaultWebsiteSettingsSeeded` never overwrites admin-edited `WebsiteSettings` or `SeoPageMetadata`
  - `UrlRedirect` loop/chain checks and `GOOGLE_ANALYTICS` validation passed (`ISO_11AB=0`).
- Temporary schema `rvbrothers_phase11b_verify` is **intentionally retained** for owner cleanup (never dropped automatically).

## 2. Defects Found & Corrected During Final Integrated Verification

1. **Live `UrlRedirect` HTTP execution was missing**: Created `website/src/proxy.ts` (Next.js 16 proxy convention) executing active admin-managed `301`/`308` redirects dynamically (15s cache, safe system/API/preview/media bypass). Verified live `HTTP 308 /verify-phase11-old -> /about`.
2. **Staging `robots.txt` protection gap**: Extended `isSitePubliclyIndexable()` in `website/src/lib/seo.ts` to block indexing on `ALLOW_SEARCH_INDEXING=false` and `staging.*` / `dev.*` / `preview.*` / `localhost` hostnames even when `NODE_ENV=production`.
3. **Complete GA4 lifecycle event wiring**: Wired missing callers — `view_item` (`product-detail-view.tsx`), `select_item` (`product-select-tracker.tsx` + `product-card.tsx`), `view_cart` (`cart-page-view.tsx`), `begin_checkout` & `add_shipping_info` (`checkout-view.tsx`), `add_payment_info` (`order-preparation-view.tsx`) — alongside `page_view`, `add_to_cart`, `remove_from_cart`, `generate_lead`, and deduplicated server-verified `purchase`.
4. **Fixed `cart-page-view.tsx` `view_cart` field name**: Caught `cart.summary.subtotalAmount` → `cart.productSubtotal` during live `/cart` browser testing.

## 3. Shipping Configuration Scope Reconciliation (Owner Awareness)

- Confirmed verbatim across `BUSINESS_REQUIREMENTS.md` (`L64`, `L76`), `WEBSITE_POLICY_BUSINESS_REQUIREMENTS.md` (`L14`), and `SHIPPING_ARCHITECTURE.md` (`L10`):
  - **Promotional free shipping is NOT supported / NOT approved.** Shipping charges remain exclusively weight-based via `ShippingWeightSlab`, with zero free-shipping thresholds.
- No commercial policy was changed silently. If the owner wishes to introduce an optional free-shipping threshold in the future, it requires explicit approval.

## 4. Verification Matrix

| Area | Result | Evidence |
| --- | --- | --- |
| Live admin-to-public propagation (no rebuild) | PASS | Contact email/phone/WhatsApp, GSC meta token, `/about` SEO title, `noIndex` sitemap exclusion, custom `404`, HTTP `308` redirect, `robots.txt` (`FINAL_11=0`) |
| Cookie consent & network audit | PASS | `0` requests to `googletagmanager.com` / `google-analytics.com` pre-consent; accept persisted with version/expiry; withdrawal cleared `_ga` cookie with `0` subsequent requests; `/cart`, `/contact`, `/track-order` all `200` when rejected |
| Phase 10A payment safety regression | PASS (`5/5`) | `REG_SAFETY=0` (pending reuse, webhook recovery, late dismissal guard, `MERCHANT_KEY_MISMATCH`, `X-Refund-Idempotency`) |
| Persistent rate limit regression | PASS (`Checks 1 & 2`) | Atomic 5/25 burst & all 6 limiters persisted in MySQL `PersistentRateLimit` *(note: Check 3 asserted legacy `8` jobs; Phase 11A intentionally added the `9th` job `publish-scheduled-articles`)* |
| Phase 11B service suite | PASS (`5/5`) | `REG_11B=0` |
| Prisma / Catalogue / Baseline | PASS (`0`) | `20` migrations, zero diff, `4` products `purchaseEnabled: false`, `78` WooCommerce approved reviews, `1` pending review, `3` enquiries untouched |
| `npm audit --audit-level=low` | **2 high (transitive)** | `mysql2 <=3.24.6` (`GHSA-f763-mv98-7rv9`) inside `prisma` CLI dev/tooling (`>=6.20.0-dev.1`). Runtime DB adapter uses `@prisma/adapter-mariadb` / `mariadb`. Automatic fix would downgrade Prisma to `6.19.3` (breaking change) — deferred for Phase 12A review. |

## 5. Remaining Owner / Phase 12A / 12B Pre-Launch Actions

- [ ] **Optional GA4 server-side refund analytics**: Requires optional `GA4_API_SECRET` credential if enabled in future.
- [ ] **Transitive `mysql2` advisory**: Track upstream Prisma 7.x patch in Phase 12A rather than forcing a breaking Prisma 6 downgrade.
- [ ] **Hostinger Cloud Startup & MariaDB compatibility verification** (`https://rvbrothers.in`, `https://admin.rvbrothers.in`, `https://api.rvbrothers.in`).
- [ ] **Persistent media storage** path (`MEDIA_STORAGE_DIR`) outside build output.
- [ ] **Legal policy approval & effective dates** (Privacy, Terms, Shipping, Return/Refund) + designated Grievance Officer & legal entity details.
- [ ] **Commercial SKU activation** (HSN, GST, weight, stock, shipping slabs) before enabling `purchaseEnabled = true`.
- [ ] **Real external provider verification**: Razorpay Test/Live keys + webhooks, SMTP delivery, Cloudflare Turnstile `siteverify`, optional GSC DNS TXT / meta verification, optional GA4 Measurement ID.
- [ ] **Clean up temporary DBs** when ready (`rvbrothers_phase9b_verify`, `rvbrothers_phase10b_verify`, `rvbrothers_phase11b_verify`).

## Required Production Environment Variable Names

- **Backend**: `DATABASE_URL`, `ADMIN_URL`, `WEBSITE_URL`, `BACKEND_PUBLIC_URL`, `API_BASE_URL`, `MEDIA_STORAGE_DIR`, `INTEGRATION_ENCRYPTION_KEY`, `INTEGRATION_ENCRYPTION_KEY_PREVIOUS` (optional), `ENABLE_ADMIN_PREVIEW`, `ENABLE_SITE_PREVIEW` (`false`/unset in prod).
- **Website**: `API_BASE_URL`, `WEBSITE_URL`, `ADMIN_URL`, `ALLOW_SEARCH_INDEXING` (set `false` on staging), `NODE_ENV=production`.
- **Admin**: `API_BASE_URL`, `ADMIN_URL`, `WEBSITE_URL`, `NODE_ENV=production`.

## Status

**Phase 11 integrated verification complete. All planned feature development is awaiting final owner approval.**
