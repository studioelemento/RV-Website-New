import type { AdminCouponSavePayload } from "@shared/admin-coupons";
import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import {
  getAdminCouponDetail,
  getAdminCouponUsageReport,
  updateAdminCoupon,
} from "@/services/admin/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "coupons.read");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const sp = new URL(request.url).searchParams;
  const includeFixtures = sp.get("fixturePreview") === "1";

  if (sp.get("report") === "1") {
    const report = await getAdminCouponUsageReport(id, includeFixtures);
    if (!report) {
      return adminCatalogueError({ status: 404, code: "COUPON_NOT_FOUND", message: "Coupon not found." });
    }
    return adminSuccess(report);
  }

  const detail = await getAdminCouponDetail(id, includeFixtures);
  if (!detail) {
    return adminCatalogueError({ status: 404, code: "COUPON_NOT_FOUND", message: "Coupon not found." });
  }
  return adminSuccess(detail);
}

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "coupons.manage");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<AdminCouponSavePayload>(request);
  if (!body) {
    return adminCatalogueError({
      status: 400,
      code: "INVALID_JSON",
      message: "Provide a valid JSON coupon payload.",
    });
  }

  const res = await updateAdminCoupon(
    id,
    body,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.coupon);
}
