import { getPrisma } from "@/db/client";
import { adminSuccess, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { resolveConfiguredSupplierStateCode } from "@/services/commercial/tax";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "tax.read");
  if (!auth.ok) return auth.response;
  const canReadProducts = auth.state.admin.permissions.includes("products.read");
  const products = canReadProducts ? await getPrisma().product.findMany({
    select: { id: true, name: true, hsnCode: true, gstRate: true, purchaseEnabled: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 501,
  }) : null;
  return adminSuccess({
    supplierStateCode: resolveConfiguredSupplierStateCode(),
    products: products?.slice(0, 500).map((product) => ({
      id: product.id,
      name: product.name,
      purchaseEnabled: product.purchaseEnabled,
      hsnValid: /^(?:\d{4}|\d{6}|\d{8})$/.test(product.hsnCode ?? ""),
      gstValid: product.gstRate !== null && product.gstRate.greaterThanOrEqualTo(0) && product.gstRate.lessThanOrEqualTo(100),
    })) ?? null,
    truncated: (products?.length ?? 0) > 500,
  });
}
