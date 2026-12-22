import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { withdrawCustomerMarketingConsent } from "@/services/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ key: string }> }) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "customers.consent");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{ reason?: string }>(request);
  if (!body || typeof body.reason !== "string") {
    return adminCatalogueError({ status: 422, code: "REASON_REQUIRED", message: "Provide a withdrawal reason." });
  }

  const { key } = await context.params;
  const result = await withdrawCustomerMarketingConsent(key, body.reason, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess({ withdrawnCount: result.withdrawnCount });
}
