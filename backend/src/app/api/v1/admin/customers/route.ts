import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listAdminCustomers } from "@/services/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "customers.read");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const data = await listAdminCustomers(
    {
      search: sp.get("search") ?? undefined,
      activity: (sp.get("activity") as "ALL" | "PURCHASING" | "UNPAID_ONLY" | "RETURNING") ?? undefined,
      consent: (sp.get("consent") as "ALL" | "CONSENTED" | "WITHDRAWN" | "NO_CONSENT" | "NOT_RECORDED") ?? undefined,
      fromDate: sp.get("fromDate") ?? undefined,
      toDate: sp.get("toDate") ?? undefined,
      sort: (sp.get("sort") as "recent" | "spending" | "orders" | "name") ?? undefined,
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
      fixturePreview: sp.get("fixturePreview") === "1",
    },
    { admin: auth.state.admin },
  );
  return adminSuccess(data);
}
