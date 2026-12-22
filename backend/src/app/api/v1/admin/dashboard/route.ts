import { resolveDashboardDateRange } from "@shared/admin-dashboard";
import {
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { getAdminDashboardAnalytics } from "@/services/admin/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "dashboard.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const preset = url.searchParams.get("preset");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const fixtureScopeParam = url.searchParams.get("fixtureScope");

  const resolved = resolveDashboardDateRange({ preset, from, to });
  if (!resolved.ok) {
    return adminFailure(422, "INVALID_DATE_RANGE", resolved.message);
  }

  const fixtureScope =
    fixtureScopeParam === "isolated_preview" && process.env.NODE_ENV !== "production"
      ? "isolated_preview"
      : "genuine";

  const payload = await getAdminDashboardAnalytics(
    auth.state.admin,
    resolved.range,
    { fixtureScope },
  );

  return adminSuccess(payload);
}
