import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { getGoogleAnalyticsAdminConfig, updateGoogleAnalyticsConfig } from "@/services/settings/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.read");
  if (!auth.ok) return auth.response;
  return adminSuccess({ googleAnalytics: await getGoogleAnalyticsAdminConfig() });
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof updateGoogleAnalyticsConfig>[0];
  const res = await updateGoogleAnalyticsConfig(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ googleAnalytics: res.config });
}
