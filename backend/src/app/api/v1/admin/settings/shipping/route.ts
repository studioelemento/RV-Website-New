import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { archiveShippingWeightSlab, getShippingSettingsOverview, saveShippingWeightSlab } from "@/services/admin/shipping-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.read");
  if (!auth.ok) return auth.response;
  return adminSuccess(await getShippingSettingsOverview(auth.state.admin.permissions.includes("shipping.configure")));
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof saveShippingWeightSlab>[0];
  const res = await saveShippingWeightSlab(body, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess(res.overview);
}

export async function PATCH(request: Request) { return POST(request); }

export async function DELETE(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") ?? "";
  if (!id) return adminFailure(400, "MISSING_ID", "Slab id is required.");
  const res = await archiveShippingWeightSlab(id, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess(res.overview);
}
