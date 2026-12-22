import type { CreditNoteKind } from "@shared/admin-phase9b";
import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { issueCreditNoteForInvoice } from "@/services/admin/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.issue");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    invoiceId: string;
    kind?: CreditNoteKind;
    reason: string;
    returnCaseId?: string | null;
    refundId?: string | null;
    idempotencyKey?: string | null;
    items: { invoiceItemId: string; quantity: number }[];
  }>(request);
  if (!body || !body.invoiceId || !body.reason || !Array.isArray(body.items)) {
    return adminCatalogueError({ status: 422, code: "INVALID_BODY", message: "invoiceId, reason, and items are required." });
  }

  const result = await issueCreditNoteForInvoice(
    {
      invoiceId: body.invoiceId,
      kind: body.kind ?? "GST_CREDIT_NOTE",
      reason: body.reason,
      returnCaseId: body.returnCaseId,
      refundId: body.refundId,
      idempotencyKey: body.idempotencyKey,
      items: body.items,
    },
    { admin: auth.state.admin },
  );
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.creditNote, result.idempotent ? 200 : 201);
}
