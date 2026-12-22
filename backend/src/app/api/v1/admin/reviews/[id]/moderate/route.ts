import type { AdminReviewModerationAction } from "@shared/admin-reviews";
import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { moderateAdminReview } from "@/services/admin/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const ALLOWED_ACTIONS = new Set<AdminReviewModerationAction>([
  "APPROVE",
  "REJECT",
  "HIDE",
  "RESTORE",
  "SPAM",
  "RETURN_TO_PENDING",
]);

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.moderate");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{ action?: string; reason?: string | null }>(request);
  if (!body || !body.action || !ALLOWED_ACTIONS.has(body.action as AdminReviewModerationAction)) {
    return adminCatalogueError({
      status: 422,
      code: "INVALID_MODERATION_ACTION",
      message: "Provide a valid review moderation action.",
    });
  }

  const res = await moderateAdminReview(
    id,
    { action: body.action as AdminReviewModerationAction, reason: body.reason ?? null },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );

  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.review);
}
