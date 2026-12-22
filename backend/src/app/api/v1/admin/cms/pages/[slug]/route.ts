import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import {
  getCmsPageAdmin,
  issueCmsPreviewToken,
  publishCmsPage,
  restoreCmsVersionToDraft,
  saveCmsPageDraft,
} from "@/services/cms/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Params) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "corporate.read");
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const page = await getCmsPageAdmin(slug);
  if (!page) return adminFailure(404, "PAGE_NOT_FOUND", "CMS page not found.");
  return adminSuccess({ page });
}

export async function PATCH(request: Request, context: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "corporate.update");
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const body = (await request.json()) as Parameters<typeof saveCmsPageDraft>[1];
  const res = await saveCmsPageDraft(slug, body, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ page: res.page });
}

export async function POST(request: Request, context: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "corporate.update");
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  const body = (await request.json()) as {
    action?: "publish" | "restore" | "preview";
    note?: string;
    version?: number;
  };
  const actor = { admin: auth.state.admin, correlationId: adminCorrelationId(request) };

  if (body.action === "publish") {
    const res = await publishCmsPage(slug, body.note, actor);
    if (!res.ok) return adminFailure(res.status, res.code, res.message);
    return adminSuccess({ page: res.page });
  }
  if (body.action === "restore") {
    if (!body.version || !Number.isInteger(body.version)) return adminFailure(400, "MISSING_VERSION", "Version number is required.");
    const res = await restoreCmsVersionToDraft(slug, body.version, actor);
    if (!res.ok) return adminFailure(res.status, res.code, res.message);
    return adminSuccess({ page: res.page });
  }
  if (body.action === "preview") {
    const res = await issueCmsPreviewToken(slug, actor);
    if (!res.ok) return adminFailure(res.status, res.code, res.message);
    return adminSuccess(res);
  }
  return adminFailure(400, "INVALID_ACTION", "Supported actions: publish, restore, preview.");
}
