import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { executeRazorpayRefund } from "@/services/payments/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "orders.refund.approve");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const result = await executeRazorpayRefund(id, {
    admin: auth.state.admin,
    correlationId: request.headers.get("x-correlation-id"),
  });
  if (!result.ok) {
    return adminFailure(result.status, result.code, result.message);
  }
  return adminSuccess(result);
}
