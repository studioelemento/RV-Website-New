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
  archiveOrRestoreCategory,
  saveAdminCategory,
} from "@/services/admin/catalogue-taxonomy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "categories.manage");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    action?: "archive" | "restore";
    reassignToCategoryId?: string | null;
    name?: string;
    slug?: string;
    description?: string;
    parentId?: string | null;
    displayOrder?: number;
    isActive?: boolean;
  }>(request);
  if (!body) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid category payload.");
  }

  const actor = {
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    correlationId: adminCorrelationId(request),
  };

  if (body.action === "archive" || body.action === "restore") {
    const res = await archiveOrRestoreCategory(id, body.action, actor, body.reassignToCategoryId);
    if (!res.ok) return adminCatalogueError(res);
    return adminSuccess({ updated: true });
  }

  if (typeof body.name !== "string") {
    return adminFailure(400, "INVALID_PAYLOAD", "Category name is required.");
  }

  const res = await saveAdminCategory(
    id,
    {
      name: body.name,
      slug: body.slug,
      description: body.description,
      parentId: body.parentId,
      displayOrder: body.displayOrder,
      isActive: body.isActive,
    },
    actor,
  );
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ category: res.category });
}
