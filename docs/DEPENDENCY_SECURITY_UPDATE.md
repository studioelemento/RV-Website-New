# Dependency security update — 27 December 2026

## What was fixed locally

Hostinger reported advisories against the installed Next.js, Nodemailer and mysql2 versions. The dependency declarations and root lockfile have now been updated:

| Package | Previous version | Updated version | Scope |
| --- | --- | --- | --- |
| `next` | 16.5.1 | **16.5.3** | Website, admin and backend |
| `eslint-config-next` | 16.5.1 | **16.5.3** | Matching lint configuration in all three workspaces |
| `nodemailer` | 10.6.8 | **11.4.0** | Backend email delivery |
| `mysql2` | 3.24.4 | **3.27.0** | Indirect Prisma CLI dependency |

Next.js 16.5.3 includes the December fixes released in 16.5.2. Sources: [Next.js security release](https://nextjs.org/blog/december-2026-security-release), [Nodemailer release](https://github.com/nodemailer/nodemailer/releases/tag/v11.4.0), [mysql2 release](https://github.com/sidorares/node-mysql2/releases/tag/v3.27.0).

Prisma, its generated client and the MariaDB adapter remain at **7.10.1**. The application still uses the MariaDB adapter for database access. A root npm override targets only `mysql2` under `prisma@7.10.1`; it avoids the breaking Prisma downgrade suggested by the earlier audit. Reassess/remove that temporary override when a future approved Prisma upgrade includes a patched dependency itself. Do not remove it without inspecting the resulting lockfile and audit.

No schema migration, production configuration change, new feature, signing-key change or live deployment was performed. Existing UI, permissions and business workflows are preserved. Nodemailer 11 has stricter malformed-address handling; valid application emails pass the new composer verification, and an invalid recipient fails safely.

## Verification completed

- Root workspace `npm audit --json`: **0 known vulnerabilities**, including development dependencies.
- Independent `capacitor-mobileapp` and `mobile-admin` audits: **0 known vulnerabilities** each.
- Installed dependency tree confirms all three Next.js packages at 16.5.3, Nodemailer at 11.4.0 and overridden mysql2 at 3.27.0.
- `npm ci --dry-run --ignore-scripts --no-audit --no-fund` passed the root manifest/lockfile consistency check. This simulated install is not a Linux hosting deployment test.
- Root lint, TypeScript and all three production builds passed.
- Prisma validation/client generation passed; the existing local database reports all 21 migrations up to date. No migration was applied.
- New `backend/scripts/verify-mailer-upgrade.ts` passed: real in-memory MIME composition of reset/order/enquiry emails, sender/recipient/reply address, retained STARTTLS/TLS certificate checks and safe invalid-recipient failure. No socket or real email delivery.
- Existing password-recovery synthetic verification passed. Mobile authentication/MFA isolation, permissions, push-provider behavior and revocation verification passed with synthetic database writes rolled back; no external push was sent.
- Capacitor lint, TypeScript, five tests and demo bundle passed. Native app dependencies were unchanged; no new APK was required for these server dependency changes.
- Isolated local production browser checks passed for homepage, contact, admin login, password recovery and Capacitor demo. The patched backend served catalogue/database reads and retained mobile unauthenticated/browser-Origin rejection. The development-only database-health endpoint correctly remained unavailable in production. Only temporary process settings enabled the existing staging gates; no `.env` file or public production gate was changed.
- Existing backend invoice/media filesystem tracing warnings and Vite's ignored `use client` directives remain build warnings. These are separate from the dependency advisories.

The test helper resolved Next.js from each workspace. npm may install it inside the workspace rather than at the repository root; hosting commands must not assume `node_modules/next` is always hoisted there.

The initial local Vite build encountered sandbox filesystem access denial; the same build passed with normal filesystem permissions. A running development process also prevented cleanup of a retired SWC binary directory during installation; the installed package tree and production builds use 16.5.3. Do not copy development `node_modules` or caches to the server.

## How to apply this fix to Hostinger

1. Review and commit the changed root `package.json`, root `package-lock.json`, all three workspace `package.json` files, the verification script and documentation. Do not commit environment files, private keys or `node_modules`.
2. Confirm the source branch/commit used by **each** Hostinger app. A push to an auto-deployed branch may immediately publish it; use the approved release process.
3. Deploy the updated backend, admin and website from the same tested release. All three use Next.js and all three must rebuild. Follow the [Hostinger guide](HOSTINGER_CLOUD_STEP_BY_STEP.md) for workspace setup, hosting port settings and the still-separate production-gate readiness checks.
4. Let Hostinger perform a fresh dependency installation from the updated lockfile (`npm ci --include=dev` where the install command is configurable), then run the existing per-workspace production build. Do not reuse an old dependency cache if the deployment still resolves the old versions.
5. Preserve the current live database, encrypted settings, environment variables, private files and persistent media. This dependency fix needs **no new database migration** or reseeding.
6. Confirm the new deployment is actually active, and check health, public pages, administrator sign-in, scheduled tasks and mobile connectivity. Have the owner approve any real email/payment/push tests.
7. Run Hostinger's vulnerability scan again against the new active deployment. If old versions remain, check the deployed commit, lockfile, cache and whether the report includes retained old deployments. Do not delete backups or disable the scanner to hide results.

An npm audit result is a point-in-time check against npm's advisory feed, not proof that every possible security flaw is absent. Hostinger may use another feed or retain an older scan. **Hostinger's post-redeployment scan has not been run from this workspace.**

Backend verification commands, from `backend/`:

```sh
node --conditions=react-server --import tsx scripts/verify-mailer-upgrade.ts
node --conditions=react-server --import tsx scripts/verify-admin-recovery.ts
```

The separate mobile verification script requires the intended local test database and rolls back its synthetic writes. Do not run local verification scripts against a live production database.
