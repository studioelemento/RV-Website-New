import "server-only";
import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

// This identity never changes with a new export, code version, build or deployment.
export const INITIAL_CATALOGUE_KEY = "initial-products-and-reviews";
export const SNAPSHOT_TABLES = [
  "brand", "category", "catalogueAttribute", "catalogueAttributeValue",
  "product", "productCategory", "productImage", "productAttribute", "attributeValue",
  "productVariant", "variantAttributeValue", "productSpecification", "productShortDescriptionItem",
  "productSeo", "productSupportingContent", "productSlugHistory", "relatedProduct",
  "productReview", "reviewImage", "reviewReply", "reviewReplyHistory", "reviewModerationHistory",
  "productMediaAsset",
] as const;
export type SnapshotTable = typeof SNAPSHOT_TABLES[number];
export type SnapshotRow = Record<string, string | number | boolean | null>;
export type CatalogueSnapshot = {
  formatVersion: 1;
  exportedAt: string;
  tables: Record<SnapshotTable, SnapshotRow[]>;
  files: { storageKey: string; sha256: string; sizeBytes: number }[];
};
export type SnapshotDatabase = PrismaClient | Prisma.TransactionClient;
type TableDelegate = {
  findMany(): Promise<unknown[]>;
  count(): Promise<number>;
  createMany(args: { data: SnapshotRow[] }): Promise<{ count: number }>;
};

