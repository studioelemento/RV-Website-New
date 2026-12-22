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
import { listAdminProducts, saveAdminProduct } from "@/services/admin/catalogue-products";
import type { AdminProductSavePayload } from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") || "1");
  const limit = Number(url.searchParams.get("limit") || "15");
  const includeFixtures = url.searchParams.get("fixturePreview") === "1";

  const data = await listAdminProducts({
    search: url.searchParams.get("search") ?? undefined,
    brandId: url.searchParams.get("brandId") ?? undefined,
    categoryId: url.searchParams.get("categoryId") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    publication: url.searchParams.get("publication") ?? undefined,
    purchaseEnabled: url.searchParams.get("purchaseEnabled") ?? undefined,
    stockStatus: url.searchParams.get("stockStatus") ?? undefined,
    sort: url.searchParams.get("sort") ?? undefined,
    includeFixtures,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? limit : 15,
  });

  return adminSuccess(data);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "products.create");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<AdminProductSavePayload>(request);
  if (!body) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid or oversized JSON payload.");
  }

  const res = await saveAdminProduct(null, body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ product: res.product }, 201);
}
