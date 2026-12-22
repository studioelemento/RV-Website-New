import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const mediaUploadLimits = {
  minBytes: 64,
  maxBytes: 5 * 1024 * 1024, // 5 MB
  minDimensionPx: 64,
  maxDimensionPx: 4096,
} as const;

export type ValidatedImageBinary = {
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/avif";
  extension: "jpg" | "png" | "webp" | "avif";
  width: number;
  height: number;
  sha256: string;
  sizeBytes: number;
};

export interface MediaStorageProvider {
  putObject(storageKey: string, data: Buffer): Promise<void>;
  getObject(storageKey: string): Promise<Buffer | null>;
  exists(storageKey: string): Promise<boolean>;
  deleteObject(storageKey: string): Promise<void>;
}

const SAFE_STORAGE_KEY_REGEX = /^[a-z0-9][a-z0-9._-]{2,180}$/i;

export function isValidMediaStorageKey(key: string): boolean {
  return SAFE_STORAGE_KEY_REGEX.test(key) && !key.includes("..");
}

function resolveStorageRoot(): string {
  const configured = process.env.MEDIA_STORAGE_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), ".media-storage", "catalogue");
}

function safeResolveStoragePath(storageKey: string): string {
  if (!isValidMediaStorageKey(storageKey)) {
    throw new Error("Invalid media storage key.");
  }
  const root = resolveStorageRoot();
  const target = path.resolve(root, storageKey);
  if (!target.startsWith(root + path.sep)) {
    throw new Error("Media path escapes configured storage root.");
  }
  return target;
}

class LocalDiskMediaStorageProvider implements MediaStorageProvider {
  async putObject(storageKey: string, data: Buffer): Promise<void> {
    const filePath = safeResolveStoragePath(storageKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data, { flag: "w" });
  }

  async getObject(storageKey: string): Promise<Buffer | null> {
    try {
      const filePath = safeResolveStoragePath(storageKey);
      return await fs.readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      const filePath = safeResolveStoragePath(storageKey);
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    try {
      const filePath = safeResolveStoragePath(storageKey);
      await fs.unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
        throw error;
      }
    }
  }
}

export const mediaStorage: MediaStorageProvider = new LocalDiskMediaStorageProvider();

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (
    buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47 ||
    buf[4] !== 0x0d || buf[5] !== 0x0a || buf[6] !== 0x1a || buf[7] !== 0x0a
  ) {
    return null;
  }
  const chunkType = buf.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR") return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    return null;
  }
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0x00) {
      offset += 2;
      continue;
    }
    if (offset + 3 >= buf.length) break;
    const segmentLength = buf.readUInt16BE(offset + 2);
    if (segmentLength < 2) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 8 < buf.length) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += 2 + segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString("ascii") !== "RIFF" || buf.subarray(8, 12).toString("ascii") !== "WEBP") {
    return null;
  }
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8 " && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === "VP8L" && buf.length >= 25) {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === "VP8X" && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height } : null;
  }
  return null;
}

function parseAvifDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 16 || buf.subarray(4, 8).toString("ascii") !== "ftyp") return null;
  const brand = buf.subarray(8, 12).toString("ascii");
  if (brand !== "avif" && brand !== "avis") return null;
  // Scan ISO BMFF boxes for 'ispe' (Image Spatial Extents) property
  const idx = buf.indexOf("ispe");
  if (idx !== -1 && idx + 16 <= buf.length) {
    const width = buf.readUInt32BE(idx + 8);
    const height = buf.readUInt32BE(idx + 12);
    if (width > 0 && height > 0) return { width, height };
  }
  return null;
}

export function validateUploadedImageBuffer(
  buf: Buffer,
  declaredMime: string,
): { ok: true; value: ValidatedImageBinary } | { ok: false; message: string } {
  if (buf.length < mediaUploadLimits.minBytes) {
    return { ok: false, message: "Uploaded file is empty or too small to be a valid image." };
  }
  if (buf.length > mediaUploadLimits.maxBytes) {
    return { ok: false, message: "Image exceeds the maximum upload size of 5 MB." };
  }

  let detected:
    | { mimeType: ValidatedImageBinary["mimeType"]; extension: ValidatedImageBinary["extension"]; dims: { width: number; height: number } | null }
    | null = null;

  const pngDims = parsePngDimensions(buf);
  if (pngDims) {
    detected = { mimeType: "image/png", extension: "png", dims: pngDims };
  } else {
    const jpegDims = parseJpegDimensions(buf);
    if (jpegDims) {
      detected = { mimeType: "image/jpeg", extension: "jpg", dims: jpegDims };
    } else {
      const webpDims = parseWebpDimensions(buf);
      if (webpDims) {
        detected = { mimeType: "image/webp", extension: "webp", dims: webpDims };
      } else {
        const avifDims = parseAvifDimensions(buf);
        if (avifDims) {
          detected = { mimeType: "image/avif", extension: "avif", dims: avifDims };
        }
      }
    }
  }

  if (!detected || !detected.dims) {
    return {
      ok: false,
      message: "Unsupported or invalid image content. Allowed formats: JPEG, PNG, WebP, or AVIF.",
    };
  }

  const normalizedDeclared = declaredMime.trim().toLowerCase();
  if (
    normalizedDeclared &&
    normalizedDeclared !== "application/octet-stream" &&
    normalizedDeclared !== detected.mimeType &&
    !(normalizedDeclared === "image/jpg" && detected.mimeType === "image/jpeg")
  ) {
    return { ok: false, message: "Declared file type does not match actual image content." };
  }

  const { width, height } = detected.dims;
  if (
    width < mediaUploadLimits.minDimensionPx ||
    height < mediaUploadLimits.minDimensionPx ||
    width > mediaUploadLimits.maxDimensionPx ||
    height > mediaUploadLimits.maxDimensionPx
  ) {
    return {
      ok: false,
      message: `Image dimensions (${width}x${height}) must be between ${mediaUploadLimits.minDimensionPx}px and ${mediaUploadLimits.maxDimensionPx}px.`,
    };
  }

  const sha256 = createHash("sha256").update(buf).digest("hex");
  return {
    ok: true,
    value: {
      mimeType: detected.mimeType,
      extension: detected.extension,
      width,
      height,
      sha256,
      sizeBytes: buf.length,
    },
  };
}

export function generateSafeMediaStorageKey(sha256: string, extension: string): string {
  const shortUuid = randomUUID().replace(/-/g, "").slice(0, 12);
  return `cat-${sha256.slice(0, 12)}-${shortUuid}.${extension}`;
}

export function mimeTypeFromStorageKey(storageKey: string): string {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".avif")) return "image/avif";
  return "image/jpeg";
}
