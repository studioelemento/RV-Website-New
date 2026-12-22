import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { recordReplacementShipment } from "@/services/admin/order-returns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.returns");
  if (!auth.ok) return auth.response;
  if (!auth.state.admin.permissions.includes("orders.update")) {
    return adminCatalogueError({ status: 403, code: "FORBIDDEN", message: "Order fulfilment update permission required." });
  }

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    courierName?: string;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
    dispatchDate?: string | null;
    estimatedDeliveryDate?: string | null;
    notes?: string | null;
    deductStock?: boolean;
  }>(request);

  if (!body?.courierName) {
    return adminCatalogueError({ status: 422, code: "COURIER_REQUIRED", message: "Courier name is required." });
  }

  const res = await recordReplacementShipment(
    id,
    {
      courierName: body.courierName,
      trackingNumber: body.trackingNumber,
      trackingUrl: body.trackingUrl,
      dispatchDate: body.dispatchDate,
      estimatedDeliveryDate: body.estimatedDeliveryDate,
      notes: body.notes,
      deductStock: body.deductStock !== false,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.returnCase, 201);
}
