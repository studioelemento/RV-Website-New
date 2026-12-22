# Hostinger Cron Configuration & Cloud Startup Compatibility

Permanent deployment target: **Hostinger Cloud Startup**.

## 1. Compatibility Architecture

- Uses **Prisma + MySQL/MariaDB** (`@prisma/adapter-mariadb`), Node.js built-in APIs (`node:crypto`), and `nodemailer`.
- Requires **no** Redis, Docker, custom daemon ports, `setInterval` background loops, or MySQL Event Scheduler.
- Every scheduled job is a **finite, independently executable CLI script** protected by a database-backed mutual-exclusion lock (`ScheduledJobLock`) and logged in `ScheduledJobRun`.

## 2. Executable Command Pattern

```bash
cd /path/to/rv-brothers/backend
node --conditions=react-server --import tsx scripts/run-scheduled-job.ts <job-name>
```

> Environment variables are loaded automatically from `backend/.env` when present, or inherited from the Hostinger hPanel Cron environment.

## 3. Recommended Hostinger Cron Schedules (All 9 Jobs — UTC → IST Reference)

Hostinger Cron runs in **UTC** (IST = UTC + 5:30).

| Job Name | Cron (UTC) | Purpose |
| --- | --- | --- |
| `process-notifications` | `*/2 * * * *` | Claims pending/retry `NotificationEvent` rows and delivers via configured SMTP transport |
| `expire-reservations` | `*/5 * * * *` | Releases overdue `PENDING_PAYMENT` stock reservations & coupon holds |
| `reconcile-payments-webhooks` | `*/5 * * * *` | Counts stale `RECEIVED` and unresolved `FAILED`/`EXCEPTION` Razorpay webhook receipts |
| `publish-scheduled-articles` | `*/5 * * * *` | Promotes due `DRAFT` Insights articles (`scheduledAt <= now`) to `PUBLISHED` |
| `cleanup-tracking-tokens` | `15 * * * *` | Purges expired, consumed, or revoked tracking OTPs & access links |
| `cleanup-rate-limits` | `30 * * * *` | Purges expired `PersistentRateLimit` buckets |
| `cleanup-admin-challenges` | `45 * * * *` | Purges expired admin MFA challenges & single-use action tokens |
| `reconcile-refunds` | `0 */2 * * *` | Monitors approved refunds approaching/exceeding 5-business-day initiation deadline |
| `cleanup-carts-and-privacy` | `30 20 * * *` | Runs daily at **02:00 IST** (20:30 UTC): expires carts/drafts, scrubs PII, anonymizes 24-month closed enquiries |

## 4. Target-Environment Checks Pending Deployment (Phase 12B)

Actual execution on Hostinger Cloud Startup's target **MariaDB** version has **not** yet been performed locally. Verify before go-live:
- `prisma migrate deploy` across all **`20` tracked migrations** on target MariaDB (note: use `mysql://` scheme in `DATABASE_URL` for Prisma CLI; runtime accepts both `mysql://` and `mariadb://`).
- Persistent `MEDIA_STORAGE_DIR` outside the build/deployment directory so uploaded images survive redeploys.
- Outbound SMTP TLS connectivity (ports `465`/`587`).
- Public HTTPS reachability of `/api/v1/webhooks/razorpay/{test,live}`.
- `TRUST_PROXY_HEADERS=true` only after verifying Hostinger reverse-proxy `X-Forwarded-For` handling.
- `INTEGRATION_ENCRYPTION_KEY` (64 hex chars / 32 bytes) set securely in hPanel env vars.
