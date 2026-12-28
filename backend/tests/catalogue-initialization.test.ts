import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "../src/generated/prisma/client";
import {
  INITIAL_CATALOGUE_KEY, SNAPSHOT_TABLES, initializeCatalogueOnce, parseCatalogueSnapshot, sortCategories,
  type CatalogueSnapshot, type SnapshotRow,
} from "../src/services/catalogue/initialization";
import { mediaDigest, prepareSnapshotMedia, privateSnapshotPath } from "../src/services/catalogue/initialization-files";

function fixture(): CatalogueSnapshot {
  const tables = Object.fromEntries(SNAPSHOT_TABLES.map(name => [name, []])) as unknown as CatalogueSnapshot["tables"];
  tables.brand = [{ id: "brand", name: "Fictional brand" }];
  tables.product = [{ id: "product", name: "Fictional product" }];
  tables.productVariant = [{ id: "variant", sku: "SAMPLE-PACK5", stockQuantity: 7 }];
  tables.productReview = [{ id: "review", status: "PENDING", body: "Synthetic review", email: "reviewer@example.invalid" }];
  return { formatVersion: 1, exportedAt: "2026-12-27T00:00:00.000Z", tables, files: [] };
}

function memoryDatabase() {
  let tables = fixture().tables;
  for (const name of SNAPSHOT_TABLES) tables[name] = [];
  let receipt: { key: string; productCount: number; reviewCount: number } | null = null;
  let failAt: string | null = null;
  let tail = Promise.resolve();
  const db = {
    dataInitialization: { findUnique: async () => receipt },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => {
      const preceding = tail;
      let release!: () => void;
      tail = new Promise<void>(resolve => { release = resolve; });
      await preceding;
      const working = structuredClone(tables);
      let nextReceipt = receipt;
      const tx: Record<string, unknown> = { dataInitialization: { create: async ({ data }: { data: typeof receipt }) => {
        if (receipt) throw Object.assign(new Error("Unique receipt"), { code: "P2002" });
        nextReceipt = data;
      } } };
      for (const name of SNAPSHOT_TABLES) tx[name] = {
        count: async () => working[name].length,
        createMany: async ({ data }: { data: SnapshotRow[] }) => {
          if (failAt === name) throw new Error("Synthetic insert failure");
          working[name].push(...structuredClone(data));
        },
      };
      try {
        const result = await work(tx);
        tables = working; receipt = nextReceipt;
        return result;
      } finally { release(); }
    },
  } as unknown as PrismaClient;
  return { db, tables: () => tables, receipt: () => receipt, fail: (name: string | null) => { failAt = name; } };
}

test("initial import preserves stock/review state and completed runs never read the snapshot again", async () => {
  const memory = memoryDatabase();
  const result = await initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(fixture()) }), async () => {});
  assert.equal(result.status, "INITIALIZED");
  assert.equal(memory.receipt()?.key, INITIAL_CATALOGUE_KEY);
  assert.equal(memory.tables().productReview[0].status, "PENDING");
  assert.equal(memory.tables().productReview[0].email, "reviewer@example.invalid");
  assert.equal(memory.tables().productVariant[0].stockQuantity, 7);
  memory.tables().productVariant[0].stockQuantity = 99;
  memory.tables().productReview[0].status = "REJECTED";
  const replay = await initializeCatalogueOnce(memory.db, async () => { throw new Error("Must not load data"); }, async () => { throw new Error("Must not reconfigure target"); });
  assert.equal(replay.status, "ALREADY_INITIALIZED");
  assert.equal(memory.tables().productVariant[0].stockQuantity, 99);
  assert.equal(memory.tables().productReview[0].status, "REJECTED");
  for (const name of SNAPSHOT_TABLES) memory.tables()[name] = [];
  assert.equal((await initializeCatalogueOnce(memory.db, async () => { throw new Error("Must not restore deleted rows"); }, async () => {})).status, "ALREADY_INITIALIZED");
  assert.equal(memory.tables().product.length, 0);
});

test("a failed import rolls back data and its receipt and can safely retry", async () => {
  const memory = memoryDatabase(); memory.fail("productReview");
  await assert.rejects(initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(fixture()) }), async () => {}));
  assert.equal(memory.receipt(), null);
  assert(SNAPSHOT_TABLES.every(name => !memory.tables()[name].length));
  memory.fail(null);
  assert.equal((await initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(fixture()) }), async () => {})).status, "INITIALIZED");
});

