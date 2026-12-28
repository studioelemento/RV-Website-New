import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { INITIAL_CATALOGUE_KEY, SNAPSHOT_TABLES, snapshotTable } from "../src/services/catalogue/initialization";
import { privateSnapshotPath, readPrivateSnapshot } from "../src/services/catalogue/initialization-files";
import { listAdminProducts } from "../src/services/admin/catalogue-products";
import { listAdminInventory } from "../src/services/admin/catalogue-inventory";

// Read-only checks run before any migration, including on a brand-new database.
async function main() {
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const seed = process.argv[2] === "seed";
  const verify = process.argv[2] === "verify";
  const expected = seed ? process.env.INITIAL_CATALOGUE_TARGET_DATABASE
    : process.env.DEPLOY_DATABASE_NAME || (verify ? process.env.INITIAL_CATALOGUE_TARGET_DATABASE : undefined);
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "mysql:" || !expected || decodeURIComponent(url.pathname.slice(1)) !== expected
    || (seed && process.env.DEPLOY_DATABASE_NAME && process.env.DEPLOY_DATABASE_NAME !== expected)) {
    throw new Error("TARGET_MISMATCH");
  }
  const db = getPrisma();
  try {
    const [database] = await db.$queryRaw<{ name: string; version: string }[]>`SELECT DATABASE() AS name, VERSION() AS version`;
    if (database?.name !== expected) throw new Error("TARGET_MISMATCH");
    const tables = await db.$queryRaw<{ name: string }[]>`
      SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
    `;
    // Windows MySQL can return lower-case names. Linux preserves the schema spelling.
    const names = new Set(tables.map(table => table.name.toLowerCase()));
    if (names.size && !names.has("_prisma_migrations")) throw new Error("MISSING_MIGRATION_HISTORY");
    if (names.has("_prisma_migrations")) {
      const failed = await db.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*) AS count FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL
      `;
      if (Number(failed[0]?.count)) throw new Error("FAILED_MIGRATION");
    }
    console.log("Database target verified. Engine:", database.version);
    if (verify) {
      // Exercise the same queries used by the authenticated admin pages.
      // Only totals belong in the build log.
      const products = await listAdminProducts({ page: 1, limit: 15 }, db);
      const inventory = await listAdminInventory({ page: 1, limit: 25 }, db);
      console.log("Admin catalogue queries passed.", {
        products: products.stats.totalProducts,
        skus: inventory.pagination.total,
        reviews: await db.productReview.count(),
      });
      return;
    }
    if (!seed) return;
    if (names.has("datainitialization")) {
      const receipt = await db.dataInitialization.findUnique({ where: { key: INITIAL_CATALOGUE_KEY } });
      if (receipt) {
        console.log("Catalogue already initialized. No snapshot required.");
        return;
      }
    }
    for (const model of SNAPSHOT_TABLES) {
      if (names.has(model.toLowerCase()) && await snapshotTable(db, model).count()) {
        throw new Error("CATALOGUE_NOT_EMPTY");
      }
    }
    if (process.env.NODE_ENV === "production" && !process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE) {
      throw new Error("PRIVATE_SNAPSHOT_PATH_REQUIRED");
    }
    const { snapshot } = await readPrivateSnapshot(privateSnapshotPath());
    console.log("Private snapshot verified.", {
      products: snapshot.tables.product.length,
      variants: snapshot.tables.productVariant.length,
      reviews: snapshot.tables.productReview.length,
    });
  } finally {
    await db.$disconnect();
  }
}

main().catch(error => {
  const codes = ["TARGET_MISMATCH", "MISSING_MIGRATION_HISTORY", "FAILED_MIGRATION", "CATALOGUE_NOT_EMPTY", "PRIVATE_SNAPSHOT_PATH_REQUIRED"];
  const reason = codes.includes(error?.message) ? error.message
    : /^P\d{4}$/.test(error?.code) ? error.code : "Check database connectivity, schema and private snapshot access.";
  console.error("Deployment check failed.", reason);
  process.exitCode = 1;
});
