# One-time products and reviews initialization

Implemented 27 December 2026. Source confirmed by the owner: **the current database on this computer**.

## What the existing seed/import files contain

| File | What it does |
| --- | --- |
| `backend/scripts/catalogue-data.json` | Older verified catalogue: 4 products and 78 WooCommerce reviews. It does not contain later database edits such as the extra pack-size variant or pending review. |
| `backend/scripts/catalogue-import.ts` | Local-only legacy importer. Imports the older catalogue/reviews and may backfill old descriptions. It now skips permanently when the new initialization receipt exists. |
| `backend/scripts/policy-seed.ts` | Creates/refreshes initial legal-policy drafts with existing non-overwrite checks. Does not create products, reviews or default admin credentials. |
| `backend/scripts/article-import.ts` | Imports supplied verified article data; skips when the source file is missing. |

Previously, `backend/prisma.config.ts` did not configure a Prisma seed command. It now points explicitly to the protected one-time catalogue initializer. Policy/article import and owner account provisioning remain separate operations.

## The current snapshot

The exported private snapshot contains:

- **4 products** and **5 variants**, including the current pack-size choices.
- Current prices, stock quantities, weight/dimension settings, publication/purchase flags and product content.
- Brands, categories, reusable/product attributes, variant selections, images, supporting content, specifications, SEO and related-product/slug records.
- **79 reviews: 78 approved and 1 pending**, with their original state, dates, source, names, private email where present, images, replies and moderation/reply history.

The pending review stays pending. Initialization never approves it automatically or creates fictional endorsements.

This is a catalogue snapshot, not a full business database backup. It does not copy administrators/passwords/MFA, sessions, orders, payments, shipping rules, integration secrets, enquiries, CMS pages or historical inventory movements. Stock quantities are opening balances for the new catalogue. Configure other launch prerequisites separately; importing a purchase flag does not configure shipping/tax/payment services.

## Where the private data is saved

```text
backend/.initial-data/catalogue-snapshot.json
```

The folder is ignored by Git. The JSON contains private review data: **do not commit it or put it in `public/`, `public_html`, `dist` or a customer download link**. Next.js backend tracing explicitly excludes this folder from server build artifacts. Keep a protected backup and transfer it separately to the server through SFTP/File Manager into a private folder.

The current snapshot uses website public assets and needs **no separately copied backend media files**. Those product assets already belong to the website source. If a later intentional export references uploaded backend media, the exporter also creates `.initial-data/media/`; transfer those files beside the snapshot. Their manifest is checksum-verified and different existing target files are never overwritten.

`npm run catalogue:snapshot` makes a read-only export of the owner's local `rvbrothers` database. It does not overwrite an existing snapshot. If an intentional new export is needed before first deployment, archive the previous file privately first. A changed export never resets an already initialized database.

## How “one time only” is enforced

A new additive migration, `20261227000100_initial_catalogue_receipt`, adds `DataInitialization`. The schema now has **22 migrations**.

The fixed receipt key is:

```text
initial-products-and-reviews
```

1. The initializer first checks that receipt.
2. If it exists, it returns `ALREADY_INITIALIZED`. It does not read the snapshot, restore deleted products/reviews, reset stock or alter moderation changes.
3. If it does not exist, first-run target confirmation and the private snapshot are required.
4. The target catalogue must be empty. Existing products/brands/reviews/attributes/media records cause a refusal, not a merge or overwrite.
5. All catalogue data and the receipt commit in **one database transaction**. An import failure rolls both back, so correcting a failure can be retried safely.
6. The unique receipt key serializes concurrent attempts: only one can import.

This is once **per database**, surviving restarts, deployments, new snapshot files and later catalogue edits. There is no force/reset option or public seed API. Do not delete the receipt to replay initial data. A new empty database needs its own first initialization; a full database backup should preserve the receipt.

The initializer is not attached to install, normal build, normal startup, web requests or scheduled jobs. Prisma seeding is explicitly invoked as part of the dedicated initialization command. If a deployment calls that command again after completion, only the catalogue import is skipped; normal schema migration checks still run.

## First initialization on Hostinger — fresh catalogue only

