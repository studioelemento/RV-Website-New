# Hostinger Cloud Startup — Production Deployment Runbook (Phase 12B)

> **Scope notice**: This runbook is prepared during **Phase 12A** for the owner's developer to execute during **Phase 12B**. **No production deployment has been performed.** Do not commit real `.env` files, credentials, or encryption keys to source control.

## 1. Target Topology & Architecture

Deploy all three independent Next.js workspaces (`engines.node`: `^22.13.0 || ^24.0.0`) from the single monorepo against **one** Hostinger MariaDB/MySQL database:

| App Workspace | Production Domain | Port | Build Command | Start Command | Public Indexing |
| --- | --- | --- | --- | --- | --- |
| `website/` | `https://rvbrothers.in` | `3000` (or platform `$PORT`) | `npm --workspace website run build` | `npm --workspace website run start` | Controlled by `ALLOW_SEARCH_INDEXING` + DB `WebsiteSettings` |
| `backend/` | `https://api.rvbrothers.in` | `3001` (or platform `$PORT`) | `npm --workspace backend run build` | `npm --workspace backend run start` | Blocked (`X-Robots-Tag: noindex, nofollow, noarchive`) |
| `admin/` | `https://admin.rvbrothers.in` | `3002` (or platform `$PORT`) | `npm --workspace admin run build` | `npm --workspace admin run start` | Blocked (`X-Robots-Tag: noindex, nofollow, noarchive`) |

### Hosting Prerequisites

- **Node.js**: `22.13+` or `24.x` (install workspace dependencies from repo root via `npm ci`).
- **Database**: Hostinger Cloud Startup **MariaDB / MySQL** with UTF-8 (`utf8mb4`) default charset.
- **Persistent Disk Directory**: Create a directory **outside** the build/release folder (e.g., `/home/<account>/rvb-media`) for `MEDIA_STORAGE_DIR` so uploaded catalogue and website images survive redeployments.
- **No Redis / Docker / long-running workers required**: Sessions, carts, rate limits (`PersistentRateLimit`), notification outbox (`NotificationEvent`), and Cron locks (`ScheduledJobLock`) all run on MariaDB/MySQL + built-in `node:crypto` + `nodemailer`.

## 2. Database Setup & Prisma Migrations

1. Provision the production database and a dedicated least-privilege application user (never `root`).
2. Set `DATABASE_URL` in `backend/.env` (or Hostinger hPanel env vars):
   - **Important for Prisma CLI**: Use the `mysql://` URL scheme in `DATABASE_URL` (e.g. `mysql://USER:PASS@HOST:3306/DB_NAME?sslaccept=strict` when TLS is enabled). The backend runtime (`@prisma/adapter-mariadb`) accepts both `mysql://` and `mariadb://`.
   - Note: `backend/src/config/database.ts` sets `connectTimeout: 5000` and `acquireTimeout: 5000` ms and enables `ssl: true` automatically when `sslaccept=strict`.
3. Verify migrations before running deploy:

```bash
cd /path/to/rv-brothers
npm --workspace backend run prisma:validate
npm --workspace backend run prisma:generate
npm --workspace backend run prisma:deploy
npm --workspace backend run prisma:status
```

Expected result: **all `20` tracked Prisma migrations** applied cleanly, zero errors, `Database schema is up to date!`.

### MariaDB Compatibility Summary (Verified in Phase 12A)

- Static audit across all `20` `backend/prisma/migrations/*/migration.sql` files confirmed **0** MySQL-8-only constructs (`utf8mb4_0900`, `JSON_TABLE`, `ALGORITHM=INSTANT`, `EVENT`, `TRIGGER`, `PROCEDURE`, `FUNCTION`, `REGEXP_LIKE`, `INVISIBLE`, `SRID`).
- All `72` `CHECK` constraints use standard MariaDB-compatible SQL expressions.
- **First-time target verification required in Phase 12B**: Run `prisma migrate deploy` on the actual Hostinger MariaDB version (staging DB first if available) and confirm `prisma migrate status` reports all `20` migrations applied with zero drift.

## 3. Environment Variables (Names Only — Never Commit Values)

