# Hostinger Cron Configuration & Cloud Startup Compatibility

Permanent deployment target: **Hostinger Cloud Startup**.

Owner instructions and the private wrapper example are maintained in [Hostinger Cloud: step by step](HOSTINGER_CLOUD_STEP_BY_STEP.md#11-set-up-scheduled-tasks). Current official platform behavior is documented in [Hostinger's Node cron guide](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/). No target-host execution is claimed by this reference.

## 1. Compatibility Architecture

- Uses **Prisma + MySQL/MariaDB** (`@prisma/adapter-mariadb`), Node.js built-in APIs (`node:crypto`), and `nodemailer`.
- Requires **no** Redis, Docker, custom daemon ports, `setInterval` background loops, or MySQL Event Scheduler.
- Every scheduled job is a **finite, independently executable CLI script** protected by a database-backed mutual-exclusion lock (`ScheduledJobLock`) and logged in `ScheduledJobRun`.

## 2. Executable Command Pattern

```bash
cd /path/to/rv-brothers/backend
node --conditions=react-server --import tsx scripts/run-scheduled-job.ts <job-name>
```

> The script loads `.env` in its current working directory if present, but Hostinger cron does **not** automatically inherit the web app's environment. Use the actual Node executable and `--env-file` pointing to the protected backend environment. Run from the deployed `backend/` working directory so `tsx` and shared imports resolve. Confirm source, generated client and dependencies survive platform packaging. Prisma and tsx are now backend dependencies. Ordinary managed Cloud SSH does not provide npm commands.

The simple guide's short shell wrapper uses the current release path and explicit environment file. Confirm all account paths with Hostinger. Current cron limits include one command of at most 255 characters, no `%` in the command, and a 30-minute execution cap. The `%` restriction applies to the command field, not the separate schedule fields. Select a supported Custom command mode for a shell wrapper rather than executing a shell file with Node.

## 3. Recommended Hostinger Cron Schedules (All 10 Jobs — UTC → IST Reference)

Hostinger Cron runs in **UTC** (IST = UTC + 5:30).

| Job Name | Cron (UTC) | Purpose |
| --- | --- | --- |
| `process-admin-push` | `* * * * *` | Dispatches permission-filtered Android admin alerts via the configured Expo/FCM provider; requires approved server push configuration |
| `process-notifications` | `*/2 * * * *` | Claims pending/retry `NotificationEvent` rows and delivers via configured SMTP transport |
| `expire-reservations` | `*/5 * * * *` | Releases overdue `PENDING_PAYMENT` stock reservations & coupon holds |
| `reconcile-payments-webhooks` | `*/5 * * * *` | Counts stale `RECEIVED` and unresolved `FAILED`/`EXCEPTION` Razorpay webhook receipts |
| `publish-scheduled-articles` | `*/5 * * * *` | Promotes due `DRAFT` Insights articles (`scheduledAt <= now`) to `PUBLISHED` |
| `cleanup-tracking-tokens` | `15 * * * *` | Purges expired, consumed, or revoked tracking OTPs & access links |
| `cleanup-rate-limits` | `30 * * * *` | Purges expired `PersistentRateLimit` buckets |
| `cleanup-admin-challenges` | `45 * * * *` | Purges expired admin MFA challenges & single-use action tokens |
| `reconcile-refunds` | `0 */2 * * *` | Monitors approved refunds approaching/exceeding 5-business-day initiation deadline |
| `cleanup-carts-and-privacy` | `30 20 * * *` | Runs daily at **02:00 IST** (20:30 UTC): expires carts/drafts, scrubs PII, anonymizes 24-month closed enquiries |

The daily cleanup entry intentionally schedules 02:00 IST. The source's `recommendedSchedule` value `0 2 * * *`, interpreted as UTC, would run at 07:30 IST. Do not schedule the same job twice. The jobs use database leases and run history; these are finite tasks, not permanent background workers.

## 4. Target-Environment Checks Pending Deployment (Phase 12B)

Actual execution on Hostinger Cloud Startup's target **MariaDB** version has **not** yet been performed locally. Verify before go-live:
- `prisma migrate deploy` across all **`22` tracked migrations** in the current release on target MariaDB (note: use `mysql://` scheme in `DATABASE_URL` for Prisma CLI; runtime accepts both `mysql://` and `mariadb://`). Product/review initialization is a separate one-time operation, never a cron task; see [initialization guide](ONE_TIME_CATALOGUE_INITIALIZATION.md).
- Persistent `MEDIA_STORAGE_DIR` outside the build/deployment directory so uploaded images survive redeploys.
- Outbound SMTP TLS connectivity (ports `465`/`587`).
- Public HTTPS reachability of `/api/v1/webhooks/razorpay/{test,live}`.
- `TRUST_PROXY_HEADERS=true` only after verifying Hostinger reverse-proxy `X-Forwarded-For` handling.
- `INTEGRATION_ENCRYPTION_KEY` (64 hex chars / 32 bytes) set securely in hPanel env vars.
- Preserve the matching encryption keys when importing an existing database; new keys do not decrypt old records. Review copied pending email/push queues before enabling delivery.
- Verify FCM server-only key path, `ENABLE_MOBILE_ADMIN`, `ENABLE_ADMIN_FCM_PUSH`, `ENABLE_ADMIN_PUSH`, device registration and the every-minute push job. A successful provider response is not proof of phone delivery.
- Test job output and persisted run history on staging, then after approved production setup and again after redeployment. Outbound email/push tests require owner-approved recipients/events.
