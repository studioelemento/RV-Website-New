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
  listAdminBrands,
  saveAdminBrand,
} from "@/services/admin/catalogue-taxonomy";
import type { AdminMediaSourceType } from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "brands.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const items = await listAdminBrands({
    search: url.searchParams.get("search") ?? undefined,
    includeArchived: url.searchParams.get("includeArchived") === "1",
  });
  return adminSuccess({ items });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "brands.manage");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    name: string;
    slug?: string;
    description?: string;
    logoSource?: AdminMediaSourceType | null;
    logoKey?: string | null;
    logoAlt?: string;
    isActive?: boolean;
  }>(request);
  if (!body || typeof body.name !== "string") {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid brand payload.");
  }

  const res = await saveAdminBrand(null, body, {
    adminUserId: auth.state.admin.id,
    actorEmail: auth.state.admin.email,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ brand: res.brand }, 201);
}
