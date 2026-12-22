import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { getAdminCustomerProfile, updateCustomerProfileOverlay } from "@/services/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ key: string }> }) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "customers.read");
  if (!auth.ok) return auth.response;

  const { key } = await context.params;
  const fixturePreview = new URL(request.url).searchParams.get("fixturePreview") === "1";
  const result = await getAdminCustomerProfile(key, fixturePreview, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.customer);
}

export async function PATCH(request: Request, context: { params: Promise<{ key: string }> }) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "customers.consent");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    displayNameOverride?: string | null;
    phoneOverride?: string | null;
    internalNote?: string | null;
  }>(request);
  if (!body) {
    return adminCatalogueError({ status: 400, code: "INVALID_JSON", message: "Invalid JSON body." });
  }

  const { key } = await context.params;
  const result = await updateCustomerProfileOverlay(key, body, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess({ updated: true });
}
