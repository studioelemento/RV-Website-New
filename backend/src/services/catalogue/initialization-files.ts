import "server-only";
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCatalogueSnapshot, type CatalogueSnapshot } from "./initialization";

export const MAX_SNAPSHOT_BYTES = 25 * 1024 * 1024;

export function privateSnapshotPath(backendRoot = process.cwd()): string {
  const configured = process.env.INITIAL_CATALOGUE_SNAPSHOT_FILE?.trim();
  if (process.env.NODE_ENV === "production" && (!configured || !path.isAbsolute(configured))) {
    throw new Error("Use an absolute private snapshot path in production.");
  }
  const file = path.resolve(configured || path.join(backendRoot, ".initial-data", "catalogue-snapshot.json"));
  if (file.split(/[\\/]/).some(part => ["public", "public_html", "dist", "out"].includes(part.toLowerCase()))) {
    throw new Error("Initial catalogue snapshots must not be stored in public folders.");
  }
  return file;
}

export async function readPrivateSnapshot(file: string): Promise<{ raw: string; snapshot: CatalogueSnapshot }> {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_SNAPSHOT_BYTES) {
    throw new Error("Snapshot must be a regular private file within the size limit.");
  }
  const raw = await readFile(file, "utf8");
  return { raw, snapshot: parseCatalogueSnapshot(raw) };
}

export async function readMediaFile(file: string): Promise<Buffer> {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > 5 * 1024 * 1024) {
    throw new Error("Snapshot media must be a regular image file within upload limits.");
  }
  return readFile(file);
}

export function mediaDigest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function prepareSnapshotMedia(snapshot: CatalogueSnapshot, snapshotFile: string): Promise<void> {
  if (!snapshot.files.length) return;
  const root = process.env.MEDIA_STORAGE_DIR?.trim();
  if (!root || !path.isAbsolute(root)) throw new Error("Configure an absolute persistent MEDIA_STORAGE_DIR before initialization.");
  await mkdir(root, { recursive: true });
  for (const file of snapshot.files) {
    const bytes = await readMediaFile(path.join(path.dirname(snapshotFile), "media", file.storageKey));
    if (bytes.length !== file.sizeBytes || mediaDigest(bytes) !== file.sha256) throw new Error("Snapshot media checksum mismatch.");
    const target = path.join(root, file.storageKey);
    try {
      await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "EEXIST")) throw error;
      const existing = await readMediaFile(target);
      if (existing.length !== file.sizeBytes || mediaDigest(existing) !== file.sha256) {
        throw new Error("Existing media has different content; refusing to overwrite.");
      }
    }
  }
}
