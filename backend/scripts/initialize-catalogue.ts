import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { initializeCatalogueOnce } from "../src/services/catalogue/initialization";
import { prepareSnapshotMedia, privateSnapshotPath, readPrivateSnapshot } from "../src/services/catalogue/initialization-files";

async function main() {
  if (process.argv.length > 2) throw new Error("Initialization accepts no force, reset or arbitrary seed key.");
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const db = getPrisma();
  try {
    const result = await initializeCatalogueOnce(db, async () => {
      const file = privateSnapshotPath();
      const { raw, snapshot } = await readPrivateSnapshot(file);
      return { raw, prepareMedia: () => prepareSnapshotMedia(snapshot, file) };
    }, async () => {
      const url = new URL(process.env.DATABASE_URL ?? "");
      const name = decodeURIComponent(url.pathname.slice(1));
      if (!name || process.env.INITIAL_CATALOGUE_TARGET_DATABASE !== name) {
        throw new Error("Set INITIAL_CATALOGUE_TARGET_DATABASE to the intended database's exact name before the first run.");
      }
      const [actual] = await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
      if (actual?.name !== name) throw new Error("Unexpected initialization database target.");
    });
    console.log(JSON.stringify(result));
  } finally { await db.$disconnect(); }
}

main().catch(error => {
  const notEmpty = error instanceof Error && error.message.startsWith("INITIAL_CATALOGUE_NOT_EMPTY");
  console.error(notEmpty
    ? "Initialization refused: catalogue data already exists. Nothing was overwritten. Use a reviewed data migration instead."
    : "Initialization did not report success. Check migrations, target confirmation, private snapshot/media and the completion receipt before retrying. No private data logged.");
  process.exitCode = 1;
});
