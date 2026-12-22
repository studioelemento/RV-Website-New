import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { getBusinessCalendarSettingsDto, updateBusinessCalendarSettings } from "@/services/admin/business-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "orders.read");
  if (!auth.ok) return auth.response;
  return adminSuccess(await getBusinessCalendarSettingsDto());
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "shipping.configure");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    workdaysMask: number;
    dispatchMinBusinessDays: number;
    dispatchMaxBusinessDays: number;
    refundInitiationBusinessDays: number;
  }>(request);
  if (!body) {
    return adminCatalogueError({ status: 400, code: "INVALID_JSON", message: "Invalid JSON body." });
  }

  const result = await updateBusinessCalendarSettings(body, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.settings);
}
