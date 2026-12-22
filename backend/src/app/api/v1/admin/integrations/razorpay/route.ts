import type { IntegrationMode } from "@shared/admin-integrations";
import { guardAdminRequest, requireAuthenticatedAdmin, adminCorrelationId } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { updateRazorpayIntegration } from "@/services/admin/integrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    isEnabled?: boolean;
    mode?: IntegrationMode;
    testKeyId?: string | null;
    testKeySecret?: string | null;
    testWebhookSecret?: string | null;
    liveKeyId?: string | null;
    liveKeySecret?: string | null;
    liveWebhookSecret?: string | null;
    otpCode?: string | null;
  }>(request);
  if (!body) {
    return adminCatalogueError({ status: 400, code: "INVALID_JSON", message: "Invalid JSON body." });
  }

  const result = await updateRazorpayIntegration(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.overview);
}
