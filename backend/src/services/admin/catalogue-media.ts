import "server-only";
import { createHash } from "node:crypto";
import type { AdminMediaAssetDto, AdminMediaSourceType } from "@shared/admin-catalogue";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { resolveCatalogueMediaUrl } from "@/services/catalogue/media";
import {
  generateSafeMediaStorageKey,
  mediaStorage,
  validateUploadedImageBuffer,
} from "@/services/storage/media-storage";

const EXISTING_PUBLIC_PACKAGING_ASSETS: {
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  alt: string;
}[] = [
  {
    storageKey: "/products/greenbae-nutri-mix.png",
    originalFilename: "greenbae-nutri-mix.png",
    mimeType: "image/png",
    alt: "Greenbae Nutri Mix pack",
  },
  {
    storageKey: "/products/greenbae-veggie-vitals.png",
    originalFilename: "greenbae-veggie-vitals.png",
    mimeType: "image/png",
    alt: "Greenbae Veggie Vitals pack",
  },
  {
    storageKey: "/products/greenbae-veggie-vitals-pack.avif",
    originalFilename: "greenbae-veggie-vitals-pack.avif",
    mimeType: "image/avif",
    alt: "Greenbae Veggie Vitals packaging",
  },
  {
    storageKey: "/products/hairoca-hair-oil.png",
    originalFilename: "hairoca-hair-oil.png",
    mimeType: "image/png",
    alt: "Hairoca Hair Oil bottle",
  },
  {
    storageKey: "/products/micae-ginger-can.png",
    originalFilename: "micae-ginger-can.png",
    mimeType: "image/png",
    alt: "MICAE Ginger Can pack of 10",
  },
  {
    storageKey: "/products/micae-ginger-can-pack.jpg",
    originalFilename: "micae-ginger-can-pack.jpg",
    mimeType: "image/jpeg",
    alt: "MICAE Ginger Can packaging view",
  },
];

async function countMediaReferences(
  storageKeys: readonly string[],
  db: PrismaClient,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!storageKeys.length) return counts;
  const keys = [...storageKeys];

  const [prodImages, supporting, brands] = await Promise.all([
    db.productImage.groupBy({
      by: ["storageKey"],
      where: { storageKey: { in: keys } },
      _count: { _all: true },
    }),
    db.productSupportingContent.findMany({
      where: { imageKey: { in: keys } },
      select: { imageKey: true },
    }),
    db.brand.findMany({
      where: { logoKey: { in: keys } },
      select: { logoKey: true },
    }),
  ]);

  for (const row of prodImages) {
    counts.set(row.storageKey, (counts.get(row.storageKey) ?? 0) + row._count._all);
  }
  for (const row of supporting) {
    if (row.imageKey) {
      counts.set(row.imageKey, (counts.get(row.imageKey) ?? 0) + 1);
    }
  }
  for (const row of brands) {
    if (row.logoKey) {
      counts.set(row.logoKey, (counts.get(row.logoKey) ?? 0) + 1);
    }
  }
  return counts;
}

export async function ensurePublicPackagingAssetsIndexed(db: PrismaClient = getPrisma()) {
  for (const item of EXISTING_PUBLIC_PACKAGING_ASSETS) {
    const sha256 = createHash("sha256").update(`public:${item.storageKey}`).digest("hex");
    await db.productMediaAsset.upsert({
      where: { storageKey: item.storageKey },
      update: {},
      create: {
        source: "WEBSITE_PUBLIC",
        storageKey: item.storageKey,
        sha256,
        originalFilename: item.originalFilename,
        mimeType: item.mimeType,
        sizeBytes: 1024,
        alt: item.alt,
      },
    });
  }
}

