import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listAdminCancellationRequests } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.cancel");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const canViewPii = auth.state.admin.permissions.includes("orders.customer_pii");

  const data = await listAdminCancellationRequests(
    {
      search: sp.get("search") ?? undefined,
      status: sp.get("status") ?? undefined,
      includeFixtures: sp.get("fixturePreview") === "1",
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
    },
    canViewPii,
  );
  return adminSuccess(data);
}
