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
import { Prisma } from "@/generated/prisma/client";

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

  const filters = {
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
  };

  try {
    return adminSuccess(await listAdminProducts(filters));
  } catch (error) {
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "UNKNOWN";
    // Never log raw database errors, request headers or search terms.
    console.error("[admin/catalogue/products] Product list failed", { code });
    if (code === "P2021" || code === "P2022") {
      return adminFailure(503, "CATALOGUE_SCHEMA_MISMATCH", "The product list needs a database schema check. Check the backend migration status.");
    }
    return adminFailure(503, "CATALOGUE_UNAVAILABLE", "Unable to load products. Retry or check the backend runtime logs.");
  }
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
