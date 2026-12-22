import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { listAdminArticles, saveAdminArticle } from "@/services/admin/articles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "articles.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const items = await listAdminArticles({
    status: url.searchParams.get("status") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
  });
  return adminSuccess({ items });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "articles.update");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as Parameters<typeof saveAdminArticle>[0];
  if (body.status === "PUBLISHED" && !auth.state.admin.permissions.includes("articles.publish")) {
    return adminFailure(403, "PERMISSION_DENIED", "Publishing articles requires articles.publish permission.");
  }
  const res = await saveAdminArticle(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess(res, body.id ? 200 : 201);
}

export async function PATCH(request: Request) {
  return POST(request);
}
