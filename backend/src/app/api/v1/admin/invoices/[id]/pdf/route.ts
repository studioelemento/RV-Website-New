import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError } from "@/http/admin-catalogue";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { getTaxInvoiceById } from "@/services/admin/invoices";
import { renderTaxInvoicePdf } from "@/services/admin/invoices-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const invoice = await getTaxInvoiceById(id);
  if (!invoice) return adminCatalogueError({ status: 404, code: "INVOICE_NOT_FOUND", message: "Invoice not found." });

  const pdfBytes = await renderTaxInvoicePdf(invoice);
  await recordAdminAuditEvent({
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    eventType: "TAX_INVOICE_PDF_DOWNLOADED",
    targetType: "TaxInvoice",
    targetRef: invoice.documentNumber,
    outcome: "SUCCESS",
    metadata: { isPreviewFixture: invoice.isPreviewFixture },
  });

  const safeName = invoice.documentNumber.replace(/[^A-Za-z0-9_-]/g, "_");
  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
