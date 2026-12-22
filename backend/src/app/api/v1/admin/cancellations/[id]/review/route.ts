import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { reviewAdminCancellationRequest } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.cancel");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    decision?: "UNDER_REVIEW" | "APPROVE" | "REJECT";
    note?: string | null;
    restorePhysicalStock?: boolean;
  }>(request);

  if (!body?.decision || !["UNDER_REVIEW", "APPROVE", "REJECT"].includes(body.decision)) {
    return adminCatalogueError({ status: 422, code: "INVALID_DECISION", message: "Choose UNDER_REVIEW, APPROVE, or REJECT." });
  }

  const res = await reviewAdminCancellationRequest(
    id,
    {
      decision: body.decision,
      note: body.note,
      restorePhysicalStock: body.restorePhysicalStock === true,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res);
}
