import { lstat, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import {
  SNAPSHOT_TABLES, parseCatalogueSnapshot, snapshotMediaKeys, snapshotTable,
  type CatalogueSnapshot, type SnapshotRow,
} from "../src/services/catalogue/initialization";
import { MAX_SNAPSHOT_BYTES, mediaDigest, readMediaFile } from "../src/services/catalogue/initialization-files";

async function main() {
  if (process.argv.length > 2) throw new Error("Snapshot export accepts no arbitrary path or force option.");
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/rvbrothers") {
    throw new Error("Snapshot export is restricted to the owner's local source database.");
  }
  const directory = path.resolve(".initial-data");
  const destination = path.join(directory, "catalogue-snapshot.json");
  try {
    await lstat(destination);
    throw new Error("A snapshot already exists; archive it privately before an intentional new export.");
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
  }
  const db = getPrisma();
  try {
    const tables = await db.$transaction(async tx => {
      const result = {} as CatalogueSnapshot["tables"];
      for (const name of SNAPSHOT_TABLES) {
        result[name] = JSON.parse(JSON.stringify(await snapshotTable(tx, name).findMany())) as SnapshotRow[];
      }
      return result;
    }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
    if (tables.product.some(row => /preview|fixture/i.test(String(row.sourceKey ?? "")))) {
      throw new Error("Review temporary catalogue fixtures before creating an initialization snapshot.");
    }
    const snapshot: CatalogueSnapshot = { formatVersion: 1, exportedAt: new Date().toISOString(), tables, files: [] };
    // Include catalogue assets and any other asset explicitly referenced by this
    // catalogue, not unrelated website-library uploads.
    const withoutAssets = { ...snapshot, tables: { ...tables, productMediaAsset: [] } };
    const referencedKeys = new Set(snapshotMediaKeys(withoutAssets));
    tables.productMediaAsset = tables.productMediaAsset.filter(row => row.scope === "CATALOGUE" || referencedKeys.has(String(row.storageKey)));
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const mediaRoot = path.resolve(process.env.MEDIA_STORAGE_DIR?.trim() || ".media-storage/catalogue");
    for (const key of snapshotMediaKeys(snapshot)) {
      const bytes = await readMediaFile(path.join(mediaRoot, key));
      const sha256 = mediaDigest(bytes);
      await mkdir(path.join(directory, "media"), { recursive: true, mode: 0o700 });
      try {
        await writeFile(path.join(directory, "media", key), bytes, { flag: "wx", mode: 0o600 });
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "EEXIST")) throw error;
        if (mediaDigest(await readMediaFile(path.join(directory, "media", key))) !== sha256) throw new Error("Existing snapshot media differs.");
      }
      snapshot.files.push({ storageKey: key, sha256, sizeBytes: bytes.length });
    }
    const raw = JSON.stringify(snapshot);
    if (Buffer.byteLength(raw) > MAX_SNAPSHOT_BYTES) throw new Error("Snapshot exceeds the supported size.");
    parseCatalogueSnapshot(raw);
    await writeFile(destination, raw, { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify({ status: "EXPORTED_PRIVATE_SNAPSHOT", products: tables.product.length,
      variants: tables.productVariant.length, reviews: tables.productReview.length, mediaFiles: snapshot.files.length }));
    console.log("Saved under backend/.initial-data/. Contains private review data: keep outside Git and public folders.");
  } finally { await db.$disconnect(); }
}

main().catch(() => {
  console.error("Catalogue snapshot export failed. Check local source, existing export and media files; private data was not logged.");
  process.exitCode = 1;
});
