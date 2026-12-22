# Phase 12A — Final Testing, Security Review & Deployment Readiness Verification

Date: `2026-12-22`
Agent: Google Antigravity
Scope: **Phase 12A only** (final verification, security hardening, Hostinger Cloud Startup & MariaDB compatibility prep, and developer deployment runbook). **No production deployment performed.** Actual deployment (**Phase 12B**) is reserved for the owner's developer.

## 1. Summary of Changes Made in Phase 12A

| File | Change |
| --- | --- |
| [website/next.config.ts](../website/next.config.ts) | Added baseline security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`) across `/:path((?!cms-preview(?:/|$)).*)`; preserved `/cms-preview/:path*` `CSP frame-ancestors 'self' <ADMIN_URL>`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Cache-Control: no-store, max-age=0`, `nosniff`, and `strict-origin-when-cross-origin`. |
| [admin/next.config.ts](../admin/next.config.ts) | Added `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy`, and `X-Robots-Tag: noindex, nofollow, noarchive` on `/:path*`. |
| [backend/next.config.ts](../backend/next.config.ts) | Added `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex, nofollow, noarchive` on `/:path*`. |
| [backend/src/config/database.ts](../backend/src/config/database.ts) | Accepted both `mysql:` and `mariadb:` URL protocols for runtime connections; bumped `connectTimeout` / `acquireTimeout` from `2000/3000` ms to `5000/5000` ms for cloud MariaDB TLS handshakes. |
| [docs/HOSTINGER_CRON_CONFIGURATION.md](HOSTINGER_CRON_CONFIGURATION.md) | Updated stale migration/job counts from `18`/`8` to **`20` tracked migrations** and **all `9` Hostinger Cron jobs** (including `publish-scheduled-articles`). |
| [docs/HOSTINGER_DEPLOYMENT_RUNBOOK.md](HOSTINGER_DEPLOYMENT_RUNBOOK.md) | Created complete Phase 12B developer deployment runbook covering topology (`rvbrothers.in`, `admin.rvbrothers.in`, `api.rvbrothers.in`), env var inventory (names only), migrations, bootstrap seeds, all 9 Cron jobs, smoke-test checklist, rollback plan, and optional local temporary DB cleanup SQL. |

## 2. Verification Results

### A. Static Builds, Types & Lint (`task-7252`)

- `npm run typecheck` (`website`, `backend`, `admin`): **`PASS` (`exit 0`)**
- `npm run lint` (`website`, `backend`, `admin`): **`PASS` (`exit 0`)**
- `npm run build` (`website`, `backend`, `admin`, Next.js `16.5.1` Turbopack): **`PASS` (`exit 0`)**
  - **Minor non-blocking build warnings** (`3` Turbopack dynamic filesystem tracing notices in `backend`):
    - `backend/src/services/admin/invoices-pdf.ts:71,73` (optional PNG logo embedding)
    - `backend/src/services/storage/media-storage.ts:65` (`safeResolveStoragePath` reading `MEDIA_STORAGE_DIR`)
  - No runtime impact; noted so the deployment developer knows these warnings are expected.

### B. Cross-Phase Regression Suites (`task-7232` — `R1=0 R2=0 R3=0 R4=0`)

- `verify-phase10a-safety.ts`: **`5/5 PASS`** (dynamic DB readiness, duplicate-click `PENDING` order reuse, webhook interruption recovery, late dismissal/failure capture guard, `MERCHANT_KEY_MISMATCH` fail-closed + `X-Refund-Idempotency`).
- `verify-phase10-final-ratelimit-and-lifecycle.ts`: **`4/4 PASS`** (atomic concurrency `5/25`, all 6 migrated limiters on `PersistentRateLimit`, all **9** Hostinger Cron jobs `SUCCEEDED` after updating assertion to include `publish-scheduled-articles`, `ORDER_CONFIRMED` enqueued exactly once + tracking link access).
- `verify-phase11a-services.ts`: **`5/5 PASS`** (CMS seeding/idempotency/draft isolation/409 concurrency/preview/publish/restore, Media Library SVG block/magic bytes/SHA-256/409 lock, Articles XSS/slug/revisions/Cron, Policies lock, Enquiries legalHold/OWASP CSV).
- `verify-phase11b-services.ts`: **`5/5 PASS`** (seeded `WebsiteSettings` + 12 `SeoPageMetadata` rows, GSC/Maps sanitization, dynamic page metadata, redirect loop/chain/open-redirect prevention, GA4 privacy/route exclusion).

### C. Database, Prisma & Genuine Baseline Integrity