export async function listAdminMediaAssets(
  options: { includeArchived?: boolean; search?: string } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminMediaAssetDto[]> {
  await ensurePublicPackagingAssetsIndexed(db);

  const q = options.search?.trim().replace(/[\\%_]/g, "\\$&");
  const rows = await db.productMediaAsset.findMany({
    where: {
      ...(options.includeArchived ? {} : { isArchived: false }),
      ...(q
        ? {
            OR: [
              { originalFilename: { contains: q } },
              { alt: { contains: q } },
              { storageKey: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }],
    take: 100,
  });

  const refs = await countMediaReferences(
    rows.map((r) => r.storageKey),
    db,
  );

  return rows.map((row) => ({
    id: row.id,
    source: row.source as AdminMediaSourceType,
    storageKey: row.storageKey,
    url: resolveCatalogueMediaUrl(row.source, row.storageKey) ?? row.storageKey,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    alt: row.alt,
    isArchived: row.isArchived,
    referenceCount: refs.get(row.storageKey) ?? 0,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function uploadProductMediaAsset(
  input: {
    buffer: Buffer;
    originalFilename: string;
    declaredMimeType: string;
    alt?: string;
    adminUserId: string;
    actorEmail: string;
    correlationId: string;
  },
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; asset: AdminMediaAssetDto; deduplicated: boolean } | { ok: false; status: number; code: string; message: string }> {
  const validated = validateUploadedImageBuffer(input.buffer, input.declaredMimeType);
  if (!validated.ok) {
    return { ok: false, status: 422, code: "INVALID_MEDIA_FILE", message: validated.message };
  }

  const safeFilename = input.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 250) || `upload.${validated.value.extension}`;
  const cleanAlt = (input.alt?.trim() || safeFilename.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ")).slice(0, 250);

  const existing = await db.productMediaAsset.findUnique({
    where: { sha256: validated.value.sha256 },
  });

  if (existing) {
    if (existing.source === "BACKEND_MEDIA" && !(await mediaStorage.exists(existing.storageKey))) {
      await mediaStorage.putObject(existing.storageKey, input.buffer);
    }
    const refs = await countMediaReferences([existing.storageKey], db);
    return {
      ok: true,
      deduplicated: true,
      asset: {
        id: existing.id,
        source: existing.source as AdminMediaSourceType,
        storageKey: existing.storageKey,
        url: resolveCatalogueMediaUrl(existing.source, existing.storageKey) ?? existing.storageKey,
        originalFilename: existing.originalFilename,
        mimeType: existing.mimeType,
        sizeBytes: existing.sizeBytes,
        width: existing.width,
        height: existing.height,
        alt: existing.alt,
        isArchived: existing.isArchived,
        referenceCount: refs.get(existing.storageKey) ?? 0,
        createdAt: existing.createdAt.toISOString(),
      },
    };
  }

  const storageKey = generateSafeMediaStorageKey(validated.value.sha256, validated.value.extension);
  await mediaStorage.putObject(storageKey, input.buffer);

  const created = await db.productMediaAsset.create({
    data: {
      source: "BACKEND_MEDIA",
      storageKey,
      sha256: validated.value.sha256,
      originalFilename: safeFilename,
      mimeType: validated.value.mimeType,
      sizeBytes: validated.value.sizeBytes,
      width: validated.value.width,
      height: validated.value.height,
      alt: cleanAlt,
      uploadedByAdminId: input.adminUserId,
    },
  });

  await recordAdminAuditEvent({
    adminUserId: input.adminUserId,
    actorEmail: input.actorEmail,
    eventType: "CATALOGUE_MEDIA_UPLOADED",
    targetType: "ProductMediaAsset",
    targetRef: created.id,
    outcome: "SUCCESS",
    correlationId: input.correlationId,
    metadata: {
      storageKey: created.storageKey,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      width: created.width,
      height: created.height,
    },
  });

  return {
    ok: true,
    deduplicated: false,
    asset: {
      id: created.id,
      source: created.source as AdminMediaSourceType,
      storageKey: created.storageKey,
      url: resolveCatalogueMediaUrl(created.source, created.storageKey) ?? created.storageKey,
      originalFilename: created.originalFilename,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      width: created.width,
      height: created.height,
      alt: created.alt,
      isArchived: created.isArchived,
      referenceCount: 0,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function archiveOrDeleteMediaAsset(
  id: string,
  input: { adminUserId: string; actorEmail: string; correlationId: string },
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; action: "deleted" | "archived" } | { ok: false; status: number; code: string; message: string }> {
  const asset = await db.productMediaAsset.findUnique({ where: { id } });
  if (!asset) {
    return { ok: false, status: 404, code: "MEDIA_NOT_FOUND", message: "Media asset not found." };
  }

  if (asset.source === "WEBSITE_PUBLIC") {
    return {
      ok: false,
      status: 409,
      code: "PUBLIC_ASSET_PROTECTED",
      message: "Verified original public packaging images cannot be deleted.",
    };
  }

  const refs = await countMediaReferences([asset.storageKey], db);
  const refCount = refs.get(asset.storageKey) ?? 0;

  if (refCount > 0) {
    await db.productMediaAsset.update({
      where: { id: asset.id },
      data: { isArchived: true },
    });
    await recordAdminAuditEvent({
      adminUserId: input.adminUserId,
      actorEmail: input.actorEmail,
      eventType: "CATALOGUE_MEDIA_ARCHIVED",
      targetType: "ProductMediaAsset",
      targetRef: asset.id,
      outcome: "SUCCESS",
      correlationId: input.correlationId,
      metadata: { storageKey: asset.storageKey, referenceCount: refCount },
    });
    return { ok: true, action: "archived" };
  }

  await db.productMediaAsset.delete({ where: { id: asset.id } });
  if (asset.source === "BACKEND_MEDIA") {
    await mediaStorage.deleteObject(asset.storageKey);
  }
  await recordAdminAuditEvent({
    adminUserId: input.adminUserId,
    actorEmail: input.actorEmail,
    eventType: "CATALOGUE_MEDIA_DELETED",
    targetType: "ProductMediaAsset",
    targetRef: asset.id,
    outcome: "SUCCESS",
    correlationId: input.correlationId,
    metadata: { storageKey: asset.storageKey },
  });
  return { ok: true, action: "deleted" };
}