// Only the fixed catalogue allowlist can be selected; input cannot select a model.
export function snapshotTable(db: SnapshotDatabase, name: SnapshotTable): TableDelegate {
  return db[name] as unknown as TableDelegate;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function parseCatalogueSnapshot(raw: string): CatalogueSnapshot {
  const data: unknown = JSON.parse(raw);
  if (!object(data) || data.formatVersion !== 1 || typeof data.exportedAt !== "string"
    || !Number.isFinite(Date.parse(data.exportedAt)) || !object(data.tables) || !Array.isArray(data.files)) {
    throw new Error("Invalid catalogue snapshot format.");
  }
  const tables = data.tables;
  if (Object.keys(tables).length !== SNAPSHOT_TABLES.length) throw new Error("Unexpected snapshot tables.");
  let total = 0;
  for (const name of SNAPSHOT_TABLES) {
    const rows = tables[name];
    if (!Array.isArray(rows)) throw new Error("Missing catalogue snapshot table.");
    total += rows.length;
    if (total > 100_000) throw new Error("Snapshot row limit exceeded.");
    for (const row of rows) {
      if (!object(row) || Object.keys(row).length === 0 || Object.keys(row).some(key => ["__proto__", "constructor", "prototype"].includes(key))
        || Object.values(row).some(value => value !== null && typeof value !== "string" && typeof value !== "boolean"
          && !(typeof value === "number" && Number.isFinite(value)))) {
        throw new Error("Invalid snapshot row; only scalar catalogue fields are permitted.");
      }
    }
  }
  if (!(tables.product as unknown[]).length) throw new Error("An empty catalogue cannot be initialized.");
  const fileKeys = new Set<string>();
  for (const file of data.files) {
    if (!object(file) || typeof file.storageKey !== "string" || !/^[a-z0-9][a-z0-9._-]{2,180}$/i.test(file.storageKey)
      || file.storageKey.includes("..") || fileKeys.has(file.storageKey)
      || typeof file.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(file.sha256)
      || !Number.isSafeInteger(file.sizeBytes) || Number(file.sizeBytes) < 1) {
      throw new Error("Invalid snapshot media manifest.");
    }
    fileKeys.add(file.storageKey);
  }
  // Preserve review state; never automatically approve a pending/rejected review.
  for (const review of tables.productReview as SnapshotRow[]) {
    if (!["PENDING", "APPROVED", "REJECTED", "HIDDEN", "SPAM"].includes(String(review.status))) {
      throw new Error("Invalid review state in snapshot.");
    }
  }
  return data as unknown as CatalogueSnapshot;
}

export function sortCategories(rows: SnapshotRow[]): SnapshotRow[] {
  const remaining = new Map(rows.map(row => [row.id, row]));
  if (remaining.size !== rows.length) throw new Error("Duplicate category identity.");
  const result: SnapshotRow[] = [];
  const seen = new Set<unknown>();
  while (remaining.size) {
    let progress = false;
    for (const [id, row] of remaining) {
      if (row.parentId !== null && !seen.has(row.parentId)) continue;
      result.push(row); seen.add(id); remaining.delete(id); progress = true;
    }
    if (!progress) throw new Error("Category hierarchy is incomplete or cyclic.");
  }
  return result;
}

export function snapshotMediaKeys(snapshot: CatalogueSnapshot): string[] {
  const keys = new Set<string>();
  const add = (source: unknown, key: unknown) => {
    if (source !== "BACKEND_MEDIA") return;
    if (typeof key !== "string" || !/^[a-z0-9][a-z0-9._-]{2,180}$/i.test(key) || key.includes("..")) {
      throw new Error("Invalid backend media reference.");
    }
    keys.add(key);
  };
  for (const row of snapshot.tables.brand) add(row.logoSource, row.logoKey);
  for (const name of ["productImage", "reviewImage", "productMediaAsset"] as const) {
    for (const row of snapshot.tables[name]) add(row.source, row.storageKey);
  }
  for (const row of snapshot.tables.productSupportingContent) add(row.imageSource, row.imageKey);
  return [...keys].sort();
}

export function snapshotSha256(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export async function initializeCatalogueOnce(
  db: PrismaClient,
  loadSnapshot: () => Promise<{ raw: string; prepareMedia?: () => Promise<void> }>,
  confirmTarget: () => Promise<void>,
): Promise<{ status: "INITIALIZED" | "ALREADY_INITIALIZED"; products: number; reviews: number }> {
  const prior = await db.dataInitialization.findUnique({ where: { key: INITIAL_CATALOGUE_KEY } });
  if (prior) return { status: "ALREADY_INITIALIZED", products: prior.productCount, reviews: prior.reviewCount };

  await confirmTarget();
  const { raw, prepareMedia } = await loadSnapshot();
  const snapshot = parseCatalogueSnapshot(raw);
  const requiredFiles = snapshotMediaKeys(snapshot);
  if (requiredFiles.length !== snapshot.files.length || requiredFiles.some(key => !snapshot.files.some(file => file.storageKey === key))) {
    throw new Error("Snapshot media references do not match its manifest.");
  }
  if (requiredFiles.length && !prepareMedia) throw new Error("Snapshot media preparation is required.");
  const products = snapshot.tables.product.length;
  const reviews = snapshot.tables.productReview.length;
  try {
    return await db.$transaction(async tx => {
      // The unique receipt serializes concurrent initializers. It is only visible
      // when every row below commits; failure rolls the receipt and data back.
      await tx.dataInitialization.create({ data: {
        key: INITIAL_CATALOGUE_KEY, snapshotSha256: snapshotSha256(raw), productCount: products, reviewCount: reviews,
      } });
      for (const name of SNAPSHOT_TABLES) {
        if (await snapshotTable(tx, name).count()) {
          throw new Error("INITIAL_CATALOGUE_NOT_EMPTY: existing catalogue data will not be overwritten or merged.");
        }
      }
      // Media files are content-checked and never overwrite different content.
      // A failed DB transaction can leave unreferenced copies, safe for retry.
      await prepareMedia?.();
      for (const name of SNAPSHOT_TABLES) {
        const rows = name === "category" ? sortCategories(snapshot.tables.category) : snapshot.tables[name];
        if (rows.length) await snapshotTable(tx, name).createMany({ data: rows });
      }
      return { status: "INITIALIZED" as const, products, reviews };
    }, { maxWait: 10_000, timeout: 120_000 });
  } catch (error) {
    // Another process may have committed while this process waited on the key.
    if (object(error) && error.code === "P2002") {
      const completed = await db.dataInitialization.findUnique({ where: { key: INITIAL_CATALOGUE_KEY } });
      if (completed) return { status: "ALREADY_INITIALIZED", products: completed.productCount, reviews: completed.reviewCount };
    }
    throw error;
  }
}
