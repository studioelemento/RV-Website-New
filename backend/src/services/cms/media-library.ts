import "server-only";
import type { MediaLibraryAssetDto } from "@shared/cms";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import {
  generateSafeMediaStorageKey,
  mediaStorage,
  validateUploadedImageBuffer,
} from "@/services/storage/media-storage";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

async function countAssetUsages(storageKey: string, db: PrismaClient): Promise<number> {
  const [prodCount, cmsSections] = await Promise.all([
    db.productImage.count({ where: { storageKey } }),
    db.cmsPageSection.findMany({ select: { draftJson: true, publishedJson: true } }),
  ]);
  let cmsCount = 0;
  for (const s of cmsSections) {
    if (JSON.stringify(s.draftJson ?? "").includes(storageKey) || JSON.stringify(s.publishedJson ?? "").includes(storageKey)) {
      cmsCount += 1;
    }
  }
  return prodCount + cmsCount;
}

export async function listMediaLibraryAssets(
  params: { scope?: string; search?: string; includeArchived?: boolean },
  db: PrismaClient = getPrisma(),
): Promise<MediaLibraryAssetDto[]> {
  const rows = await db.productMediaAsset.findMany({
    where: {
      ...(params.scope && params.scope !== "ALL" ? { scope: params.scope as "CATALOGUE" | "WEBSITE" } : {}),
      ...(params.includeArchived ? {} : { isArchived: false }),
      ...(params.search?.trim()
        ? {
            OR: [
              { originalFilename: { contains: params.search.trim() } },
              { alt: { contains: params.search.trim() } },
              { caption: { contains: params.search.trim() } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 120,
  });

  const results: MediaLibraryAssetDto[] = [];
  for (const r of rows) {
    results.push({
      id: r.id,
      storageKey: r.storageKey,
      originalName: r.originalFilename,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      width: r.width ?? 0,
      height: r.height ?? 0,
      altText: r.alt,
      caption: r.caption,
      scope: r.scope,
      archivedAt: r.isArchived ? r.updatedAt.toISOString() : null,
      usageCount: await countAssetUsages(r.storageKey, db),
      url: `/api/v1/media/catalogue/${encodeURIComponent(r.storageKey)}`,
      createdAt: r.createdAt.toISOString(),
    });
  }
  return results;
}

export async function uploadWebsiteMediaAsset(
  params: {
    buffer: Buffer;
    originalFilename: string;
    declaredMimeType?: string;
    alt: string;
    caption?: string | null;
    scope?: "CATALOGUE" | "WEBSITE";
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; asset: MediaLibraryAssetDto; deduplicated: boolean } | ServiceError> {
  const validated = validateUploadedImageBuffer(params.buffer, params.declaredMimeType ?? "");
  if (!validated.ok) {
    return { ok: false, status: 422, code: "INVALID_IMAGE", message: validated.message };
  }

  const bin = validated.value;
  const existing = await db.productMediaAsset.findUnique({ where: { sha256: bin.sha256 } });
  if (existing) {
    return {
      ok: true,
      deduplicated: true,
      asset: {
        id: existing.id,
        storageKey: existing.storageKey,
        originalName: existing.originalFilename,
        mimeType: existing.mimeType,
        sizeBytes: existing.sizeBytes,
        width: existing.width ?? 0,
        height: existing.height ?? 0,
        altText: existing.alt,
        caption: existing.caption,
        scope: existing.scope,
        archivedAt: existing.isArchived ? existing.updatedAt.toISOString() : null,
        usageCount: await countAssetUsages(existing.storageKey, db),
        url: `/api/v1/media/catalogue/${encodeURIComponent(existing.storageKey)}`,
        createdAt: existing.createdAt.toISOString(),
      },
    };
  }

  const storageKey = generateSafeMediaStorageKey(bin.sha256, bin.extension);
  await mediaStorage.putObject(storageKey, params.buffer);

  const created = await db.productMediaAsset.create({
    data: {
      source: "BACKEND_MEDIA",
      scope: params.scope ?? "WEBSITE",
      storageKey,
      sha256: bin.sha256,
      originalFilename: params.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200),
      mimeType: bin.mimeType,
      sizeBytes: bin.sizeBytes,
      width: bin.width,
      height: bin.height,
      alt: params.alt.trim().slice(0, 240) || "RV Brothers media asset",
      caption: params.caption?.trim().slice(0, 240) || null,
      uploadedByAdminId: actor.admin.id,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "MEDIA_ASSET_UPLOADED",
      targetType: "ProductMediaAsset",
      targetRef: created.storageKey,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { scope: created.scope, mimeType: created.mimeType, sizeBytes: created.sizeBytes },
    },
    db,
  );

  return {
    ok: true,
    deduplicated: false,
    asset: {
      id: created.id,
      storageKey: created.storageKey,
      originalName: created.originalFilename,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      width: created.width ?? 0,
      height: created.height ?? 0,
      altText: created.alt,
      caption: created.caption,
      scope: created.scope,
      archivedAt: null,
      usageCount: 0,
      url: `/api/v1/media/catalogue/${encodeURIComponent(created.storageKey)}`,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function archiveMediaAssetSafely(
  id: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const row = await db.productMediaAsset.findUnique({ where: { id } });
  if (!row) return { ok: false, status: 404, code: "ASSET_NOT_FOUND", message: "Media asset not found." };
  const usages = await countAssetUsages(row.storageKey, db);
  if (usages > 0) {
    return {
      ok: false,
      status: 409,
      code: "ASSET_IN_USE",
      message: `Cannot archive or delete this asset because it is referenced in ${usages} product or CMS section(s).`,
    };
  }
  await db.productMediaAsset.update({ where: { id }, data: { isArchived: true } });
  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "MEDIA_ASSET_ARCHIVED",
      targetType: "ProductMediaAsset",
      targetRef: row.storageKey,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true };
}
