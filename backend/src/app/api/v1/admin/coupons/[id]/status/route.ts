import type { AdminCouponLifecycleAction } from "@shared/admin-coupons";
import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { transitionAdminCouponStatus } from "@/services/admin/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const ALLOWED_ACTIONS = new Set<AdminCouponLifecycleAction>([
  "ACTIVATE",
  "DEACTIVATE",
  "ARCHIVE",
  "RESTORE",
]);

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "coupons.manage");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{
    action?: string;
    expectedUpdatedAt?: string | null;
  }>(request);

  if (!body || !body.action || !ALLOWED_ACTIONS.has(body.action as AdminCouponLifecycleAction)) {
    return adminCatalogueError({
      status: 422,
      code: "INVALID_COUPON_ACTION",
      message: "Specify a valid coupon lifecycle action (ACTIVATE, DEACTIVATE, ARCHIVE, RESTORE).",
    });
  }

  const res = await transitionAdminCouponStatus(
    id,
    body.action as AdminCouponLifecycleAction,
    body.expectedUpdatedAt ?? null,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.coupon);
}
