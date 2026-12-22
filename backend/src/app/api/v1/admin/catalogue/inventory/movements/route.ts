import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listInventoryMovements } from "@/services/admin/catalogue-inventory";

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

  const data = await listInventoryMovements({
    variantId: url.searchParams.get("variantId") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? limit : 20,
  });

  return adminSuccess(data);
}