Configure these strictly via Hostinger hPanel environment settings or server-only `.env` files outside public web roots.

### A. `backend/` (Server-Only)

| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | Disables dev preview fallbacks, dev OTP echo, and mock checkout adapter |
| `DATABASE_URL` | Yes | MySQL/MariaDB connection string (`mysql://...`) |
| `PORT` | Optional | Listening port (defaults to `3001`) |
| `WEBSITE_URL` | Yes | `https://rvbrothers.in` |
| `ADMIN_URL` | Yes | `https://admin.rvbrothers.in` (used for CORS/origin validation) |
| `BACKEND_PUBLIC_URL` | Yes | `https://api.rvbrothers.in` (builds Razorpay webhook URLs) |
| `MEDIA_STORAGE_DIR` | Yes | Absolute path to persistent media directory outside build folder |
| `MEDIA_PUBLIC_BASE_URL` | Optional | Optional public CDN/origin prefix if serving media via CDN |
| `ADMIN_SESSION_SECRET` | Yes | Cryptographically random 64+ char secret |
| `ADMIN_MFA_ENCRYPTION_KEY` | Yes | 64 hex chars (32 bytes) for AES-256-GCM TOTP secrets |
| `INTEGRATION_ENCRYPTION_KEY` | Yes | 64 hex chars (32 bytes) for AES-256-GCM integration secrets |
| `INTEGRATION_ENCRYPTION_KEY_PREVIOUS` | Optional | Previous key only during planned key rotation |
| `RATE_LIMIT_SALT` | Yes | Random secret salt for privacy-hashed `PersistentRateLimit` keys |
| `TRACKING_OTP_SECRET` | Yes | Random secret for HMAC-hashed order-tracking OTPs/tokens |
| `TRUST_PROXY_HEADERS` | Verify first | Set `true` **only** after verifying Hostinger reverse-proxy `X-Forwarded-For` handling |
| `ADMIN_SESSION_IDLE_MINUTES` | Optional | Defaults to `30` |
| `ADMIN_SESSION_ABSOLUTE_HOURS` | Optional | Defaults to `12` |
| `CART_SESSION_TTL_DAYS` | Optional | Defaults to `30` |
| `BUY_NOW_INTENT_TTL_HOURS` | Optional | Defaults to `24` |
| `CHECKOUT_DRAFT_TTL_HOURS` | Optional | Defaults to `24` |
| `INVENTORY_RESERVATION_TTL_MINUTES` | Optional | Defaults to `15` |
| `TRACKING_LINK_VALIDITY_DAYS` | Optional | Validity window for secure tracking links |
| `TRACKING_OTP_VALIDITY_MINUTES` | Optional | Validity window for email OTP challenges |
| `TRACKING_OTP_COOLDOWN_SECONDS` | Optional | Resend cooldown |
| `TRACKING_OTP_MAX_ATTEMPTS` | Optional | Max verification attempts |
| `SUPPLIER_GST_STATE_CODE` | Before sales | Confirmed supplier GST state code (e.g., `KL`) |
| `POLICIES_OWNER_APPROVED` | Before sales | Set only after legal policy sign-off & publication |
| `CAPTCHA_PROVIDER` | Optional | `turnstile` (runtime credentials managed in Admin Integrations; DB overrides ENV) |
| `TURNSTILE_SECRET_KEY` | Optional fallback | Fallback if not saved in Admin Integrations |
| `TURNSTILE_EXPECTED_HOSTNAME` | Recommended | `rvbrothers.in` |
| `RAZORPAY_TEST_*` / `RAZORPAY_LIVE_*` | Optional fallback | Prefer Admin **Settings → Integrations → Razorpay** (encrypted in DB) |
| `SMTP_*` | Optional fallback | Prefer Admin **Settings → Integrations → SMTP** (encrypted in DB) |

> **DO NOT set in production**: `ENABLE_*_PREVIEW`, `ALLOW_DEV_OTP_ECHO`, `ALLOW_TURNSTILE_TEST_KEYS`, `PREVIEW_SUPPLIER_STATE_CODE`. Keep all preview flags unset/false on `https://rvbrothers.in`.

