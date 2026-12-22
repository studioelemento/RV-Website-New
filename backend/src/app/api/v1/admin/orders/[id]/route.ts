import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import { getAdminOrderDetail } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.read");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const canViewPii = auth.state.admin.permissions.includes("orders.customer_pii");
  const detail = await getAdminOrderDetail(id, canViewPii);
  if (!detail) {
    return adminCatalogueError({ status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." });
  }
  return adminSuccess(detail);
}
