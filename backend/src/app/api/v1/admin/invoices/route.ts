import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { issueTaxInvoiceForOrder, listTaxInvoices } from "@/services/admin/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.read");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const data = await listTaxInvoices({
    search: sp.get("search") ?? undefined,
    status: sp.get("status") ?? undefined,
    fixturePreview: sp.get("fixturePreview") === "1",
    page: sp.get("page") ? Number(sp.get("page")) : undefined,
    limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
  });
  return adminSuccess(data);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.issue");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    orderId: string;
    idempotencyKey?: string | null;
    notes?: string | null;
  }>(request);
  if (!body || !body.orderId) {
    return adminCatalogueError({ status: 422, code: "ORDER_ID_REQUIRED", message: "Order ID is required." });
  }

  const result = await issueTaxInvoiceForOrder(
    { orderId: body.orderId, idempotencyKey: body.idempotencyKey, notes: body.notes },
    { admin: auth.state.admin },
  );
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.invoice, result.idempotent ? 200 : 201);
}
