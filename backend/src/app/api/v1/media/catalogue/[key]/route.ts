import { adminSessionHeader } from "@shared/admin";
import { getPrisma } from "@/db/client";
import { validateAdminSession } from "@/services/admin/auth";
import { hasAdminPermission } from "@/services/admin/permissions";
import {
  isPublicCatalogueMediaAuthorized,
  verifyMediaPreviewGrant,
} from "@/services/storage/media-access";
import {
  isValidMediaStorageKey,
  mediaStorage,
  mimeTypeFromStorageKey,
} from "@/services/storage/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string }> };

export async function GET(request: Request, { params }: Params) {
  const { key } = await params;
  if (!isValidMediaStorageKey(key)) {
    return new Response("Not found", { status: 404 });
  }

  const db = getPrisma();
  const grant = new URL(request.url).searchParams.get("grant");
  const adminToken = request.headers.get(adminSessionHeader)?.trim() ?? "";

  let authorizedPrivate = false;
  if (adminToken.length >= 32 && adminToken.length <= 128) {
    const adminState = await validateAdminSession(adminToken);
    if (
      adminState
      && (hasAdminPermission(adminState.admin, "products.read")
        || hasAdminPermission(adminState.admin, "media.read"))
    ) {
      authorizedPrivate = true;
    }
  }

  if (!authorizedPrivate && verifyMediaPreviewGrant(key, grant)) {
    authorizedPrivate = true;
  }

  const isPublic = authorizedPrivate ? false : await isPublicCatalogueMediaAuthorized(key, db);
  if (!authorizedPrivate && !isPublic) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  const asset = await db.productMediaAsset.findUnique({
    where: { storageKey: key },
    select: { mimeType: true, source: true },
  });

  const buffer = await mediaStorage.getObject(key);
  if (!buffer) {
    return new Response("Not found", { status: 404 });
  }

  const mimeType = asset?.mimeType || mimeTypeFromStorageKey(key);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(buffer.length),
      "Cache-Control": authorizedPrivate
        ? "private, no-store"
        : "public, max-age=300, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
