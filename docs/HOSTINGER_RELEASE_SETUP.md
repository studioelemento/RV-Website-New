# Deploy the current RV Brothers release on Hostinger Cloud

27 December 2026. Start here for your existing Hostinger account. Use the [full deployment guide](HOSTINGER_CLOUD_STEP_BY_STEP.md) for the backup, email, scheduled tasks, domain, payment and recovery steps. The changes were tested locally. Your Hostinger build and database still need to be checked.

## 1. Record the three website addresses

Open Hostinger → **Websites**. Find the three separate Node.js apps. Open each dashboard and write down its current address, deployment branch and commit.

| App | Address during testing | Planned final address |
| --- | --- | --- |
| Backend | `https://fantastic-darkseagreen-sheep-51.hostingersite.com` | `https://api.rvbrothers.in` |
| Admin | `https://sharp-darkslategray-pigeon-28.hostingersite.com` | `https://admin.rvbrothers.in` |
| Website | Copy the website's actual temporary address from hPanel | `https://rvbrothers.in` |

Use the temporary addresses together while checking the setup. In the examples below, replace `WEBSITE_ADDRESS` with the full website address including `https://`. Use addresses without a final slash or a path such as `/api/v1`.

If an app is missing, choose **Add website → I need a new site → Web app**. Choose the correct hosting plan and use a temporary address for testing. Keep the current customer website and mail records available until the new site passes its checks. [Hostinger web app setup](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

## 2. Back up and check the current database

1. Open the **backend** dashboard, then **Databases**. Note the full assigned database name, including the account prefix.
2. Open phpMyAdmin. Select that database and download a complete SQL export using **Export**. Save it privately. Back up uploads, original DNS records, encryption keys and the working deployment identifier.
3. In phpMyAdmin open **SQL** and run these read-only statements.

```sql
SELECT DATABASE(), VERSION();
SHOW TABLES;
```

4. If the database has tables, check for `_prisma_migrations`. If it exists, run the following query.

```sql
SELECT migration_name, finished_at, rolled_back_at
FROM _prisma_migrations ORDER BY started_at DESC;
```

5. If the three catalogue tables exist, run these checks. Use the exact spelling shown by **SHOW TABLES**.

```sql
SELECT COUNT(*) AS products FROM Product;
SELECT COUNT(*) AS skus FROM ProductVariant;
SELECT status, COUNT(*) AS reviews FROM ProductReview GROUP BY status;
```

6. If `DataInitialization` exists, check the completion record.

```sql
SELECT productCount, reviewCount, completedAt FROM DataInitialization
WHERE `key` = 'initial-products-and-reviews';
```

The current release has 22 migration folders. The newest adds the completion record. An older deployment may have 21. The seed can run on a database that already has an administrator if the catalogue tables are empty. Existing catalogue rows, including brand or attribute records, will stop a first import.

If you see failed migrations, a partial import or tables without migration history, stop and review the database with the developer. Keep the existing administrator and its encryption keys. A full database restore and a first catalogue import are separate choices.

## 3. Prepare the release on your computer

The updated files must be included in the release. A Git deployment only sees committed files. A push to a connected branch can start deployment automatically. Use a separate release branch until the settings below are ready. For a private staging test, use a separate database and test credentials.

Open PowerShell in the project folder. Run one line at a time.

```powershell
Set-Location -LiteralPath 'C:\Users\ASUS\Documents\GitHub\RV Brothers'
git status --short
git check-ignore backend/.initial-data/catalogue-snapshot.json
git diff --check
```

The second command should print the snapshot path. Check the changes before staging. Include the root package files, `hostinger.cjs`, `shared/production-features.ts`, the three app folders, backend scripts and all migrations. In particular, check that the new `20261227000100_initial_catalogue_receipt` folder is included. Keep the private snapshot, real environment files, credentials, backups and generated builds out of the release.

For the current working tree, after verifying the listed changes, use a fresh branch name and review the staged file list before committing.

```powershell
git switch -c hostinger-release
git add -- .gitignore README.md package.json package-lock.json hostinger.cjs shared/production-features.ts admin backend website docs
git diff --cached --name-only
git diff --cached --check
git commit -m "Prepare RV Brothers for Hostinger Cloud deployment"
git push -u origin hostinger-release
```

If you have other unrelated edits, stage only the release files. If the branch already exists, use a new name and select that name in Hostinger. Confirm the same commit is selected for all three apps.

## 4. Set the build and startup options

In each website dashboard open **Deployments** and edit the build settings for the next deployment. Use the same private repository and release branch. If a field is missing, check the selected framework preset.

| Setting | Value |
| --- | --- |
| Runtime | Node.js |
| Node version | 22.x at least 22.13, or 24.x |
| Package manager | npm |
| Root directory | `./` |
| Framework | A server-capable Node app with a custom entry. Select **Other** if needed to show Entry file. |
| Entry file | `hostinger.cjs` |
| Start command, if offered | `npm start` |
| Install command, if offered | `npm ci --include=dev` |

The root contains the shared code and lockfile. Each deployment needs its own app build and the full runtime files, including the selected workspace, dependencies and public assets. The backend also needs its scripts, generated Prisma client and tsx for scheduled tasks. Keep the output field empty if the panel allows this for a server entry. If required, use the path below and verify the runtime still contains the repository root. A static-only deployment will fail.

| App | Environment variable | Normal build command | Output if required |
| --- | --- | --- | --- |
| Backend | `RVB_APP=backend` | `npm run build:backend` | `backend/.next` |
| Admin | `RVB_APP=admin` | `npm run build:admin` | `admin/.next` |
| Website | `RVB_APP=website` | `npm run build:website` | `website/.next` |

If the build dropdown lists script names, choose the part after `npm run`. The entry uses Hostinger's port and defaults to 3000. Remove any manually copied local port setting. The three apps run independently. [Hostinger workspace settings](https://www.hostinger.com/support/how-to-deploy-monorepos-with-npm-yarn-or-pnpm-on-hostinger/) · [Hostinger Node.js deployment](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

## 5. Enter the settings for each app

In the build settings open **Environment variables**. Add the following values to the matching app. Preserve existing working credentials, keys and private settings. Remove old preview switches from the release configuration. Check that the backend's configured admin and website addresses exactly match the actual browser origins.

**Backend**

```dotenv
RVB_APP=backend
NODE_ENV=production
ADMIN_URL=https://sharp-darkslategray-pigeon-28.hostingersite.com
BACKEND_PUBLIC_URL=https://fantastic-darkseagreen-sheep-51.hostingersite.com
WEBSITE_URL=WEBSITE_ADDRESS
ENABLE_ADMIN=true
ENABLE_PUBLIC_SITE=true
ENABLE_COMMERCE=false
DEPLOY_DATABASE_NAME=FULL_DATABASE_NAME
MEDIA_STORAGE_DIR=/home/ACCOUNT/rvb-media
```

Replace the database name and media path with the actual values. The media folder must be writable and survive deployment. The backend alone needs `DATABASE_URL`, `ADMIN_SESSION_SECRET`, `ADMIN_MFA_ENCRYPTION_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `RATE_LIMIT_SALT` and `TRACKING_OTP_SECRET`. Preserve the existing encryption keys for existing encrypted records. See [backend settings](HOSTINGER_CLOUD_STEP_BY_STEP.md#8-save-the-application-settings) for formats and the remaining integration settings.

Hostinger's same-account database connection uses this format. Use the full database/user names and URL-encode the password. [Hostinger database connection](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)

```text
mysql://FULL_USERNAME:ENCODED_PASSWORD@127.0.0.1:3306/FULL_DATABASE_NAME
```

**Admin**

```dotenv
RVB_APP=admin
NODE_ENV=production
ENABLE_ADMIN=true
ADMIN_URL=https://sharp-darkslategray-pigeon-28.hostingersite.com
API_BASE_URL=https://fantastic-darkseagreen-sheep-51.hostingersite.com
WEBSITE_URL=WEBSITE_ADDRESS
```

**Website**

```dotenv
RVB_APP=website
NODE_ENV=production
ENABLE_PUBLIC_SITE=true
ENABLE_COMMERCE=false
ALLOW_SEARCH_INDEXING=false
NEXT_PUBLIC_SITE_URL=WEBSITE_ADDRESS
WEBSITE_URL=WEBSITE_ADDRESS
API_BASE_URL=https://fantastic-darkseagreen-sheep-51.hostingersite.com
ADMIN_URL=https://sharp-darkslategray-pigeon-28.hostingersite.com
```

Save the settings before building. Public browser values and the website's admin frame permissions are set at build time. Rebuild when changing addresses.

## 6. Choose the backend operation

Choose **one** build command in the backend dashboard based on step 2. Start with the read-only option when the database is already migrated and you need to diagnose All Products.

| Situation | Backend build command |
| --- | --- |
| Existing schema, diagnose catalogue and inventory | `npm run build:backend:verify` |
| Existing data or restored database, apply pending migrations | `npm run build:backend:migrate` |
| Fresh database or empty catalogue, first import of the local snapshot | `npm run build:backend:setup` |
| Ordinary update after setup | `npm run build:backend` |

The verification command reads the same product and inventory data as the admin pages. It prints counts only. The migration and setup commands verify the database name before applying changes. The setup command also checks for existing catalogue data and the private file, then applies migrations, runs the one-time seed and verifies the admin queries.

### First import only

1. Open `backend/.initial-data` on the development computer. The file is named `catalogue-snapshot.json`. It contains private review information. The current snapshot uses six images already in the website repository.
2. In Hostinger File Manager or SFTP, choose a private folder outside `public_html`, the repository and the deployment directory. Confirm Hostinger's build process can read it. Upload the snapshot there. Restrict access to the hosting account.
3. Add these two backend variables. The target name must match `DEPLOY_DATABASE_NAME` and the database name in the connection string.

```dotenv
INITIAL_CATALOGUE_TARGET_DATABASE=FULL_DATABASE_NAME
INITIAL_CATALOGUE_SNAPSHOT_FILE=/home/ACCOUNT/rvb-private/catalogue-snapshot.json
```

4. Choose `npm run build:backend:setup` and deploy the backend. Check the build log. First success includes `INITIALIZED`, 4 products and 79 reviews. The verification step should report 4 products, 5 SKUs and 79 reviews. A completed import returns `ALREADY_INITIALIZED` on a repeat. The receipt protects later edits.
5. If the build cannot read the private file, confirm the path and permissions. If the build uses an isolated filesystem, use the runtime procedure below. Keep the snapshot private.
6. When verified, select the normal backend build for subsequent releases, remove the two initialization settings and move the server transfer file to protected backup storage. Preserve the database receipt.

### If only the running backend can read the private file

First deploy with `npm run build:backend:migrate`. Check that the catalogue is empty and that the backend's deployed directory contains `backend/scripts`, the generated client, `shared` and tsx. Use a **one-time** Node command in an authorized hosting execution environment. Hostinger Cloud provides npm in its build environment. Ask Hostinger to confirm the supported one-time runtime execution method if your panel only offers recurring tasks.

```sh
cd /home/ACCOUNT/domains/DOMAIN/hbuilds/current/nodejs/backend
/opt/alt/alt-nodejs22/root/bin/node --env-file=/home/ACCOUNT/domains/DOMAIN/hbuilds/config/.env --conditions=react-server --import tsx scripts/initialize-catalogue.ts
```

Replace `ACCOUNT`, `DOMAIN` and the Node version with the actual values. The backend environment file must include both initialization variables. Use the same Node command with `scripts/check-deployment.ts verify` to check the resulting counts. Keep the seed out of recurring cron jobs. [Hostinger Node paths and environment files](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)

## 7. Deploy and verify each app

1. Deploy **backend** first. Open the [health endpoint](https://fantastic-darkseagreen-sheep-51.hostingersite.com/api/v1/health). Expect a successful JSON response. Open [public products](https://fantastic-darkseagreen-sheep-51.hostingersite.com/api/v1/products) and check the visible items.
2. Deploy **admin**. Open [admin login](https://sharp-darkslategray-pigeon-28.hostingersite.com/login) and use the existing administrator account. Complete MFA if enabled.
3. Open **Products → All Products**, **Inventory** and **Reviews**. After a first import expect four products, five variants, 78 approved reviews and one pending review. Check that the pending review stays private.
4. If All Products still fails, open the [signed-in product request](https://sharp-darkslategray-pigeon-28.hostingersite.com/api/catalogue/products?page=1&limit=15). Check the response code and the backend's **Runtime logs** for `[admin/catalogue/products]`. Compare the actual build commit and the counts from step 6. [Hostinger runtime logs](https://www.hostinger.com/support/how-to-use-node-js-runtime-logs-at-hostinger/)
5. Deploy **website**. Open the homepage, About, Contact, Insights and product pages. Check images and reviews on a phone and desktop. Test a fresh browser session and inspect `/robots.txt`. The temporary site should disallow indexing.
6. If this is a brand-new database with no administrator, use the [owner account setup](ADMIN_ACCOUNT_SETUP.md) in a controlled local bootstrap before transferring it. The interactive provisioning script requires a loopback database and a private terminal. The catalogue seed only creates catalogue data.

## 8. Finish the business setup

1. In admin review the company information, CMS pages, policy versions, tax, invoice and shipping settings. The catalogue snapshot does not supply these settings.
2. Set up verified SMTP and Turnstile. Check the sender address and website hostname. Configure the [ten scheduled tasks](HOSTINGER_CLOUD_STEP_BY_STEP.md#11-set-up-scheduled-tasks). Verify successful runs in the admin task history and hPanel.
3. Test the owner password-reset email. Confirm the link uses the active admin address. Check that uploads remain available after a redeployment.
4. In a separate test environment, set `ENABLE_COMMERCE=true` on the backend and website. Test cart, shipping, tax, checkout, order confirmation, tracking and Razorpay test webhooks. Confirm live settings before enabling purchases on the final site.
5. Follow the [domain and HTTPS steps](HOSTINGER_CLOUD_STEP_BY_STEP.md#12-connect-the-domains-and-enable-https). Preserve mail records and check all three certificates. Replace every temporary URL in step 5 with the correct final URL. Update the Turnstile hostname, payment webhooks and scheduled job paths. Rebuild backend, admin and website.
6. Check the final pages, login, email, stock, shipping and payment settings. Then enable `ENABLE_COMMERCE=true` on backend and website when ready for orders. Set `ALLOW_SEARCH_INDEXING=true` on the final website after checking canonical URLs and the sitemap. The temporary Hostinger domain stays excluded.
7. Complete the [website launch checklist](HOSTINGER_CLOUD_STEP_BY_STEP.md#14-final-website-checklist). Then follow the [Capacitor Android guide](CAPACITOR_ANDROID_GO_LIVE_STEP_BY_STEP.md) for mobile access, Firebase, notifications and a signed release.

## 9. If a deployment fails

| Result | Action |
| --- | --- |
| `TARGET_MISMATCH` | Compare the full name in phpMyAdmin, the connection string and the confirmation settings. |
| `CATALOGUE_NOT_EMPTY` | Keep the data. Use the verification build and inspect existing records before planning a transfer. |
| `MISSING_MIGRATION_HISTORY` or `FAILED_MIGRATION` | Check the backup and migration history with the developer before another attempt. |
| `P2021`, `P2022` or `CATALOGUE_SCHEMA_MISMATCH` | Check tables and columns against the deployed migration history. |
| `prisma` or `tsx` missing | Confirm the full root install includes development dependencies and the jobs can access tsx. |
| Startup fails or returns 502 | Check the entry file, `RVB_APP`, server port and workspace output. Check that the deployment retained the full runtime files. |
| Login works but products fail | Use the backend verification build and compare the signed-in response, logs and database name. |
| Missing images | Check `WEBSITE_URL` on admin, the website's public files and the persistent media folder. |
| Reset emails or push missing | Check SMTP or Firebase settings, scheduled job output and private file access. |

For a faulty code release, select the previous working deployment in Hostinger and verify it against the current database. Code rollback leaves database changes and new orders in place. Review the [recovery steps](HOSTINGER_CLOUD_STEP_BY_STEP.md#15-updates-backups-and-recovery) before restoring any data.
