import type { ReturnItemDisposition } from "@shared/admin-orders";
import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { reconcileReturnItemInventory } from "@/services/admin/order-returns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "inventory.adjust");
  if (!auth.ok) return auth.response;
  if (!auth.state.admin.permissions.includes("orders.returns")) {
    return adminCatalogueError({ status: 403, code: "FORBIDDEN", message: "Return management permission required." });
  }

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    returnCaseItemId?: string;
    disposition?: ReturnItemDisposition;
    restockQuantity?: number;
    reason?: string;
  }>(request);

  if (!body?.returnCaseItemId || !body.disposition || typeof body.restockQuantity !== "number" || !body.reason) {
    return adminCatalogueError({ status: 422, code: "INVALID_RECONCILE_PAYLOAD", message: "Provide return item, disposition, restock quantity, and reason." });
  }

  const res = await reconcileReturnItemInventory(
    id,
    {
      returnCaseItemId: body.returnCaseItemId,
      disposition: body.disposition,
      restockQuantity: body.restockQuantity,
      reason: body.reason,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.returnCase);
}
