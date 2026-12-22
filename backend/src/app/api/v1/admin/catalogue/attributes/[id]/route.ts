import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import {
  adminCatalogueError,
  adminFailure,
  adminSuccess,
  readAdminCatalogueJson,
} from "@/http/admin-catalogue";
import { saveAdminAttribute } from "@/services/admin/catalogue-taxonomy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "variants.manage");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    name: string;
    slug?: string;
    displayOrder?: number;
    isActive?: boolean;
    values: { id?: string; label: string; slug?: string; isActive?: boolean }[];
  }>(request);
  if (!body || typeof body.name !== "string") {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid attribute payload.");
  }

  const res = await saveAdminAttribute(id, body, {
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ attribute: res.attribute });
}
