import type { ReturnCaseStatus, ReturnResolutionType } from "@shared/admin-orders";
import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { getAdminReturnCaseDetail, updateReturnCaseWorkflow } from "@/services/admin/order-returns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.returns");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const detail = await getAdminReturnCaseDetail(
    id,
    auth.state.admin.permissions.includes("orders.customer_pii"),
  );
  if (!detail) return adminCatalogueError({ status: 404, code: "RETURN_CASE_NOT_FOUND", message: "Return case not found." });
  return adminSuccess(detail);
}

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.returns");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    nextStatus?: ReturnCaseStatus;
    resolutionType?: ReturnResolutionType | null;
    customerResolutionSummary?: string | null;
    internalNotes?: string | null;
    returnShippingPaidByRv?: boolean;
    note?: string | null;
    createRefundAmountInr?: number | string | null;
  }>(request);

  if (!body?.nextStatus) {
    return adminCatalogueError({ status: 422, code: "INVALID_RETURN_STATUS", message: "Specify nextStatus." });
  }

  const res = await updateReturnCaseWorkflow(
    id,
    {
      nextStatus: body.nextStatus,
      resolutionType: body.resolutionType,
      customerResolutionSummary: body.customerResolutionSummary,
      internalNotes: body.internalNotes,
      returnShippingPaidByRv: body.returnShippingPaidByRv,
      note: body.note,
      createRefundAmountInr: body.createRefundAmountInr,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.returnCase);
}
