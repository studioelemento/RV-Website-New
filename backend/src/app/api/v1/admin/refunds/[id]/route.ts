import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import { getAdminRefundDetail } from "@/services/admin/order-refunds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.refund");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const detail = await getAdminRefundDetail(
    id,
    auth.state.admin.permissions.includes("orders.customer_pii"),
  );
  if (!detail) return adminCatalogueError({ status: 404, code: "REFUND_NOT_FOUND", message: "Refund record not found." });
  return adminSuccess(detail);
}
