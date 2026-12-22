import type { IntegrationMode } from "@shared/admin-integrations";
import { guardAdminRequest, requireAuthenticatedAdmin, adminCorrelationId } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { testRazorpayConnection } from "@/services/admin/integrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{ mode?: IntegrationMode }>(request);
  const mode: IntegrationMode = body?.mode === "LIVE" ? "LIVE" : "TEST";

  const result = await testRazorpayConnection(mode, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result);
}