- `npm --workspace backend run prisma:validate`: **`PASS`** (schema valid)
- `npm --workspace backend run prisma:status`: **`PASS`** (`20 migrations found in prisma/migrations`, `Database schema is up to date!`)
- `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`: **`PASS` (`No difference detected.`)**
- `npm --workspace backend run catalogue:verify`: **`PASS`**
- `phase4e-baseline.ts` (`rvbrothers`, MySQL `8.0.46`): **`PASS` (`exit 0`)**
  - `4` genuine products (all `purchaseEnabled: false`), `4` SKUs (`GB-NUTMX`, `GB-VGVT`, `HRC-OIL`, `MIC-GIN10G_PK10`), `3` brands (`greenbae`, `hairoca`, `micae`), `1` category (`fmcg`), `78` WooCommerce approved reviews (`18` / `11` / `47` / `2`), `1` pending website review (`micae-ginger-can`), `3` business enquiries.
  - All genuine commercial tax/weight/stock fields remain `null` and unfabricated.
- Temporary isolated replay databases intentionally retained (`rvbrothers_phase9b_verify`, `rvbrothers_phase10b_verify`, `rvbrothers_phase11b_verify`); manual cleanup SQL provided in [HOSTINGER_DEPLOYMENT_RUNBOOK.md](HOSTINGER_DEPLOYMENT_RUNBOOK.md).

### D. Static Security & MariaDB Compatibility Audits

- **MariaDB SQL compatibility** across all `20` `backend/prisma/migrations/*/migration.sql` files: **`0` MySQL-8-only constructs** (`utf8mb4_0900`, `JSON_TABLE`, `ALGORITHM=INSTANT`, `EVENT`, `TRIGGER`, `PROCEDURE`, `FUNCTION`, `REGEXP_LIKE`, `INVISIBLE`, `SRID`). All `72` `CHECK` constraints are MariaDB-compatible.
- **Dangerous pattern scan** (`task-7219`): **`0` occurrences** of `eval(`, `new Function(`, `child_process`, `sql.raw`, `$queryRawUnsafe`, or `$executeRawUnsafe` in application source. All `5` `dangerouslySetInnerHTML` usages render sanitized HTML previews or escaped JSON-LD (`replace(/</g, "\\u003c")`).
- **`.gitignore` check**: Excludes `.env`, `.env.*` (retains `!.env.example`), `.next/`, `node_modules/`, `.media-storage/`, `backend/.media-storage/`, and `backend/src/generated/`. Note: the workspace root is not currently initialized with `.git`.
- **Dependency advisory disclosure (`npm audit`)**: `mysql2 <=3.24.6` (`GHSA-f763-mv98-7rv9`) appears solely as a transitive dependency of the CLI/dev tool `prisma@7.10.1` (`@rv-brothers/backend -> prisma@7.10.1 -> mysql2@3.24.4`). Runtime database queries use `@prisma/adapter-mariadb`, not `mysql2`. Do **not** run `npm audit fix --force` (would downgrade Prisma to `6.19.3`).

### E. Live HTTP Security Header Verification (`task-7288`)

| Endpoint | HTTP | Verified Headers (`X-Powered-By` absent on all) |
| --- | --- | --- |
| `http://127.0.0.1:3001/api/v1/health` | `200` | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Cache-Control: no-store` |
| `http://127.0.0.1:3000/` | `200` | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cache-Control: no-store` |
| `http://127.0.0.1:3000/cms-preview/test-invalid` | `404` | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Content-Security-Policy: frame-ancestors 'self' http://127.0.0.1:3002`, `Cache-Control: no-store` |
| `http://127.0.0.1:3002/login` | `200` | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Cache-Control: no-store` |

## 3. Honest Limitations & Items Deferred to Phase 12B (Deployment Developer)

1. **Hostinger Cloud Startup MariaDB target replay**: All `20` migrations are statically MariaDB-compatible and replayed cleanly on local MySQL `8.0.46`; actual execution against Hostinger's target MariaDB version must be performed during Phase 12B staging/deployment.
2. **External live credentials not configured/tested in dev**: Live Razorpay Test/Live keys & HTTPS webhooks, SMTP TLS delivery & SPF/DKIM/DMARC, Cloudflare Turnstile live hostname keys, Google Search Console verification, and GA4 Measurement ID (plus optional `GA4_API_SECRET` if server-side refund analytics is later desired).
3. **Owner business & legal approvals prior to enabling sales**: Legal sign-off & publication of all 4 policies, confirmed GSTIN/HSN/GST rates/stock/packaged weights on genuine SKUs, approved INR weight-based shipping slabs, and explicit owner approval before switching any product to `purchaseEnabled: true` or activating Razorpay Live mode.
4. **Reverse proxy verification**: Confirm Hostinger's `X-Forwarded-For` handling before setting `TRUST_PROXY_HEADERS=true`.
5. **Local workspace not yet under `.git`**: Initialize version control safely (verifying `.gitignore` before the first commit) prior to deploying from a repository.
