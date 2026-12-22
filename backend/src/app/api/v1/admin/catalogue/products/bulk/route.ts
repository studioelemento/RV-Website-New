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
import { bulkUpdateAdminProducts } from "@/services/admin/catalogue-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const body = await readAdminCatalogueJson<{ ids?: string[]; action?: string }>(request);
  if (
    !body ||
    !Array.isArray(body.ids) ||
    (body.action !== "archive" && body.action !== "restore" && body.action !== "feature" && body.action !== "unfeature")
  ) {
    return adminFailure(422, "INVALID_BULK_ACTION", "Provide ids and action (archive|restore|feature|unfeature).");
  }

  const requiredPerm = body.action === "archive" || body.action === "restore" ? "products.publish" : "products.update";
  const auth = await requireAuthenticatedAdmin(request, requiredPerm);
  if (!auth.ok) return auth.response;

  const res = await bulkUpdateAdminProducts(
    { ids: body.ids, action: body.action },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess(res);
}
