import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { correctOrderAddressPreDispatch } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.update");
  if (!auth.ok) return auth.response;
  if (!auth.state.admin.permissions.includes("orders.customer_pii")) {
    return adminCatalogueError({ status: 403, code: "FORBIDDEN", message: "Customer address access permission required." });
  }

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    addressType?: "DELIVERY" | "BILLING";
    recipientName?: string;
    addressLine1?: string;
    locality?: string | null;
    landmark?: string | null;
    postalCode?: string;
    city?: string;
    stateCode?: string;
    stateName?: string;
    reason?: string;
  }>(request);

  if (!body?.addressType || !body.recipientName || !body.addressLine1 || !body.postalCode || !body.city || !body.stateCode || !body.stateName || !body.reason) {
    return adminCatalogueError({ status: 422, code: "INVALID_ADDRESS_PAYLOAD", message: "Complete all required address fields and correction reason." });
  }

  const res = await correctOrderAddressPreDispatch(
    id,
    {
      addressType: body.addressType,
      recipientName: body.recipientName,
      addressLine1: body.addressLine1,
      locality: body.locality,
      landmark: body.landmark,
      postalCode: body.postalCode,
      city: body.city,
      stateCode: body.stateCode,
      stateName: body.stateName,
      reason: body.reason,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.order);
}
