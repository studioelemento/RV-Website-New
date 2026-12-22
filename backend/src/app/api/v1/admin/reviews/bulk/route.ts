import type { AdminReviewModerationAction } from "@shared/admin-reviews";
import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { bulkModerateAdminReviews } from "@/services/admin/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set<AdminReviewModerationAction>([
  "APPROVE",
  "REJECT",
  "HIDE",
  "RESTORE",
  "SPAM",
  "RETURN_TO_PENDING",
]);

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.moderate");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    reviewIds?: string[];
    action?: string;
    reason?: string | null;
  }>(request);

  if (!body || !Array.isArray(body.reviewIds) || !body.action || !ALLOWED_ACTIONS.has(body.action as AdminReviewModerationAction)) {
    return adminCatalogueError({
      status: 422,
      code: "INVALID_BULK_PAYLOAD",
      message: "Provide reviewIds and a valid moderation action.",
    });
  }

  const res = await bulkModerateAdminReviews(
    {
      reviewIds: body.reviewIds,
      action: body.action as AdminReviewModerationAction,
      reason: body.reason ?? null,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );

  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess({ updatedIds: res.updatedIds, skipped: res.skipped });
}
