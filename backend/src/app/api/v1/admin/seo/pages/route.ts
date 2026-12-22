import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { listSeoPages, updateSeoPageMetadata } from "@/services/settings/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "seo.read");
  if (!auth.ok) return auth.response;
  return adminSuccess({ pages: await listSeoPages() });
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "seo.configure");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof updateSeoPageMetadata>[0];
  if (!body.pageKey) return adminFailure(400, "MISSING_PAGE_KEY", "pageKey is required.");
  const res = await updateSeoPageMetadata(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ page: res.page });
}
