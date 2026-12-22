import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";
import { getAdminSessionSecret } from "@/security/admin-config";

const MEDIA_GRANT_PURPOSE = "rvb-media-preview-v1";

function hmacGrant(storageKey: string, expSeconds: number): string {
  const secret = `${getAdminSessionSecret()}:${MEDIA_GRANT_PURPOSE}`;
  return createHmac("sha256", secret)
    .update(`${storageKey}:${expSeconds}`)
    .digest("hex");
}

export function createMediaPreviewGrant(storageKey: string, expiresAt: Date): string {
  const expSeconds = Math.floor(expiresAt.getTime() / 1000);
  const sig = hmacGrant(storageKey, expSeconds);
  return `${expSeconds}.${sig}`;
}

export function verifyMediaPreviewGrant(
  storageKey: string,
  grantToken: string | null | undefined,
  now = new Date(),
): boolean {
  if (!grantToken) return false;
  const parts = grantToken.trim().split(".");
  if (parts.length !== 2) return false;
  const expSeconds = Number(parts[0]);
  const providedSig = parts[1];
  if (!Number.isInteger(expSeconds) || !/^[a-f0-9]{64}$/i.test(providedSig)) {
    return false;
  }
  if (expSeconds * 1000 <= now.getTime()) {
    return false;
  }
  const expectedSig = hmacGrant(storageKey, expSeconds);
  const a = Buffer.from(expectedSig, "hex");
  const b = Buffer.from(providedSig, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Public unauthenticated catalogue media requests must only succeed when the asset
 * is not archived and is referenced by an active public product, active brand, or published article.
 */
export async function isPublicCatalogueMediaAuthorized(
  storageKey: string,
  db: PrismaClient = getPrisma(),
): Promise<boolean> {
  const asset = await db.productMediaAsset.findUnique({
    where: { storageKey },
    select: { isArchived: true },
  });
  if (asset?.isArchived) {
    return false;
  }

  const publicProductWhere = {
    publication: "PUBLISHED" as const,
    visibility: "VISIBLE" as const,
  };

  const [prodImage, supporting, prodRichText, brandLogo, articleMedia] = await Promise.all([
    db.productImage.findFirst({
      where: { storageKey, product: publicProductWhere },
      select: { id: true },
    }),
    db.productSupportingContent.findFirst({
      where: { imageKey: storageKey, enabled: true, product: publicProductWhere },
      select: { productId: true },
    }),
    db.product.findFirst({
      where: {
        ...publicProductWhere,
        description: { contains: `/media/catalogue/${storageKey}` },
      },
      select: { id: true },
    }),
    db.brand.findFirst({
      where: { logoKey: storageKey, isActive: true },
      select: { id: true },
    }),
    db.articleMedia.findFirst({
      where: {
        storageKey,
        OR: [
          {
            featuredArticles: {
              some: { status: "PUBLISHED", publishedAt: { lte: new Date() } },
            },
          },
          {
            ogArticles: {
              some: { status: "PUBLISHED", publishedAt: { lte: new Date() } },
            },
          },
        ],
      },
      select: { id: true },
    }),
  ]);

  return Boolean(prodImage || supporting || prodRichText || brandLogo || articleMedia);
}

export function attachPreviewMediaGrants<T>(value: T, expiresAt: Date): T {
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") {
      const m = /^\/media\/catalogue\/([a-z0-9][a-z0-9._-]{2,180})$/i.exec(node);
      if (m) {
        const key = m[1];
        const grant = createMediaPreviewGrant(key, expiresAt);
        return `/media/catalogue/${encodeURIComponent(key)}?grant=${grant}`;
      }
      return node;
    }
    if (Array.isArray(node)) {
      return node.map(walk);
    }
    if (node && typeof node === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}
