# Hostinger Cloud compatibility review — 27 December 2026

> This review describes the earlier hosted release. The local fixes and current deployment procedure are in [Hostinger Cloud step by step](HOSTINGER_CLOUD_STEP_BY_STEP.md). The hosted database still needs direct verification.

**The project can run on managed Hostinger Cloud. Full production compatibility is still unverified.** The temporary admin and API domains responded, but the signed-in product list failed. The current catalogue initializer needs a separate first run using a private file.

## What the hosted checks showed

| Check | Result |
| --- | --- |
| [Admin login](https://sharp-darkslategray-pigeon-28.hostingersite.com/login) | HTTP 200. The login page is reachable. |
| [API health](https://fantastic-darkseagreen-sheep-51.hostingersite.com/api/v1/health) | HTTP 200. This route only reports that the app is running. |
| [Public products](https://fantastic-darkseagreen-sheep-51.hostingersite.com/api/v1/products) | HTTP 200 with zero visible products. This query filters for published, visible products. |
| Admin session and product routes | Both the backend and the admin relay returned the expected HTTP 401 without a session. |
| Signed-in admin | The screenshots show an empty unfiltered SKU list and a failed product request. The product listing has a separate query. |

The public website's current Hostinger address was unavailable for this review. The hosting dashboard, database, private logs and authenticated session were outside the available access. The hosted product error remains unresolved.

## Check the database before importing

In hPanel, open the backend's assigned database in phpMyAdmin. Confirm the name matches the backend's database configuration. In the SQL tab, use these read-only checks.

```sql
SELECT DATABASE(), VERSION();
SELECT migration_name, finished_at, rolled_back_at
FROM _prisma_migrations ORDER BY started_at DESC;
SELECT COUNT(*) AS products FROM Product;
SELECT COUNT(*) AS variants FROM ProductVariant;
SELECT status, COUNT(*) AS reviews FROM ProductReview GROUP BY status;
SHOW TABLES LIKE 'DataInitialization';
```

If the receipt table exists, check it separately.

```sql
SELECT productCount, reviewCount, completedAt FROM DataInitialization
WHERE `key` = 'initial-products-and-reviews';
```

Check the backend [runtime logs](https://www.hostinger.com/support/how-to-use-node-js-runtime-logs-at-hostinger/) immediately after opening All Products. A missing table or column warrants checking migration history against the deployed commit. An empty database alone should return a successful empty list. The local product query returned four products and 79 reviews. The locally updated route reports schema errors separately and skips the detailed query if the catalogue is empty.

## What the seeder needs

- The local branch at `0e8cab2` has uncommitted changes including the initializer, migration 22 and product error handling. A Git deployment needs a reviewed commit containing those changes. Check the active backend commit in hPanel.
- The older catalogue import requires a database named `rvbrothers` or a listed local verification database. Its data has four products and 78 reviews. The new initializer accepts the exact Hostinger database name and checks the connected database before importing. The policy and admin provisioning scripts require loopback MySQL. Admin provisioning also requires an interactive terminal. Article import has a local database allowlist.
- The private snapshot contains 23 tables, four products, five variants and 79 reviews, including one pending review. Six public image references resolved locally. The snapshot contains private review information and is excluded from Git and backend build traces. Transfer it separately into a protected folder accessible to the initialization process.
- The current backend build generates the Prisma client. Prisma 7 requires explicit seeding. The dedicated `db:initialize` script generates the client, applies migrations and calls the seed. Confirm the target **before** invoking it because the seed checks the target name only after migrations. [Prisma 7 seeding](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/seeding)
- Hostinger Cloud runs npm during deployment. Ordinary SSH lacks npm. A controlled backend deployment step needs access to the private file, the full workspace, Prisma and tsx. Confirm these on staging. If migrations are already applied, use the separate seed step. [Hostinger Node.js deployment](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) · [Hostinger Prisma setup](https://www.hostinger.com/support/how-to-deploy-prisma-apps-on-hostinger-node-js-hosting/)
- For an empty catalogue, follow the [one-time initialization guide](ONE_TIME_CATALOGUE_INITIALIZATION.md). The fixed receipt and all rows commit together. Subsequent runs skip the import. A populated catalogue without a receipt requires a reviewed data transfer. The receipt protects this initializer and the guarded legacy importer. Keep it with the database backups.

## Remaining hosting checks

| Area | Required check |
| --- | --- |
| Web apps | Use three Node.js apps with the repository root, shared code and root lockfile. Select Node 22.13+ within 22.x or Node 24. Confirm each app builds and starts its own workspace. The current start scripts fix ports at 3000, 3001 and 3002. Check the platform's actual startup command and assigned port. [Monorepo deployment](https://www.hostinger.com/support/how-to-deploy-monorepos-with-npm-yarn-or-pnpm-on-hostinger/) |
| Production access | Website routes and desktop admin still depend on preview flags. Site preview disables search indexing. Separate approved production access from preview access before a public release. Verify the actual admin and website API addresses and the backend's expected admin origin. |
| Database | Hostinger recommends `127.0.0.1` for its same-account MySQL connection. The project uses the MariaDB adapter. The 22 SQL migrations passed a static check for known MySQL-specific constructs. A full migration replay and authenticated catalogue test on the actual hosting database engine remain necessary. [Hostinger database configuration](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/) |
| Storage | Verify that `MEDIA_STORAGE_DIR` is writable and survives a redeployment. Verify private Firebase credential access from both the backend and scheduled job. The current snapshot needs only website assets. |
| Scheduled jobs | Ten finite tasks fit the managed hosting model. Confirm the plan's task allowance, deployed paths and dependencies. Hostinger cron uses UTC, requires explicit environment loading and limits commands to 255 characters. Check the one-minute push job and two-minute email job separately. [Node.js cron](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/) |
| Business operations | Verify SMTP and password recovery, approved payment and webhook configuration, shipping, tax, mobile sign-in and notification delivery on the intended deployment. The catalogue snapshot contains none of the integration settings. |

Local checks included seven passing initializer tests, a scan of the 22 tracked migration folders, six image references and 145 generated file traces with zero private snapshot entries. Earlier local MySQL testing verified rollback and concurrent seed protection. The target database engine and hosting filesystem still need direct checks.
