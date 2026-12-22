import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import { duplicateAdminProductAsDraft } from "@/services/admin/catalogue-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.create");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const res = await duplicateAdminProductAsDraft(id, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ product: res.product }, 201);
}
