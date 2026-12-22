import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { deleteUrlRedirect, listUrlRedirects, saveUrlRedirect } from "@/services/settings/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "seo.read");
  if (!auth.ok) return auth.response;
  return adminSuccess({ redirects: await listUrlRedirects() });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "seo.configure");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof saveUrlRedirect>[0];
  const res = await saveUrlRedirect(body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ redirect: res.redirect }, body.id ? 200 : 201);
}

export async function PATCH(request: Request) {
  return POST(request);
}

export async function DELETE(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "seo.configure");
  if (!auth.ok) return auth.response;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return adminFailure(400, "MISSING_ID", "Redirect id is required.");
  const res = await deleteUrlRedirect(id, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ deleted: true });
}