test("concurrent initializers commit exactly one import", async () => {
  const memory = memoryDatabase();
  const results = await Promise.all([1, 2].map(() => initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(fixture()) }), async () => {})));
  assert.deepEqual(results.map(result => result.status).sort(), ["ALREADY_INITIALIZED", "INITIALIZED"]);
  assert.equal(memory.tables().product.length, 1);
});

test("an existing catalogue is never merged, overwritten or marked complete", async () => {
  const memory = memoryDatabase();
  memory.tables().brand.push({ id: "existing", name: "Existing business data" });
  await assert.rejects(initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(fixture()) }), async () => {}), /INITIAL_CATALOGUE_NOT_EMPTY/);
  assert.equal(memory.receipt(), null);
  assert.equal(memory.tables().brand[0].name, "Existing business data");
  assert.equal(memory.tables().product.length, 0);
});

test("invalid tables, review states, nested fields and mismatched media manifests fail closed", async () => {
  const extra = fixture(); Object.assign(extra.tables, { adminUser: [] });
  assert.throws(() => parseCatalogueSnapshot(JSON.stringify(extra)));
  const invalid = fixture(); invalid.tables.productReview[0].status = "PUBLISHED";
  assert.throws(() => parseCatalogueSnapshot(JSON.stringify(invalid)));
  const nested = fixture(); Object.assign(nested.tables.product[0], { admin: { id: "not-allowed" } });
  assert.throws(() => parseCatalogueSnapshot(JSON.stringify(nested)));
  const media = fixture(); media.tables.productImage = [{ source: "BACKEND_MEDIA", storageKey: "photo.webp" }];
  const memory = memoryDatabase();
  await assert.rejects(initializeCatalogueOnce(memory.db, async () => ({ raw: JSON.stringify(media) }), async () => {}), /manifest/);
  assert.equal(memory.receipt(), null);
});

test("category insertion orders parents first and rejects cycles", () => {
  assert.deepEqual(sortCategories([{ id: "child", parentId: "parent" }, { id: "parent", parentId: null }]).map(row => row.id), ["parent", "child"]);
  assert.throws(() => sortCategories([{ id: "child", parentId: "parent" }, { id: "parent", parentId: "child" }]));
});

test("media is hash-checked and never overwrites different data; public snapshot paths are rejected", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "rvb-init-"));
  const oldStorage = process.env.MEDIA_STORAGE_DIR;
  const oldSnapshot = process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE;
  try {
    const bytes = Buffer.from("synthetic-image-bytes");
    const snapshot = fixture(); snapshot.files = [{ storageKey: "test.webp", sha256: mediaDigest(bytes), sizeBytes: bytes.length }];
    await mkdir(path.join(directory, "media"));
    await writeFile(path.join(directory, "media", "test.webp"), bytes);
    process.env.MEDIA_STORAGE_DIR = path.join(directory, "persistent");
    await prepareSnapshotMedia(snapshot, path.join(directory, "snapshot.json"));
    await prepareSnapshotMedia(snapshot, path.join(directory, "snapshot.json"));
    await writeFile(path.join(directory, "persistent", "test.webp"), "existing-different-data");
    await assert.rejects(prepareSnapshotMedia(snapshot, path.join(directory, "snapshot.json")), /overwrite/);
    assert.equal(await readFile(path.join(directory, "persistent", "test.webp"), "utf8"), "existing-different-data");
    snapshot.files[0].sha256 = "0".repeat(64);
    await assert.rejects(prepareSnapshotMedia(snapshot, path.join(directory, "snapshot.json")), /checksum/);
    process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE = path.join(directory, "public", "snapshot.json");
    assert.throws(() => privateSnapshotPath(), /public/);
  } finally {
    if (oldStorage === undefined) delete process.env.MEDIA_STORAGE_DIR; else process.env.MEDIA_STORAGE_DIR = oldStorage;
    if (oldSnapshot === undefined) delete process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE; else process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE = oldSnapshot;
    assert.equal(path.dirname(directory), path.resolve(tmpdir()));
    assert(path.basename(directory).startsWith("rvb-init-"));
    await rm(directory, { recursive: true, force: true });
  }
});
