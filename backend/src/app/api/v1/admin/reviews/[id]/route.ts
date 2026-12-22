import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess } from "@/http/admin-catalogue";
import { getAdminReviewDetail } from "@/services/admin/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.read");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const detail = await getAdminReviewDetail(id, true);
  if (!detail) {
    return adminCatalogueError({ status: 404, code: "REVIEW_NOT_FOUND", message: "Review not found." });
  }
  return adminSuccess(detail);
}
