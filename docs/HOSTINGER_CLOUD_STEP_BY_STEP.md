# Put RV Brothers online with Hostinger Cloud

Simple English guide. Checked against this project's files and official documentation on **26 December 2026**.

**This document explains deployment. No live deployment has been performed.** Hostinger screens can change. Where a screen differs, use the linked Hostinger instructions or ask their support team. Never post passwords or private keys in a support chat.

## Read this first

Follow this guide first. Then follow [Make the Capacitor Android app live](CAPACITOR_ANDROID_GO_LIVE_STEP_BY_STEP.md).

Jump to: [launch preparation](#1-know-what-still-needs-developer-preparation), [settings](#8-save-the-application-settings), [web app setup](#9-create-the-three-web-apps), [scheduled tasks](#11-set-up-scheduled-tasks), [launch checklist](#14-final-website-checklist), [troubleshooting](#16-common-problems).

There are three parts to put online:

| Part | What it does | Planned address |
| --- | --- | --- |
| Website | What customers see | `https://rvbrothers.in` |
| Backend | Saves data, checks permissions, processes business actions | `https://api.rvbrothers.in` |
| Admin | What staff use in a desktop browser | `https://admin.rvbrothers.in` |

These addresses are the deployment plan, not a statement that the new project is already running there. Use your actual domains if different. All three apps use **one business database**, through the backend. Only the backend receives database credentials.

Useful words:

- **hPanel:** Hostinger's control panel in your browser.
- **DNS:** settings that point a domain name to a server.
- **HTTPS/SSL:** the secure connection shown by the browser's padlock.
- **Environment variable:** an application setting saved in the hosting dashboard.
- **Build:** preparing the source code so the server can run it.
- **Cron job:** a small task the server runs at a set time, such as sending queued emails.
- **Staging:** a private test copy, with a separate database, used before real customers visit.

## 1. Know what still needs developer preparation

**The present development version must not be treated as an upload-and-launch release.** The following findings are based on the actual code:

| Finding | What must happen before launch |
| --- | --- |
| Website routes still call `requireSitePreview()`. Cart, checkout, orders, articles and reviews also have preview gates. | Prepare and test a production release that enables the approved features without opening development/preview routes. Simply turning every preview flag off currently hides working pages. |
| Desktop admin and backend admin authentication still depend on `ENABLE_ADMIN_PREVIEW`. | Review the production gates in both apps. Check login, forgot password and permissions under `NODE_ENV=production`. |
| `ENABLE_SITE_PREVIEW=true` forces search indexing off. | Do not use that flag as a permanent public launch workaround. Check real robots and sitemap output after the production gates are corrected. |
| The three `start` scripts explicitly use ports 3000, 3001 and 3002. | Use Hostinger's supported application port/startup settings. Setting `PORT` alone does not replace the explicit port in these scripts. |
| Uploaded images use local disk storage. | Confirm a writable folder that survives deployments and is accessible to the backend. Test an upload followed by a redeployment. |
| MFA and integration passwords may be encrypted in the existing database. | Preserve the matching encryption keys when moving data. If development used fallback keys, arrange a controlled credential migration/re-enrolment. Do not copy development fallback secrets into production. |

The relevant files are `website/src/lib/preview.ts`, `website/src/lib/seo.ts`, `website/src/lib/cart-preview.ts`, `admin/src/lib/backend-relay.ts`, `backend/src/security/admin-config.ts`, the `backend/src/http/` guards, and each app's `package.json`.

**These are launch checks, not changes implemented by this documentation task.** Complete them in a reviewed release before accepting live orders. Do not set `NODE_ENV=development` on the live server to bypass them.

## 2. Get the accounts and information ready

1. Sign in to your Hostinger account.
2. Open your Cloud hosting plan.
3. Check that your plan has room for three Node.js web apps, the database and the scheduled tasks below. A private staging copy needs additional capacity.
4. Confirm you can manage DNS for your domain.
5. Make sure the latest approved source code is in a private Git repository. This includes `shared/`, the root `package.json`, root `package-lock.json`, all three web apps, and all migrations. Uncommitted changes on this computer do not appear in a Git deployment.
6. Keep Hostinger, domain, email, Razorpay and Firebase account access available. Do not give every service the same password.

Ask Hostinger support these specific questions if the answer is unclear in your plan:

> I have an npm-workspaces repository with three Next.js apps and a shared folder. Can each app be deployed from the repository root, with its own build output and startup command? I need Node 22.13 or later in the 22.x line, or Node 24, a MySQL/MariaDB database, ten finite Node cron jobs, and a private persistent disk folder for uploaded images and a server credential. Please confirm the application port, the Node cron executable, deployment paths and which folders survive redeployment.

Use **managed Node.js web apps**, rather than uploading the project as a PHP/HTML site. Hostinger supports separate applications from a monorepo; each counts against the plan's website allowance. Keep the repository root available for this project's shared code and lockfile. [Hostinger monorepo instructions](https://www.hostinger.com/support/how-to-deploy-monorepos-with-npm-yarn-or-pnpm-on-hostinger/).

## 3. Make backups before changing anything

Do this on your computer and for any website already using the domain:

1. Back up the source version you intend to release. Record its Git commit.
2. Export the existing business database, including its `_prisma_migrations` table. Keep the export private and encrypted.
3. Back up uploaded media. The backend uses `MEDIA_STORAGE_DIR`, or `backend/.media-storage/catalogue` when started from `backend/` without that setting. Use the actual configured folder; a database export does not contain image files.
4. Save the matching encryption keys in a password manager or encrypted backup. Do not put them in the repository or in this guide.
5. Save the current domain's DNS records, especially email records: MX, SPF, DKIM and DMARC.
6. If an older site is already online, keep a restorable copy of its files and database. Check whether product images still use its `/wp-content/uploads/` URLs. Those image URLs must remain available or be migrated before replacing the old site.

Do not publish development sample orders, sample customers or test enquiries. Have the developer identify the genuine business data to move. Do not delete records by guessing from their names.

## 4. Create a private staging copy first

1. Pick staging addresses, for example `staging.rvbrothers.in`, `api-staging.rvbrothers.in` and `admin-staging.rvbrothers.in`.
2. Use a separate database and separate test credentials.
3. Set `ALLOW_SEARCH_INDEXING=false` on the staging website.
4. Restrict access to the staging site using a hosting-supported access control. A hidden URL or `noindex` is not access control. Confirm the restriction works with the API/admin connections.
5. Keep payments in Test mode. Use an email sandbox or owner-only test mailbox.
6. Keep automatic email and push delivery disabled until copied queues have been reviewed. A copied database may contain old pending messages and device registrations.

Do the remaining steps on staging first. Repeat them for production only after the checks pass and the owner approves the launch.

## 5. Create the Hostinger database

1. In hPanel, open the backend website's dashboard and find **Databases**.
2. Open the Hostinger MySQL database option. Create a database, or assign one from the plan.
3. Create a dedicated database user and a strong password. Save the full names shown by Hostinger; they may contain your account prefix.
4. Record the database host and port. Follow Hostinger's connection details; their current Node.js instructions use `127.0.0.1` for a database on the same hosting account.
5. Ask the developer to confirm the database version and `utf8mb4` character support on a staging import.

The backend connection has this **example format**, with private values supplied only in hosting settings:

```text
mysql://DATABASE_USER:URL_ENCODED_PASSWORD@DATABASE_HOST:3306/DATABASE_NAME
```

Reserved characters in the user/password must be URL-encoded by the developer. Use `mysql://` for Prisma. Add certificate-verified TLS settings only when supported by the actual database connection; do not copy a TLS option blindly.

Source: [Connect Hostinger MySQL to Node.js](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/). This project already has its database connection code; do not add the tutorial's sample connection code or a second database library.

## 6. Choose how to move the data

### Option A — Keep the existing products, pages and settings

Use this when the local project already contains the business information you want to launch.

1. Have the developer export the selected database with both structure and data, including `_prisma_migrations`. MySQL Workbench's **Server → Data Export** is one way to make a self-contained SQL export.
2. In Hostinger, open phpMyAdmin for the new, empty target database.
3. Confirm the selected database name. Import the reviewed SQL file using **Import**. For large files, ask Hostinger for the supported import method.
4. If the import reports an unsupported MySQL collation or SQL error on MariaDB, stop. Have the developer correct and test the export on staging. Do not keep importing over a partly restored production database.
5. Copy the matching media files into the permanent media folder described in step 7, keeping filenames unchanged.
6. Preserve the matching encryption keys. If they are missing or were development defaults, complete the controlled credential migration before login/integrations are tested.
7. Check migration status and apply only pending reviewed migrations as described in step 10.
8. Check products, stock, pages, settings and administrator accounts against the source copy. Review old payment settings, queued emails and device registrations before enabling delivery.

Do not also run catalogue/policy seeds automatically. Restoring the existing database and starting a fresh database are different paths.

### Option B — Start with a completely new database

1. Leave the new target database empty.
2. Apply the tracked migrations in step 10.
3. Have the developer run only the approved initial policy/catalogue imports from `backend/package.json`, then review and publish the resulting content. Migrations do not create all business content or an owner account.
4. The current `admin:provision` script is interactive and **refuses non-local database hosts**. Follow [owner account setup](ADMIN_ACCOUNT_SETUP.md) for a controlled local bootstrap, or arrange an approved secure provisioning method. Do not assume it can be run against a remote database or inside an unattended build.
5. Use `services.rvgroup@gmail.com` for the intended owner account. Enter its password privately, never in a build command.

If there is already an owner account in a restored database, keep it; do not create another Super Admin merely because hosting changed.

## 7. Prepare permanent storage and private server files

Have the developer and Hostinger confirm these paths for your account. The following are examples, not folders guaranteed to exist:

| Item | Example location | Who needs it |
| --- | --- | --- |
| Uploaded media | `/home/ACCOUNT/rvb-media` | Backend process |
| Firebase service-account JSON | `/home/ACCOUNT/rvb-private/firebase-admin.json` | Backend and push cron only |
| Cron wrapper | `/home/ACCOUNT/rvb-private/run-job.sh` | Hostinger cron |

1. Create the folders using Hostinger's supported file manager/SFTP access.
2. Keep private files outside all public document roots and outside folders replaced during deployment.
3. Give the application only the permissions it needs. The private JSON should be readable only by the account/process that needs it; do not use public read access or `777` permissions.
4. Set backend `MEDIA_STORAGE_DIR` to the confirmed absolute Linux path.
5. Upload existing media into that folder. The normal website media relay can serve it; leave `MEDIA_PUBLIC_BASE_URL` unset unless a developer has configured and tested a separate media origin.
6. Once staging works, upload a test image, redeploy, and check the same image still opens.
7. Confirm backups include this folder and the private configuration. Do not assume a deployment rollback restores uploads.

If managed hosting cannot provide this persistence/access arrangement, resolve the storage deployment plan before launch. Do not keep live uploads only inside a temporary build folder.

## 8. Save the application settings

In each Hostinger Node.js application's setup/redeployment screen, open **Environment variables**. Add the settings for that app only. Use the real staging addresses during staging, and the real production addresses during production.

### Website settings

| Name | Production value/purpose |
| --- | --- |
| `NODE_ENV` | `production` |
| `NEXT_PUBLIC_SITE_URL` | `https://rvbrothers.in` |
| `WEBSITE_URL` | `https://rvbrothers.in` |
| `API_BASE_URL` | `https://api.rvbrothers.in` |
| `ADMIN_URL` | `https://admin.rvbrothers.in` |
| `ALLOW_SEARCH_INDEXING` | `false` until approved launch; then `true` after the production gates and SEO checks pass |
| `NEXT_PUBLIC_CAPTCHA_PROVIDER` | `turnstile`, when this integration is enabled |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | The public live site key if using this fallback; never the secret key |

### Admin settings

| Name | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `API_BASE_URL` | `https://api.rvbrothers.in` |
| `ADMIN_URL` | `https://admin.rvbrothers.in` |

The production feature gates from step 1 must be resolved for both apps. The old advice to turn every preview flag off is not enough to launch the current source.

### Backend settings

| Name | What to enter |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | The private Hostinger database connection |
| `WEBSITE_URL` | `https://rvbrothers.in` |
| `ADMIN_URL` | `https://admin.rvbrothers.in` |
| `BACKEND_PUBLIC_URL` | `https://api.rvbrothers.in` |
| `MEDIA_STORAGE_DIR` | The confirmed persistent folder from step 7 |
| `ADMIN_SESSION_SECRET` | A strong randomly generated secret; use 64 or more characters |
| `ADMIN_MFA_ENCRYPTION_KEY` | Matching existing key when moving data; otherwise a new random 64-character hexadecimal key |
| `INTEGRATION_ENCRYPTION_KEY` | Matching existing key when moving data; otherwise a separate new random 64-character hexadecimal key |
| `RATE_LIMIT_SALT` | A private random value for rate-limit hashing |
| `TRACKING_OTP_SECRET` | A private random value for tracking verification |
| `ADMIN_SESSION_IDLE_MINUTES` | `30`, unless an approved policy changes it |
| `ADMIN_SESSION_ABSOLUTE_HOURS` | `12`, unless an approved policy changes it |
| `ENABLE_MOBILE_ADMIN` | `true` when enabling the mobile admin service |
| `ENABLE_ADMIN_PUSH` | Initially `false`; `true` after queue review and owner-approved push testing |
| `ENABLE_ADMIN_FCM_PUSH` | `true` once the protected Firebase credential is installed |
| `ADMIN_FCM_PROJECT_ID` | `rv-brothers-admin-2026` for the existing Firebase project |
| `ADMIN_FCM_SERVICE_ACCOUNT_FILE` | Confirmed private Linux path to the server credential |

Have the developer generate new secrets privately for a fresh database. Never use examples, an online key generator, or the same value for different secrets. When moving an existing database, do not replace encryption keys without a migration plan. Changing session signing material may sign devices out; users must sign in again normally.

Additional business settings:

- Set the verified supplier state through the existing tax configuration, or `SUPPLIER_GST_STATE_CODE` where appropriate. Do not treat `PREVIEW_SUPPLIER_STATE_CODE` as a production tax setting.
- Configure Turnstile, SMTP and Razorpay through the existing encrypted integrations screen where possible.
- If SMTP environment fallback is needed, the supported names are `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS_MODE`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` and optional `SMTP_REPLY_TO`. Use your provider's actual settings.
- Do not enable development OTP echo, test CAPTCHA keys or mock payment behavior on the public site.
- Set `TRUST_PROXY_HEADERS=true` only after the developer verifies Hostinger's trusted proxy handling.
- `POLICIES_OWNER_APPROVED=true` is appropriate only after actual owner approval of the policies.

Only public values belong in `NEXT_PUBLIC_*` or `VITE_*`. Database passwords, SMTP passwords, payment secrets and private JSON keys never belong there. Rebuild/redeploy when changing settings compiled into the browser bundle. Do not overwrite local development `.env` files with production database credentials.

## 9. Create the three web apps

Current Hostinger flow: **Websites → Add website → I need a new site → Web app**, then connect the repository or upload an archive. A temporary domain can be used first. [Hostinger web app setup](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/).

1. Create the **backend** app first, followed by admin, then website.
2. Connect only the intended private repository and release branch. Review automatic deployment behavior: an approved branch push may trigger a deployment. Keep unfinished work off that branch.
3. Choose **Node.js**, **npm**, and **Next.js**. The backend is also a Next.js app; do not select a static React preset for it.
4. Choose Node **22.x with version 22.13 or later**, or **24.x**. Do not choose 18 or 20 for this project.
5. Keep **Root directory** at the repository root, normally `./`. The apps import sibling `shared/` files and use a root lockfile.
6. Install from the repository root with `npm ci --include=dev` if an install command can be set. Build tools and the current scheduled scripts need development dependencies. Confirm the actual deployment retains the required tooling.
7. Use the per-app build and output settings below. If the screen only offers package scripts rather than a custom command, have the developer add reviewed deployment scripts and test them on staging. Do not choose the root `build` script by mistake: it builds all three apps with one environment.

| App | Build command, run from repository root | Build output |
| --- | --- | --- |
| Backend | `npm --workspace backend run build` | `backend/.next` |
| Admin | `npm --workspace admin run build` | `admin/.next` |
| Website | `npm --workspace website run build` | `website/.next` |

Keep the shared files, Next configuration, runtime dependencies and website `public/` assets available. `.next` is the build output setting, not a complete manually uploadable replacement for the project. Do not choose `out` or `dist` for these apps. [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting).

### Startup commands — developer check required

The existing local scripts are not suitable to copy blindly into managed hosting. If Hostinger exposes a custom startup command **and it runs from the repository root**, these commands avoid the local port scripts:

```sh
# Backend app only; npm selects this workspace's installed Next.js
npm exec --workspace backend -- next start --hostname 0.0.0.0 --port "${PORT:-3000}"
```

```sh
# Admin app only
npm exec --workspace admin -- next start --hostname 0.0.0.0 --port "${PORT:-3000}"
```

```sh
# Website app only
npm exec --workspace website -- next start --hostname 0.0.0.0 --port "${PORT:-3000}"
```

These are Linux hosting commands, not Windows PowerShell commands. npm runs Next.js in the selected workspace, so this works whether dependencies are hoisted or installed inside that workspace. Use the existing installed package; do not approve downloading a missing runtime package during startup. [npm workspace execution](https://docs.npmjs.com/cli/v11/commands/npm-exec/). Each separate managed app uses its own platform port; visitors use HTTPS without `:3000`, `:3001` or `:3002`. Hostinger's troubleshooting guide expects port 3000; confirm any supplied `PORT` with their panel/support. [Hostinger build and port troubleshooting](https://www.hostinger.com/support/fix-failed-to-build-application-error-hostinger-node-js/).

If the Next.js preset manages startup automatically, confirm that it starts the selected workspace, rather than the root project. If the screen asks for a JavaScript entry file, do not invent `server.js`: this repository does not currently build a standalone server. Resolve the preset/entry arrangement on staging with the developer and Hostinger.

If you use a ZIP upload instead of Git, include the source and lockfiles, and exclude `.env*` secrets, private credentials, database dumps, caches, `node_modules`, `.next`, `.git`, Android builds and private media backups. Do not upload the entire working folder unfiltered.

## 10. Apply the database migrations

This part needs the developer. It changes the target database: confirm its name, take a backup, and obtain approval before production execution. Only one controlled deployment step should apply migrations, normally the backend step.

The current repository contains **21 migration folders**, including `20261223000100_android_admin`. Count the actual release's folders again if deploying a later version.

Run these commands **from the repository root in a supported deployment/build environment** with the target database environment loaded:

```sh
npm --workspace backend run prisma:validate
npm --workspace backend run prisma:generate
npm --workspace backend run prisma:deploy
npm --workspace backend run prisma:status
```

Expected result: no failed or pending migrations and the status reports that the database schema is up to date. `migrate status` compares migration history; it does not prove the database has no manually introduced schema drift. The actual target database still needs verification.

On Hostinger Cloud, **do not assume `npm` can be run over ordinary SSH**. The current platform runs npm during deployment. The developer can arrange a controlled backend build command that validates, applies the approved migrations, checks status and builds the backend, with each step stopping on failure. Keep automatic deployments controlled and never put migrations in the frontend builds. [Hostinger Prisma deployment](https://www.hostinger.com/support/how-to-deploy-prisma-apps-on-hostinger-node-js-hosting/).

For a restored database, preserve the imported `_prisma_migrations` table and apply only migrations not already recorded. If migration history is missing or inconsistent, stop for a developer review. Do not use `db push`, `migrate reset`, `migrate dev`, or manually mark migrations applied to hide an error. Prisma 7's production command is `migrate deploy`; it does not generate the client, which is why client generation is separate. [Prisma production migration guidance](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production).

This project uses Prisma 7.10.1 with the MariaDB driver adapter and the `prisma-client` generator. Do not copy older Prisma engine/binary-target examples or downgrade Prisma just because a generic hosting tutorial uses Prisma 6.

## 11. Set up scheduled tasks

**Do not skip this.** Without these tasks, queued password-reset emails, enquiry replies, automatic notifications and other maintenance may not run.

Open the **backend** app's dashboard, then **Advanced → Cron Jobs**. The current Hostinger Node cron system uses UTC, limits a job to 30 minutes, and does not automatically inherit the web app's environment variables. Commands must be at most 255 characters and cannot contain `%`. Load the private environment file explicitly and use a short wrapper command. [Hostinger Node cron instructions](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/).

### Developer: prepare one short wrapper

1. Find the current deployed repository in File Manager. Newer deployments normally use `domains/DOMAIN/hbuilds/current/nodejs`. Confirm the actual layout and that `backend/`, `shared/` and dependencies exist inside it.
2. Find the protected backend environment file. Hostinger documents `domains/DOMAIN/hbuilds/config/.env`; confirm it contains the same backend settings, and remains private.
3. Confirm the Node executable matches the app's selected version. For Node 22, Hostinger currently documents `/opt/alt/alt-nodejs22/root/bin/node`.
4. Save the following as a **Linux-line-ending** file named `run-job.sh` in the private persistent folder. Replace all example paths before use. This is a deployment example, not a wrapper already installed in the repository or server.

```sh
#!/bin/sh
set -eu
APP_ROOT="/home/ACCOUNT/domains/api.rvbrothers.in/hbuilds/current/nodejs"
ENV_FILE="/home/ACCOUNT/domains/api.rvbrothers.in/hbuilds/config/.env"
NODE_BIN="/opt/alt/alt-nodejs22/root/bin/node"
cd "$APP_ROOT/backend"
exec "$NODE_BIN" --env-file="$ENV_FILE" --conditions=react-server --import tsx scripts/run-scheduled-job.ts "$1"
```

5. Confirm this environment is the **backend** environment, not the website environment. Confirm `tsx`, the generated Prisma client and shared imports resolve in the deployed copy.
6. Test the wrapper on staging before scheduling it. Review queue contents first: a notification job may send real messages if pointed at the wrong database.
7. In the cron screen, use a **Custom** command that can call the shell wrapper. If it pre-fills Node, switch to the supported custom command option rather than passing the shell file to Node. Ask support if that option is absent.

Example command for the push task:

```sh
/bin/sh /home/ACCOUNT/rvb-private/run-job.sh process-admin-push
```

Create one scheduled task for each row, replacing only the job name at the end of that command:

| Job name | Schedule in UTC | Why it is needed |
| --- | --- | --- |
| `process-admin-push` | `* * * * *` | Send queued mobile administrator alerts |
| `process-notifications` | `*/2 * * * *` | Send queued emails, including password resets and enquiry replies |
| `expire-reservations` | `*/5 * * * *` | Release expired unpaid stock reservations |
| `reconcile-payments-webhooks` | `*/5 * * * *` | Identify payment-webhook records needing attention |
| `publish-scheduled-articles` | `*/5 * * * *` | Publish due articles |
| `cleanup-tracking-tokens` | `15 * * * *` | Remove expired tracking verification records |
| `cleanup-rate-limits` | `30 * * * *` | Remove expired request-limit records |
| `cleanup-admin-challenges` | `45 * * * *` | Remove expired authentication challenges |
| `reconcile-refunds` | `0 */2 * * *` | Check refund deadlines; this does not automatically issue refunds |
| `cleanup-carts-and-privacy` | `30 20 * * *` | Daily cleanup at 02:00 India time |

The last schedule deliberately converts 02:00 India time to UTC. The source's suggested `0 2 * * *` would instead run at 07:30 India time when interpreted as UTC.

Check the first execution in cron output and in the admin scheduled-task history, where available under notification settings. Confirm successful runs continue **after redeployment**, without duplicate schedulers. Keep logs private; they can contain operational information. Do not add a public unauthenticated cron URL as a shortcut; this project uses the existing finite CLI tasks.

## 12. Connect the domains and enable HTTPS

After staging passes and the owner approves the production change:

1. Deploy the approved production apps with their final environment settings.
2. In hPanel, connect each app to its final domain: root website, `api` subdomain and `admin` subdomain.
3. Follow Hostinger's displayed DNS instructions at the provider that currently manages DNS. Use the actual IP/records shown, not an IP copied from a tutorial.
4. Preserve existing email MX, SPF, DKIM and DMARC records. If changing nameservers, copy the necessary records into the new DNS zone before switching.
5. Check `www` points/redirects to the intended canonical website. Check conflicting old A/AAAA records with the provider before changing them.
6. Wait for DNS and automatic SSL activation. Open all three addresses using `https://`. Do not accept certificate warnings or disable certificate checks.
7. Recheck the website/admin/backend URLs saved in settings, and redeploy where build-time values changed. Configure CAPTCHA hostnames and payment webhooks for these exact addresses.

Hostinger's domain connection flow and automatic certificate behavior are described in [Connect a custom domain](https://www.hostinger.com/support/how-to-connect-a-custom-domain-to-a-node-js-application/). Keep the old site recoverable during the switch.

## 13. Check admin access, email and payments

### Administrator and password recovery

1. Open `https://admin.rvbrothers.in/login`.
2. Sign in as `services.rvgroup@gmail.com` using the existing owner password. Do not invent a new password in the database.
3. If MFA is ON, enter the authenticator code or use an unused recovery code. If it is OFF, the account uses email/password. The account owner controls this in **My Account → Two-Factor Authentication**. Save recovery codes privately when enrolling.
4. Configure SMTP in the existing integrations screen. Use a verified sending address and the provider's correct TLS/authentication settings. The Gmail administrator email is the recipient; it is not automatically a working SMTP configuration.
5. Send a test email to the owner's mailbox. Check spam and sender verification.
6. On the sign-in page, choose **Forgot password**, enter the owner email and submit once. The generic response does not prove delivery.
7. Wait for the email task to run. Check the email arrives at `services.rvgroup@gmail.com`, and its link uses the **live admin domain**, not localhost. Test completion only in an owner-approved session, since it changes the password.
8. Verify expired/reused links fail, normal sign-in works again, and MFA still follows the account's setting. Never bypass MFA to test recovery.

See [Admin password recovery](ADMIN_PASSWORD_RECOVERY.md) for the implemented flow and its limits.

### Business setup and payments

1. Review company details, policies, supplier GST configuration, invoice settings and shipping slabs.
2. Review product prices and stock. Positive weight is required for purchasable SKUs; dimensions are optional under the approved workflow.
3. Confirm the published policy versions have actual owner approval.
4. Configure the live Turnstile hostname and keys through the existing integration.
5. On staging, use Razorpay **Test** mode to check checkout, payment confirmation, duplicate webhook handling, order status and email delivery.
6. The existing webhook paths are `/api/v1/webhooks/razorpay/test` and `/api/v1/webhooks/razorpay/live` on the backend domain. Use the matching provider mode and its matching configured secret; do not mix them.
7. Only after owner approval, configure the genuine Live integration and verify provider webhook delivery on the production URL. Any real payment/refund test requires explicit owner approval.
8. Keep buying disabled for products that do not meet the existing activation requirements. Do not bypass them to make the site appear ready.

## 14. Final website checklist

Record the result of each item before telling customers the new site is live:

- [ ] Backend `https://api.rvbrothers.in/api/v1/health` responds successfully. This is an application health response, **not** proof that database, mail or payments work.
- [ ] Homepage, About, business pages, products, product detail, cart, checkout and tracking work on desktop and mobile.
- [ ] Restored products, stock, pages and uploaded images match the approved source.
- [ ] Images still work after a redeployment, including any legacy image URLs.
- [ ] Admin sign-in, the account's MFA preference and owner password recovery work.
- [ ] A permitted mobile administrator can sign in; unauthorized users cannot read or change records.
- [ ] Product stock updates and other business mutations have been tested on staging without changing genuine business records.
- [ ] All ten scheduled tasks run successfully and continue after redeployment.
- [ ] Email and owner-approved push tests reach their intended recipients only.
- [ ] Payment mode, shipping, tax, invoices and webhook behavior are verified.
- [ ] Private pages and authenticated API responses are not cached by a CDN. Do not enable blanket page caching on admin, cart, checkout, tracking, auth or API routes.
- [ ] Cookie choices work; optional analytics do not run before the required consent.
- [ ] Website `robots.txt` and `sitemap.xml` contain the intended live URLs and indexing policy. Check actual output; setting `ALLOW_SEARCH_INDEXING=true` cannot override the current preview guard.
- [ ] Admin/API remain excluded from search results and enforce authentication. `noindex` alone does not protect data.
- [ ] Backups are enabled for database, persistent media and private configuration, and a staging restore has been tested.

**Website launch is complete only after the production release checks pass on Hostinger.** Continue with the Android guide after the live backend and admin are ready.

## 15. Updates, backups and recovery

For each future update:

1. Test the change on staging with the same Node/database setup.
2. Save the current release identifier and back up database/media/configuration.
3. Review pending migration SQL and compatibility with the currently installed app versions.
4. Deploy backend changes before frontends/app updates that require them. Apply migrations once in the controlled backend step.
5. Deploy admin and website from the matching approved version.
6. Repeat health, login, media, cron and important customer-flow checks.
7. Keep existing signing/encryption keys unless a separately planned rotation is required.

If something fails, pause the rollout. Restore a known-good code deployment using Hostinger's supported rollback/redeployment controls, then retest. A code rollback does **not** undo database migrations, queued messages, payments or uploads. Have the developer check schema compatibility before rolling code back. A database restore needs owner approval and a plan for any orders received since the backup; do not overwrite new orders automatically.

## 16. Common problems

| What you see | What to check |
| --- | --- |
| Build cannot find `@shared` or the lockfile | Root directory must include the entire npm workspace repository. |
| `prisma` or `tsx` is missing | Build/job dependencies were omitted or removed. Confirm the deployment's install and packaging settings. |
| App builds but gives 502/start errors | Correct workspace startup, platform port, runtime dependencies and build logs. Local 3001/3002 scripts may be the cause. |
| Main pages return 404 | Current production preview gates may still be active; see step 1. |
| Admin login returns 404 | Check both desktop/admin backend gates, then the exact API/admin URLs. |
| Encryption/MFA/integration errors after import | Restored database may not match its encryption keys. Do not generate replacements over existing encrypted data. |
| Images disappear after deployment | Media was stored in the replaced release folder, or the permanent folder/permissions are wrong. |
| Forgot password says submitted, but no email arrives | Check account email, SMTP, queued job results and spam. A generic success message is intentional. |
| Mobile push never arrives | Follow the backend flags, Firebase and cron checks in the Android guide. |
| Cron says module/config not found | Check `current` deployment path, working directory, `tsx`, generated client, explicit environment file and Node version. |
| The app works locally but not on Hostinger | Read build and application logs; reproduce with `NODE_ENV=production` on staging. Do not disable production safeguards. |

Developer references: [technical deployment runbook](HOSTINGER_DEPLOYMENT_RUNBOOK.md), [scheduled-task reference](HOSTINGER_CRON_CONFIGURATION.md), [Capacitor implementation](CAPACITOR_ADMIN_APP.md), [27 December dependency security update](DEPENDENCY_SECURITY_UPDATE.md).
