import { orderSessionHeader } from "@shared/orders";
import { getPrisma } from "@/db/client";
import { guardOrderRead } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { getTaxInvoiceById } from "@/services/admin/invoices";
import { renderTaxInvoicePdf } from "@/services/admin/invoices-pdf";
import { getProtectedGuestOrder } from "@/services/orders/orders";
import { validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ orderReference: string }> }) {
  const blocked = guardOrderRead();
  if (blocked) return blocked;

  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
  const access = await getProtectedGuestOrder(orderReference, orderSessionToken);
  if (access.kind === "unauthorized") {
    return failure(403, "ORDER_ACCESS_DENIED", "Valid guest session credentials are required to download this invoice.");
  }
  if (access.kind !== "found") {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  const prisma = getPrisma();
  const invRow = await prisma.taxInvoice.findFirst({
    where: {
      order: { orderReference: access.order.orderReference },
      status: "ISSUED",
    },
    orderBy: { issueDate: "desc" },
    select: { id: true },
  });
  if (!invRow) {
    return failure(404, "INVOICE_NOT_AVAILABLE", "No issued invoice is available for this order yet.");
  }

  const inv = await getTaxInvoiceById(invRow.id, prisma);
  if (!inv) {
    return failure(404, "INVOICE_NOT_AVAILABLE", "No issued invoice is available for this order yet.");
  }

  const pdfBytes = await renderTaxInvoicePdf(inv);
  const safeName = inv.documentNumber.replace(/[^A-Za-z0-9_-]/g, "_");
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
