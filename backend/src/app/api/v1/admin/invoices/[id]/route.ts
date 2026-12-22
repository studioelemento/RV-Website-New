import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import { getTaxInvoiceById } from "@/services/admin/invoices";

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
  return adminSuccess(invoice);
}
