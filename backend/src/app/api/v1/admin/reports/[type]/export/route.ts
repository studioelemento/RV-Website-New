import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError } from "@/http/admin-catalogue";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import {
  buildCsvExport,
  buildCustomerReport,
  buildInventoryReport,
  buildOrderReport,
  buildProductReport,
  buildSalesReport,
  buildSummaryReportPdf,
  buildTaxReport,
  buildXlsxExport,
  resolveReportRange,
} from "@/services/admin/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ type: string }> }) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "reports.export");
  if (!auth.ok) return auth.response;

  const { type } = await context.params;
  const sp = new URL(request.url).searchParams;
  const format = (sp.get("format") || "csv").toLowerCase();
  if (!["csv", "xlsx", "pdf"].includes(format)) {
    return adminCatalogueError({ status: 422, code: "INVALID_FORMAT", message: "Format must be csv, xlsx, or pdf." });
  }

  const range = resolveReportRange({
    preset: sp.get("preset"),
    fromDate: sp.get("fromDate"),
    toDate: sp.get("toDate"),
    fixturePreview: sp.get("fixturePreview") === "1",
  });

  let title = "";
  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (type === "sales") {
    const r = await buildSalesReport(range);
    title = "Sales Report (Original Cohort vs Payment Activity)";
    headers = ["Date (IST)", "Cohort Payments (INR)", "Activity Payments (INR)", "Activity Refunds (INR)", "Paid Orders"];
    rows = r.dailySeries.map((d) => [d.date, d.cohortPaymentsInr, d.activityPaymentsInr, d.activityRefundsInr, d.ordersCount]);
  } else if (type === "orders") {
    const r = await buildOrderReport(range);
    title = "Orders Report";
    headers = ["Order Ref", "Created At", "Order Status", "Payment Status", "Total (INR)", "Confirmed Refund (INR)", "Hours to Dispatch", "Hours to Delivery"];
    rows = r.rows.map((o) => [o.orderReference, o.createdAt, o.orderStatus, o.paymentStatus, o.finalPayableAmountInr, o.confirmedRefundedInr, o.hoursToDispatch ?? "", o.hoursToDelivery ?? ""]);
  } else if (type === "products") {
    const r = await buildProductReport(range);
    title = "Products & SKU Report";
    headers = ["SKU", "Product", "Variant", "Units Sold", "Returned Qty", "Gross (INR)", "Discount (INR)", "Discounted Sales (INR)", "Confirmed Refunds (INR)"];
    rows = r.items.map((i) => [i.sku, i.productName, i.variationSummary ?? "", i.unitsSold, i.returnedQty, i.grossSalesInr, i.discountAllocatedInr, i.discountedSalesInr, i.confirmedRefundAllocatedInr]);
  } else if (type === "customers") {
    const canViewPii = auth.state.admin.permissions.includes("customers.pii");
    const r = await buildCustomerReport(range, canViewPii);
    title = "Customers Report";
    headers = canViewPii
      ? ["Customer", "Email", "Segment", "Paid Orders", "Verified Spending (INR)", "Confirmed Refunds (INR)", "Last Purchase"]
      : ["Customer", "Segment", "Paid Orders", "Verified Spending (INR)", "Confirmed Refunds (INR)", "Last Purchase"];
    rows = r.items.map((i) =>
      canViewPii
        ? [i.displayName, i.email ?? "", i.segment, i.orderCount, i.verifiedSpendingInr, i.confirmedRefundsInr, i.lastPurchaseAt]
        : [i.displayName, i.segment, i.orderCount, i.verifiedSpendingInr, i.confirmedRefundsInr, i.lastPurchaseAt],
    );
  } else if (type === "taxes") {
    const r = await buildTaxReport(range);
    title = "Operational GST Tax Summary (Not a Filed Return)";
    headers = ["HSN", "GST Rate (%)", "Qty", "Taxable (INR)", "CGST (INR)", "SGST (INR)", "UTGST (INR)", "IGST (INR)", "Total Tax (INR)"];
    rows = r.byHsnAndRate.map((h) => [h.hsnCode, h.gstRate, h.quantity, h.taxableInr, h.cgstInr, h.sgstInr, h.utgstInr, h.igstInr, h.totalTaxInr]);
  } else if (type === "inventory") {
    const r = await buildInventoryReport(range);
    title = "Inventory Report";
    headers = ["SKU", "Product", "Managed", "Physical Stock", "Reserved", "Available", "Status"];
    rows = r.items.map((i) => [i.sku, i.productName, i.manageStock ? "Yes" : "No", i.stockQuantity ?? "", i.reservedQuantity, i.availableQuantity ?? "", i.status]);
  } else {
    return adminCatalogueError({ status: 404, code: "INVALID_REPORT_TYPE", message: "Unknown report type." });
  }

  await recordAdminAuditEvent({
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    eventType: "REPORT_EXPORTED",
    targetType: "Report",
    targetRef: `${type}:${format}`,
    outcome: "SUCCESS",
    metadata: { fromDate: range.info.fromDate, toDate: range.info.toDate, rows: rows.length, fixtureMode: range.info.fixtureMode },
  });

  const baseFilename = `rv-brothers-${type}-${range.info.fromDate}-to-${range.info.toDate}`;
  if (format === "csv") {
    const csv = buildCsvExport(headers, rows);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseFilename}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (format === "xlsx") {
    const xlsx = buildXlsxExport(type.toUpperCase(), headers, rows);
    return new Response(Buffer.from(xlsx), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${baseFilename}.xlsx"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const pdf = await buildSummaryReportPdf(
    title,
    `Range: ${range.info.fromDate} to ${range.info.toDate} (${range.info.timezone})${range.info.fixtureMode ? " [ISOLATED FIXTURE DATA]" : ""}`,
    headers,
    rows,
  );
  return new Response(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${baseFilename}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
