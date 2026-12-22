import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { getAdminPaymentsOverview } from "@/services/payments/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "payments.read");
  if (!auth.ok) return auth.response;

  return adminSuccess(await getAdminPaymentsOverview());
}
