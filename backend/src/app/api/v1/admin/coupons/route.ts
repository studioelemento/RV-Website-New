import type { AdminCouponSavePayload } from "@shared/admin-coupons";
import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { createAdminCoupon, listAdminCoupons } from "@/services/admin/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "coupons.read");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const data = await listAdminCoupons({
    search: sp.get("search") ?? undefined,
    discountType: sp.get("discountType") ?? undefined,
    status: sp.get("status") ?? undefined,
    validFrom: sp.get("validFrom") ?? undefined,
    validTo: sp.get("validTo") ?? undefined,
    sort: sp.get("sort") ?? undefined,
    includeFixtures: sp.get("fixturePreview") === "1",
    page: sp.get("page") ? Number(sp.get("page")) : undefined,
    limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
  });
  return adminSuccess(data);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "coupons.manage");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<AdminCouponSavePayload & { isPreviewFixture?: boolean }>(request);
  if (!body) {
    return adminCatalogueError({
      status: 400,
      code: "INVALID_JSON",
      message: "Provide a valid JSON coupon payload.",
    });
  }

  const sp = new URL(request.url).searchParams;
  const res = await createAdminCoupon(
    body,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
    { isPreviewFixture: sp.get("fixturePreview") === "1" || body.isPreviewFixture === true },
  );

  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.coupon, 201);
}