Use the [Hostinger release setup](HOSTINGER_RELEASE_SETUP.md) for the exact build command and target checks. The dedicated `build:backend:setup` command runs the steps below from the repository root. Production requires an absolute private snapshot path. The initial target check runs before migrations. The server deployment remains pending.

1. Back up the target database. Confirm that this is the intended fresh catalogue, not a database already serving real products/orders.
2. Upload `catalogue-snapshot.json` privately, for example to `/home/ACCOUNT/rvb-private/catalogue-snapshot.json`. Replace `ACCOUNT` with the real account. Transfer any accompanying `media/` folder too.
3. Set these variables in the **backend's protected deployment/initialization environment**:

```dotenv
INITIAL_CATALOGUE_SNAPSHOT_FILE=/home/ACCOUNT/rvb-private/catalogue-snapshot.json
INITIAL_CATALOGUE_TARGET_DATABASE=THE_EXACT_TARGET_DATABASE_NAME
```

4. Keep `DATABASE_URL` pointed at the intended target using its existing private configuration. The confirmation name must match both the URL's database name and `SELECT DATABASE()`; this helps avoid initializing the wrong database.
5. Ensure the source/private file is available to the chosen execution environment. Managed Hostinger builds and ordinary SSH do not necessarily have the same tooling/filesystem access. Use the supported controlled Node initialization environment; do not create an unauthenticated web route.
6. From the repository root in that environment, run:

```sh
npm run db:initialize
```

This generates the Prisma client, applies the tracked migrations, and runs the configured Prisma seed. It needs the repository source, shared files and build/CLI dependencies. It does not seed policies, articles or administrator credentials.

If migrations were already applied in a controlled backend deployment, the seed step alone is:

```sh
npm run prisma:seed
```

7. First-run output should include:

```json
{"status":"INITIALIZED","products":4,"reviews":79}
```

8. Check that the admin shows 4 products, 5 variants, 78 approved reviews and 1 pending review. Public visibility still follows the existing publication, review moderation and production feature gates.
9. A repeated seed returns:

```json
{"status":"ALREADY_INITIALIZED","products":4,"reviews":79}
```

These numbers describe the original import, not a live count after future edits.

10. After verification, remove the transferred snapshot/media package from the server if no longer needed, while keeping its protected backup. You may remove the two initialization-only settings. **Keep `DataInitialization` and its receipt**; later seed calls do not need the file or confirmation once complete.

Do not add this seed as a cron job. If the database already contains a catalogue (including a previously imported older catalogue), the command refuses it. Keep the existing data and arrange a separately reviewed data migration if newer local edits must be transferred; do not empty the live catalogue or delete records to make the initializer pass. Full database restore and this fresh-catalogue initializer are alternative paths.

## Verification completed

- Seven automated tests passed: repeat prevention even after record deletion, atomic rollback/retry, concurrent attempts, existing-data refusal, invalid snapshots/media, category ordering and media checksum/non-overwrite behavior.
- Replayed all 22 migrations on the existing designated local verification schema after confirming every catalogue table was empty. The normal application account cannot create new schemas; no permissions were broadened.
- Imported the **complete actual private snapshot** inside a rollback-only transaction and compared every included table/field with the export. All matched; no genuine review data was committed to the verification schema.
- Tested two concurrent **real `prisma db seed` commands** using fictional data: exactly one imported and the other skipped. Tested failure rollback, wrong-target refusal and repeat execution with a missing snapshot after edited stock/review state; edits remained intact.
- The retained `rvbrothers_phase11b_verify` schema now contains a permanently completed **fictional catalogue test**, alongside its pre-existing verification data. Do not reuse it for another first-import test or remove the receipt to replay it. No database was dropped.
- Applied only the new receipt-table migration to the local source database. Its 4 products, 5 variants and 79 reviews were preserved; the source catalogue was not re-seeded. No production database or customer delivery was changed.

Run the non-database tests with:

```sh
npm run test:initialization --workspace backend
```

`backend/scripts/verify-initial-catalogue.ts` is a local-only integration harness requiring an empty isolated verification catalogue. It creates/uses a dedicated test schema and never clears an existing catalogue. Do not point verification scripts at production.
