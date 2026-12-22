import type { OrderLifecycleAction } from "@shared/admin-orders";
import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { transitionAdminOrderStatus } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const VALID_ACTIONS = new Set<OrderLifecycleAction>([
  "BEGIN_PROCESSING",
  "MARK_PACKED",
  "MARK_SHIPPED",
  "CONFIRM_DELIVERY",
]);

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.update");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    action?: OrderLifecycleAction;
    expectedUpdatedAt?: string | null;
    note?: string | null;
    overrideCancellationHold?: boolean;
  }>(request);

  if (!body?.action || !VALID_ACTIONS.has(body.action)) {
    return adminCatalogueError({ status: 422, code: "INVALID_ACTION", message: "Specify a valid order lifecycle action." });
  }

  const res = await transitionAdminOrderStatus(
    id,
    {
      action: body.action,
      expectedUpdatedAt: body.expectedUpdatedAt,
      note: body.note,
      overrideCancellationHold: body.overrideCancellationHold === true,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.order);
}
