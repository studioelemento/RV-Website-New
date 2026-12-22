import type { ReturnIssueCategory } from "@shared/admin-orders";
import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { createAdminReturnCase, listAdminReturnCases } from "@/services/admin/order-returns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_ISSUES = new Set<ReturnIssueCategory>([
  "DAMAGED",
  "INCORRECT",
  "MISSING",
  "DEFECTIVE",
  "LEGAL_OTHER",
  "CHANGE_OF_MIND",
]);

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.returns");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const canViewPii = auth.state.admin.permissions.includes("orders.customer_pii");

  const data = await listAdminReturnCases(
    {
      search: sp.get("search") ?? undefined,
      status: sp.get("status") ?? undefined,
      issueCategory: sp.get("issueCategory") ?? undefined,
      includeFixtures: sp.get("fixturePreview") === "1",
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
    },
    canViewPii,
  );
  return adminSuccess(data);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "orders.returns");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    orderId?: string;
    issueCategory?: ReturnIssueCategory;
    customerReason?: string;
    items?: { orderItemId: string; quantity: number }[];
    internalNotes?: string | null;
    returnShippingPaidByRv?: boolean;
  }>(request);

  if (!body?.orderId || !body.issueCategory || !VALID_ISSUES.has(body.issueCategory) || !body.customerReason || !Array.isArray(body.items)) {
    return adminCatalogueError({ status: 422, code: "INVALID_RETURN_PAYLOAD", message: "Provide order, issue category, reason, and affected items." });
  }

  const res = await createAdminReturnCase(
    {
      orderId: body.orderId,
      issueCategory: body.issueCategory,
      customerReason: body.customerReason,
      items: body.items,
      internalNotes: body.internalNotes,
      returnShippingPaidByRv: body.returnShippingPaidByRv,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.returnCase, 201);
}
