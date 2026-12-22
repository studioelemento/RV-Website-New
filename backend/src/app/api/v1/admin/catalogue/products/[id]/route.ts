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
import {
  getAdminProductDetail,
  saveAdminProduct,
} from "@/services/admin/catalogue-products";
import type { AdminProductSavePayload } from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.read");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const product = await getAdminProductDetail(id);
  if (!product) {
    return adminFailure(404, "PRODUCT_NOT_FOUND", "Product not found.");
  }
  return adminSuccess({ product });
}

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.update");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<AdminProductSavePayload>(request);
  if (!body) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid or oversized JSON payload.");
  }

  const res = await saveAdminProduct(id, body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ product: res.product });
}
