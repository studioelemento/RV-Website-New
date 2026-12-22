import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listAdminInventory } from "@/services/admin/catalogue-inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "inventory.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") || "1");
  const limit = Number(url.searchParams.get("limit") || "20");

  const data = await listAdminInventory({
    search: url.searchParams.get("search") ?? undefined,
    brandId: url.searchParams.get("brandId") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    includeFixtures: url.searchParams.get("fixturePreview") === "1" && process.env.NODE_ENV !== "production",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? limit : 20,
  });

  return adminSuccess(data);
}
