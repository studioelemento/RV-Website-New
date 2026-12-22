import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { addBusinessHoliday, deleteBusinessHoliday, toggleBusinessHoliday } from "@/services/admin/business-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{ holidayDate: string; name: string; notes?: string | null }>(request);
  if (!body) return adminCatalogueError({ status: 400, code: "INVALID_JSON", message: "Invalid JSON body." });

  const result = await addBusinessHoliday(body, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.settings, 201);
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{ id: string; isActive: boolean }>(request);
  if (!body || !body.id) return adminCatalogueError({ status: 422, code: "INVALID_BODY", message: "Holiday id is required." });

  const result = await toggleBusinessHoliday(body.id, Boolean(body.isActive), { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.settings);
}

export async function DELETE(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return adminCatalogueError({ status: 422, code: "INVALID_ID", message: "Holiday id is required." });

  const result = await deleteBusinessHoliday(id, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.settings);
}
