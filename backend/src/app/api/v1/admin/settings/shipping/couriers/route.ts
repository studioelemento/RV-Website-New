import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { saveCourierPartner } from "@/services/admin/shipping-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof saveCourierPartner>[0];
  const res = await saveCourierPartner(body, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess(res.overview);
}

export async function PATCH(request: Request) { return POST(request); }
