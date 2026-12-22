import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { getIntegrationsOverviewDto } from "@/services/admin/integrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.read");
  if (!auth.ok) return auth.response;

  const canManage = auth.state.admin.permissions.includes("integrations.manage");
  return adminSuccess(await getIntegrationsOverviewDto(canManage));
}
