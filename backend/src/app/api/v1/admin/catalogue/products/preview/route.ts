import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import {
  adminCatalogueError,
  adminFailure,
  adminSuccess,
  readAdminCatalogueJson,
} from "@/http/admin-catalogue";
import { createProductPreviewSnapshot } from "@/services/admin/catalogue-products";
import type { AdminProductSavePayload } from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.read");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    productId?: string | null;
    payload?: AdminProductSavePayload | null;
  }>(request);
  if (!body) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid or oversized preview payload.");
  }

  const res = await createProductPreviewSnapshot(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ token: res.token, expiresAt: res.expiresAt }, 201);
}
