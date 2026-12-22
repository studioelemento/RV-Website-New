import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError } from "@/http/admin-catalogue";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { getCreditNoteById } from "@/services/admin/invoices";
import { renderCreditNotePdf } from "@/services/admin/invoices-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const note = await getCreditNoteById(id);
  if (!note) return adminCatalogueError({ status: 404, code: "CREDIT_NOTE_NOT_FOUND", message: "Credit note not found." });

  const pdfBytes = await renderCreditNotePdf(note);
  await recordAdminAuditEvent({
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    eventType: "CREDIT_NOTE_PDF_DOWNLOADED",
    targetType: "CreditNote",
    targetRef: note.documentNumber,
    outcome: "SUCCESS",
    metadata: { isPreviewFixture: note.isPreviewFixture },
  });

  const safeName = note.documentNumber.replace(/[^A-Za-z0-9_-]/g, "_");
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
