import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { revokeProductPreviewSnapshots } from "@/services/admin/catalogue-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.read");
  if (!auth.ok) return auth.response;

  const body = (await readAdminCatalogueJson<{ token?: string; productId?: string }>(request)) ?? {};
  const result = await revokeProductPreviewSnapshots(
    body,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  return adminSuccess(result);
}
