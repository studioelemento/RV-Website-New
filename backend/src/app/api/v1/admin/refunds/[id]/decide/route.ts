import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { approveOrDecideAdminRefund } from "@/services/admin/order-refunds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  // Dual-control financial approval requires dedicated orders.refund.approve permission
  const auth = await requireAuthenticatedAdmin(request, "orders.refund.approve");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    action?: "APPROVE" | "REJECT" | "CANCEL" | "MARK_AWAITING_INITIATION";
    approvedAmountInr?: number | string | null;
    note?: string | null;
  }>(request);

  if (!body?.action || !["APPROVE", "REJECT", "CANCEL", "MARK_AWAITING_INITIATION"].includes(body.action)) {
    return adminCatalogueError({ status: 422, code: "INVALID_ACTION", message: "Specify APPROVE, REJECT, CANCEL, or MARK_AWAITING_INITIATION." });
  }

  const res = await approveOrDecideAdminRefund(
    id,
    {
      action: body.action,
      approvedAmountInr: body.approvedAmountInr,
      note: body.note,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.refund);
}
