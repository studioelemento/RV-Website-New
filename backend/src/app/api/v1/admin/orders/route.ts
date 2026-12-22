import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listAdminOrders } from "@/services/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.read");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const canViewPii = auth.state.admin.permissions.includes("orders.customer_pii");

  const data = await listAdminOrders(
    {
      search: sp.get("search") ?? undefined,
      orderStatus: sp.get("orderStatus") ?? undefined,
      paymentStatus: sp.get("paymentStatus") ?? undefined,
      refundFilter: sp.get("refundFilter") ?? undefined,
      fromDate: sp.get("fromDate") ?? undefined,
      toDate: sp.get("toDate") ?? undefined,
      sort: sp.get("sort") ?? undefined,
      includeFixtures: sp.get("fixturePreview") === "1",
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
    },
    canViewPii,
  );
  return adminSuccess(data);
}
