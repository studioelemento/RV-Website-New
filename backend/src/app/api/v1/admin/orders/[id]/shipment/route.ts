import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { recordOrderShipment } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.update");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    courierName?: string;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
    dispatchDate?: string | null;
    estimatedDeliveryDate?: string | null;
    notes?: string | null;
  }>(request);

  if (!body?.courierName) {
    return adminCatalogueError({ status: 422, code: "COURIER_REQUIRED", message: "Courier name is required." });
  }

  const res = await recordOrderShipment(
    id,
    {
      courierName: body.courierName,
      trackingNumber: body.trackingNumber,
      trackingUrl: body.trackingUrl,
      dispatchDate: body.dispatchDate,
      estimatedDeliveryDate: body.estimatedDeliveryDate,
      notes: body.notes,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.order);
}
