import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseOptions } from "../src/config/database";
import {
  INITIAL_CATALOGUE_KEY, SNAPSHOT_TABLES, initializeCatalogueOnce, snapshotTable, type CatalogueSnapshot,
} from "../src/services/catalogue/initialization";
import { readPrivateSnapshot } from "../src/services/catalogue/initialization-files";
import { catalogueCombinationKey } from "../src/services/catalogue/variants";

const require = createRequire(import.meta.url);
const cli = path.join(path.dirname(require.resolve("prisma/package.json")), "build", "index.js");
const digest = (rows: unknown[]) => createHash("sha256").update(JSON.stringify(rows.map(row => JSON.stringify(row)).sort())).digest("hex");
let stage = "local source connection";

async function command(args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd: process.cwd(), env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", data => { output += String(data); });
    // Do not print configuration, message contents or raw private DB errors.
    child.stderr.resume();
    child.on("error", reject);
    child.on("exit", code => resolve({ code: code ?? 1, output }));
  });
}

async function main() {
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const sourceUrl = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(sourceUrl.hostname) && sourceUrl.pathname === "/rvbrothers");
  const existing = process.env.INITIAL_CATALOGUE_VERIFY_DATABASE;
  if (existing && existing !== "rvbrothers_phase11b_verify") throw new Error("Unexpected existing verification database.");
  const name = existing || `rvb_initial_verify_${Date.now()}`;
  assert(/^[a-z0-9_]{1,63}$/.test(name));
  const source = new PrismaClient({ adapter: new PrismaMariaDb(databaseOptions()) });
  let target: PrismaClient | undefined;
  const sourceBefore = new Map<string, string>();
  try {
    stage = "source fingerprints";
    for (const table of SNAPSHOT_TABLES) sourceBefore.set(table, digest(await snapshotTable(source, table).findMany()));
    // Either a new local schema or the explicitly named existing verification
    // schema. Refuse it if any catalogue data already exists; never clears it.
    stage = "prepare isolated verification database";
    if (existing) {
      const probe = new PrismaClient({ adapter: new PrismaMariaDb({ ...databaseOptions(), database: name }) });
      try { for (const table of SNAPSHOT_TABLES) assert.equal(await snapshotTable(probe, table).count(), 0, "Existing verification catalogue must be empty"); }
      finally { await probe.$disconnect(); }
    } else {
      await source.$executeRawUnsafe(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    }
    const targetUrl = new URL(sourceUrl); targetUrl.pathname = `/${name}`;
    const env = { ...process.env, DATABASE_URL: targetUrl.href, INITIAL_CATALOGUE_TARGET_DATABASE: name };
    stage = "isolated migration replay";
    assert.equal((await command(["migrate", "deploy"], env)).code, 0, "Isolated migration replay");
    target = new PrismaClient({ adapter: new PrismaMariaDb({ ...databaseOptions(), database: name }) });
    stage = "private snapshot round-trip";
    const { raw, snapshot } = await readPrivateSnapshot(path.resolve(".initial-data/catalogue-snapshot.json"));
    assert.equal(snapshot.files.length, 0, "This verification expects the current public-assets-only snapshot");
    const rollback = new Error("ROLLBACK_INITIAL_CATALOGUE_TEST");

    // Exercise every real product/review field and FK, but roll all private data
    // and the receipt back; only fictional data will remain in the test schema.
    try {
      await target.$transaction(async tx => {
        const nested = new Proxy(tx, { get(object, property) {
          if (property === "$transaction") return async (work: (inner: typeof tx) => unknown) => work(tx);
          return Reflect.get(object, property);
        } }) as unknown as PrismaClient;
        const result = await initializeCatalogueOnce(nested, async () => ({ raw }), async () => {});
        assert.equal(result.status, "INITIALIZED");
        for (const table of SNAPSHOT_TABLES) {
          assert.equal(digest(JSON.parse(JSON.stringify(await snapshotTable(tx, table).findMany()))), digest(snapshot.tables[table]), `Round-trip mismatch in ${table}`);
        }
        assert.equal((await initializeCatalogueOnce(nested, async () => { throw new Error("Snapshot must not be read twice"); }, async () => {})).status, "ALREADY_INITIALIZED");
        throw rollback;
      }, { timeout: 120_000 });
    } catch (error) { if (error !== rollback) throw error; }
    assert.equal(await target.dataInitialization.count(), 0);
    assert.equal(await target.product.count(), 0);

    const tables = Object.fromEntries(SNAPSHOT_TABLES.map(table => [table, []])) as unknown as CatalogueSnapshot["tables"];
    tables.brand = [{ id: "seed-test-brand", name: "Fictional verification brand", slug: "seed-test-brand" }];
    tables.product = [{ id: "seed-test-product", name: "Fictional verification product", slug: "seed-test-product", type: "SIMPLE", brandId: "seed-test-brand" }];
    tables.productVariant = [{ id: "seed-test-variant", productId: "seed-test-product", sku: "SEED-TEST-ONLY", combinationKey: catalogueCombinationKey([]), stockQuantity: 3 }];
    tables.productReview = [{ id: "seed-test-review", productId: "seed-test-product", displayName: "Fictional reviewer", email: "reviewer@example.invalid", rating: 5, body: "Synthetic verification only", status: "PENDING", source: "WEBSITE" }];
    stage = "rollback and existing-data guards";
    const fictional: CatalogueSnapshot = { formatVersion: 1, exportedAt: new Date().toISOString(), tables, files: [] };

    // A foreign-key failure must not leave partial products or a completion key.
    const broken = structuredClone(fictional); broken.tables.productReview[0].productId = "missing-product";
    await assert.rejects(initializeCatalogueOnce(target, async () => ({ raw: JSON.stringify(broken) }), async () => {}));
    assert.equal(await target.product.count(), 0); assert.equal(await target.dataInitialization.count(), 0);
    try {
      await target.$transaction(async tx => {
        await tx.brand.create({ data: { name: "Existing synthetic data", slug: "existing-synthetic" } });
        const nested = new Proxy(tx, { get(object, property) {
          if (property === "$transaction") return async (work: (inner: typeof tx) => unknown) => work(tx);
          return Reflect.get(object, property);
        } }) as unknown as PrismaClient;
        await assert.rejects(initializeCatalogueOnce(nested, async () => ({ raw: JSON.stringify(fictional) }), async () => {}), /INITIAL_CATALOGUE_NOT_EMPTY/);
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }

    const directory = path.resolve("../.npm-cache", name);
    await mkdir(directory, { recursive: true });
    const file = path.join(directory, "fictional-snapshot.json");
    await writeFile(file, JSON.stringify(fictional), { flag: "wx", mode: 0o600 });
    const seedEnv = { ...env, INITIAL_CATALOGUE_SNAPSHOT_FILE: file };
    stage = "target confirmation and concurrent Prisma seed";
    const wrong = await command(["db", "seed"], { ...seedEnv, INITIAL_CATALOGUE_TARGET_DATABASE: "incorrect-target" });
    assert.notEqual(wrong.code, 0); assert.equal(await target.product.count(), 0);
    const raced = await Promise.all([command(["db", "seed"], seedEnv), command(["db", "seed"], seedEnv)]);
    assert(raced.every(result => result.code === 0), "Concurrent seed commands");
    const statuses = raced.flatMap(result => result.output.split(/\r?\n/).filter(line => line.startsWith("{")).map(line => JSON.parse(line).status));
    assert.deepEqual(statuses.sort(), ["ALREADY_INITIALIZED", "INITIALIZED"]);
    assert.equal(await target.product.count(), 1); assert.equal(await target.productReview.count(), 1);
    await target.productVariant.update({ where: { id: "seed-test-variant" }, data: { stockQuantity: 77 } });
    await target.productReview.update({ where: { id: "seed-test-review" }, data: { status: "REJECTED" } });
    const receipt = await target.dataInitialization.findUniqueOrThrow({ where: { key: INITIAL_CATALOGUE_KEY } });
    stage = "completed seed replay without snapshot";
    const replay = await command(["db", "seed"], { ...seedEnv, INITIAL_CATALOGUE_SNAPSHOT_FILE: path.join(directory, "does-not-exist.json"), INITIAL_CATALOGUE_TARGET_DATABASE: "" });
    assert.equal(replay.code, 0); assert(replay.output.includes("ALREADY_INITIALIZED"));
    assert.equal((await target.productVariant.findUniqueOrThrow({ where: { id: "seed-test-variant" } })).stockQuantity, 77);
    assert.equal((await target.productReview.findUniqueOrThrow({ where: { id: "seed-test-review" } })).status, "REJECTED");
    assert.equal((await target.dataInitialization.findUniqueOrThrow({ where: { key: INITIAL_CATALOGUE_KEY } })).snapshotSha256, receipt.snapshotSha256);
    for (const table of SNAPSHOT_TABLES) assert.equal(digest(await snapshotTable(source, table).findMany()), sourceBefore.get(table), "Source catalogue changed during verification");
    console.log("PASS: full private snapshot round-trip rolled back; failed import rollback; existing-data and target guards; concurrent Prisma seed exactly once; edited stock/reviews preserved without snapshot; source catalogue unchanged.");
    console.log(`Retained isolated local verification database: ${name} (fictional catalogue records only). No emails, pushes or orders created.`);
  } finally { await target?.$disconnect(); await source.$disconnect(); }
}

main().catch(error => {
  const code = error && typeof error === "object" && "code" in error && /^P\d+$/.test(String(error.code)) ? String(error.code) : "verification error";
  console.error(`Initial catalogue verification failed at ${stage} (${code}); no private data logged.`);
  // Only assertion labels/model names are safe to report, never DB errors.
  if (error instanceof assert.AssertionError) console.error(String(error.message).split("\n")[0]);
  process.exitCode = 1;
});
