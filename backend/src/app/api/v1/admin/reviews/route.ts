import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listAdminReviews } from "@/services/admin/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.read");
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const ratingRaw = sp.get("rating");
  const rating = ratingRaw && /^[1-5]$/.test(ratingRaw) ? Number(ratingRaw) : null;

  const data = await listAdminReviews({
    search: sp.get("search") ?? undefined,
    status: sp.get("status") ?? undefined,
    productId: sp.get("productId") ?? undefined,
    rating,
    source: sp.get("source") ?? undefined,
    fromDate: sp.get("fromDate") ?? undefined,
    toDate: sp.get("toDate") ?? undefined,
    sort: sp.get("sort") ?? undefined,
    includeFixtures: sp.get("fixturePreview") === "1",
    page: sp.get("page") ? Number(sp.get("page")) : undefined,
    limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
  });

  return adminSuccess(data);
}
