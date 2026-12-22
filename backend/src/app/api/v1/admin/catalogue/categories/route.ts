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
  listAdminCategories,
  saveAdminCategory,
} from "@/services/admin/catalogue-taxonomy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "categories.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const items = await listAdminCategories({
    search: url.searchParams.get("search") ?? undefined,
    includeArchived: url.searchParams.get("includeArchived") === "1",
  });
  return adminSuccess({ items });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "categories.manage");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    name: string;
    slug?: string;
    description?: string;
    parentId?: string | null;
    displayOrder?: number;
    isActive?: boolean;
  }>(request);
  if (!body || typeof body.name !== "string") {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid category payload.");
  }

  const res = await saveAdminCategory(null, body, {
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ category: res.category }, 201);
}