### B. `website/`

| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | Production Next.js runtime |
| `NEXT_PUBLIC_SITE_URL` | Yes | `https://rvbrothers.in` (canonical URLs, sitemap, robots) |
| `WEBSITE_URL` | Yes | `https://rvbrothers.in` |
| `ADMIN_URL` | Yes | `https://admin.rvbrothers.in` (sets `CSP frame-ancestors` on `/cms-preview/*`) |
| `API_BASE_URL` | Yes | `https://api.rvbrothers.in` (server-side relay target) |
| `ALLOW_SEARCH_INDEXING` | Production only | Set `true` **only** on live `rvbrothers.in`; leave `false`/unset on staging |
| `NEXT_PUBLIC_CAPTCHA_PROVIDER` | Optional | `turnstile` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional fallback | Runtime site key is served dynamically from backend `GET /api/v1/security/turnstile-config` |

### C. `admin/`

| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | Disables `/preview/components` (`HTTP 404`) and enforces secure cookies |
| `API_BASE_URL` | Yes | `https://api.rvbrothers.in` |
| `ADMIN_URL` | Yes | `https://admin.rvbrothers.in` |

> **Note on Google Analytics 4**: GA4 Measurement ID is configured via **Admin → Settings → Integrations → Google Analytics** (no rebuild required). Optional server-side Measurement Protocol refund reporting would require an optional `GA4_API_SECRET` credential if ever enabled in the future.

## 4. Seed & Bootstrap Sequence (One-Time on Fresh Production DB)

Run **only** idempotent setup scripts — never run `*-preview-fixture` scripts in production (they are blocked when `NODE_ENV=production`).

```bash
cd /path/to/rv-brothers

# 1. Seed verified policies (drafts until owner publishes in Admin)
npm --workspace backend run policy:seed

# 2. Import verified catalogue (only if migrating fresh DB; skips duplicates idempotently)
npm --workspace backend run catalogue:import
npm --workspace backend run catalogue:verify

# 3. Provision the owner's permanent SUPER_ADMIN account (interactive, never hardcoded)
# Windows PowerShell: npm run admin:provision -- --confirm-super-admin
# Linux/Hostinger SSH:
cd backend
node --conditions=react-server --import tsx scripts/admin-provision.ts --confirm-super-admin
```

Then sign into `https://admin.rvbrothers.in`, enrol TOTP MFA, save 10 recovery codes offline, and configure in UI (zero rebuilds required):
1. **Settings → Website** (contact info, branding logos, navigation, cookie consent copy)
2. **Website → Homepage / Corporate Pages** (review & publish seeded CMS sections)
3. **Website → Policies** (legal sign-off & publish all 4 policies)
4. **Website → SEO Settings** (Google Search Console token, metadata, redirects)
5. **Settings → Invoicing** (GSTIN, legal name, registered address, invoice prefix)
6. **Settings → Shipping** (verified weight-based INR slabs + courier partners)
7. **Settings → Integrations**:
   - Cloudflare Turnstile (live site key + secret for `rvbrothers.in`)
   - SMTP Email (host/port/TLS/credentials + test send)
   - Razorpay (Test mode verification first, webhook registration at `https://api.rvbrothers.in/api/v1/webhooks/razorpay/{test,live}`, then owner-approved Live mode)
   - Google Analytics 4 (optional; consent-gated)
8. **Products** (only enable `purchaseEnabled = true` after GST, weight, MRP/sale price, shipping slabs, legal policies, and live Razorpay webhooks are verified).

## 5. Hostinger Cron Jobs (All 9 Jobs — UTC)

See [HOSTINGER_CRON_CONFIGURATION.md](HOSTINGER_CRON_CONFIGURATION.md) for full details. Register all **9** finite CLI commands in Hostinger hPanel Cron Jobs:

```bash
cd /path/to/rv-brothers/backend && node --conditions=react-server --import tsx scripts/run-scheduled-job.ts <job-name>
```

