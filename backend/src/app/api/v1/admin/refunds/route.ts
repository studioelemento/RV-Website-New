import type { RefundType } from "@shared/admin-orders";
import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { createAdminRefundRequest, listAdminRefunds } from "@/services/admin/order-refunds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.refund");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const canViewPii = auth.state.admin.permissions.includes("orders.customer_pii");

  const data = await listAdminRefunds(
    {
      search: sp.get("search") ?? undefined,
      status: sp.get("status") ?? undefined,
      refundType: sp.get("refundType") ?? undefined,
      includeFixtures: sp.get("fixturePreview") === "1",
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
    },
    canViewPii,
  );
  return adminSuccess(data);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.refund");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    orderId?: string;
    refundType?: RefundType;
    requestedAmountInr?: number | string;
    reason?: string;
    cancellationRequestId?: string | null;
    returnCaseId?: string | null;
    idempotencyKey?: string | null;
    items?: { orderItemId: string; quantity: number; allocatedAmountInr: number | string }[];
  }>(request);

  if (!body?.orderId || !body.refundType || !["FULL", "PARTIAL"].includes(body.refundType) || body.requestedAmountInr === undefined || !body.reason) {
    return adminCatalogueError({ status: 422, code: "INVALID_REFUND_PAYLOAD", message: "Provide orderId, refundType, requestedAmountInr, and reason." });
  }

  const res = await createAdminRefundRequest(
    {
      orderId: body.orderId,
      refundType: body.refundType,
      requestedAmountInr: body.requestedAmountInr,
      reason: body.reason,
      cancellationRequestId: body.cancellationRequestId,
      returnCaseId: body.returnCaseId,
      idempotencyKey: body.idempotencyKey,
      items: body.items,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.refund, res.idempotent ? 200 : 201);
}
