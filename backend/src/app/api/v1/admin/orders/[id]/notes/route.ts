import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { addOrderInternalNote } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.update");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{ content?: string }>(request);
  if (!body?.content) {
    return adminCatalogueError({ status: 422, code: "INVALID_NOTE", message: "Note content is required." });
  }

  const res = await addOrderInternalNote(
    id,
    body.content,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.order, 201);
}