1. `process-notifications` — `*/2 * * * *`
2. `expire-reservations` — `*/5 * * * *`
3. `reconcile-payments-webhooks` — `*/5 * * * *`
4. `publish-scheduled-articles` — `*/5 * * * *`
5. `cleanup-tracking-tokens` — `15 * * * *`
6. `cleanup-rate-limits` — `30 * * * *`
7. `cleanup-admin-challenges` — `45 * * * *`
8. `reconcile-refunds` — `0 */2 * * *`
9. `cleanup-carts-and-privacy` — `30 20 * * *` (02:00 IST daily)

Monitor job execution history in **Admin → Settings → Notifications → Scheduled Tasks**.

## 6. Post-Deployment Smoke-Test Checklist (Phase 12B)

- [ ] `https://api.rvbrothers.in/api/v1/health` returns HTTP `200` with `X-Content-Type-Options: nosniff` and `X-Robots-Tag: noindex, nofollow, noarchive`.
- [ ] `https://rvbrothers.in/` returns HTTP `200` with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and no `X-Powered-By`.
- [ ] `https://rvbrothers.in/robots.txt` and `/sitemap.xml` return valid production URLs (`https://rvbrothers.in/...`).
- [ ] `https://rvbrothers.in/shop` redirects to `/#products`.
- [ ] `https://admin.rvbrothers.in/login` returns HTTP `200` with `X-Frame-Options: DENY` and `X-Robots-Tag: noindex, nofollow, noarchive`; `/preview/components` returns HTTP `404`.
- [ ] CMS draft preview iframe works inside `https://admin.rvbrothers.in` (`CSP frame-ancestors 'self' https://admin.rvbrothers.in`), and unauthorized access shows blocked/expired preview state.
- [ ] Cookie consent banner defaults non-essential analytics **off**; zero GA4 network requests fire before consent or after withdrawal.
- [ ] Cloudflare Turnstile rejects missing/invalid tokens on Contact Enquiry and Product Review forms.
- [ ] SMTP test email arrives cleanly and SPF/DKIM/DMARC records pass.
- [ ] Razorpay Test mode: full end-to-end payment → webhook delivery → `ORDER_CONFIRMED` email → partial refund (`X-Refund-Idempotency`) → webhook reconciliation before switching to Live mode.
- [ ] Media upload persists across a test app restart/redeploy.
- [ ] Verify automated daily database + `MEDIA_STORAGE_DIR` backups in Hostinger hPanel.
- [ ] Run `npm --workspace backend run prisma:status` and confirm zero drift.

## 7. Rollback Procedure

1. Keep the previous release directory and database snapshot before running `prisma migrate deploy` or switching traffic.
2. Disable purchasing (`purchaseEnabled` or Razorpay Integration **Enabled = off**) immediately if payment anomalies occur — no rebuild required.
3. Roll back application release directories to the prior build if an application defect appears; do **not** run destructive `DROP` or reset commands against production data.
4. For failed additive migrations, restore the pre-deploy MariaDB snapshot only with explicit owner approval.

## 8. Local Temporary Verification Database Cleanup (Optional — Owner Only)

Three isolated local verification databases were intentionally retained during Phases 9B, 10B, and 11B. They are **not** used by the application and may be dropped by the owner when convenient:

```sql
-- Execute manually as MySQL admin only when you no longer need the local replay artifacts:
DROP DATABASE IF EXISTS `rvbrothers_phase9b_verify`;
DROP DATABASE IF EXISTS `rvbrothers_phase10b_verify`;
DROP DATABASE IF EXISTS `rvbrothers_phase11b_verify`;
```

## 9. Known Advisory Note (`mysql2` via `prisma` CLI)

- `npm audit` reports a high transitive advisory for `mysql2 <=3.24.6` (`GHSA-f763-mv98-7rv9`) nested exclusively inside the dev/CLI dependency `prisma@7.10.1` (`@rv-brothers/backend -> prisma@7.10.1 -> mysql2@3.24.4`).
- The runtime application uses `@prisma/adapter-mariadb`, **not** `mysql2`.
- Do **not** run `npm audit fix --force` (it downgrades Prisma to `6.19.3`, a breaking change). Upgrade `prisma` when a patched `7.x` release ships.
