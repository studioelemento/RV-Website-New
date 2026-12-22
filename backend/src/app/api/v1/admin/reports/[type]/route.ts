import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import {
  buildCustomerReport,
  buildInventoryReport,
  buildOrderReport,
  buildProductReport,
  buildSalesReport,
  buildTaxReport,
  resolveReportRange,
} from "@/services/admin/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ type: string }> }) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "reports.read");
  if (!auth.ok) return auth.response;

  const { type } = await context.params;
  const sp = new URL(request.url).searchParams;
  const range = resolveReportRange({
    preset: sp.get("preset"),
    fromDate: sp.get("fromDate"),
    toDate: sp.get("toDate"),
    fixturePreview: sp.get("fixturePreview") === "1",
  });

  switch (type) {
    case "sales":
      return adminSuccess(await buildSalesReport(range));
    case "orders":
      return adminSuccess(await buildOrderReport(range));
    case "products":
      return adminSuccess(await buildProductReport(range));
    case "customers": {
      const canViewPii = auth.state.admin.permissions.includes("customers.pii");
      return adminSuccess(await buildCustomerReport(range, canViewPii));
    }
    case "taxes":
      return adminSuccess(await buildTaxReport(range));
    case "inventory":
      return adminSuccess(await buildInventoryReport(range));
    default:
      return adminCatalogueError({ status: 404, code: "INVALID_REPORT_TYPE", message: "Unknown report type." });
  }
}
