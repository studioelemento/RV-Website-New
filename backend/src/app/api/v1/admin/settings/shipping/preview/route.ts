import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { previewWeightBasedShippingCharge } from "@/services/admin/shipping-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.read");
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const weight = Number(searchParams.get("weightGrams") ?? "0");
  return adminSuccess(await previewWeightBasedShippingCharge(weight));
}
