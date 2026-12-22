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
import {
  archiveOrRestoreBrand,
  saveAdminBrand,
} from "@/services/admin/catalogue-taxonomy";
import type { AdminMediaSourceType } from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "brands.manage");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    action?: "archive" | "restore";
    name?: string;
    slug?: string;
    description?: string;
    logoSource?: AdminMediaSourceType | null;
    logoKey?: string | null;
    logoAlt?: string;
    isActive?: boolean;
  }>(request);
  if (!body) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid brand payload.");
  }

  const actor = {
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    correlationId: adminCorrelationId(request),
  };

  if (body.action === "archive" || body.action === "restore") {
    const res = await archiveOrRestoreBrand(id, body.action, actor);
    if (!res.ok) return adminCatalogueError(res);
    return adminSuccess({ updated: true });
  }

  if (typeof body.name !== "string") {
    return adminFailure(400, "INVALID_PAYLOAD", "Brand name is required.");
  }

  const res = await saveAdminBrand(
    id,
    {
      name: body.name,
      slug: body.slug,
      description: body.description,
      logoSource: body.logoSource,
      logoKey: body.logoKey,
      logoAlt: body.logoAlt,
      isActive: body.isActive,
    },
    actor,
  );
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ brand: res.brand });
}
