import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import {
  listAdminPolicies,
  publishAdminPolicyVersion,
  updateAdminPolicyDraft,
} from "@/services/admin/policies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "policies.read");
  if (!auth.ok) return auth.response;
  const items = await listAdminPolicies();
  return adminSuccess({ items });
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "policies.update");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as {
    versionId: string;
    title: string;
    summary?: string;
    contentHtml: string;
    effectiveAt?: string | null;
    isCompleteLegalText?: boolean;
  };
  if (!body.versionId) return adminFailure(400, "MISSING_VERSION_ID", "Policy version id is required.");
  const res = await updateAdminPolicyDraft(
    body.versionId,
    {
      title: body.title ?? "",
      summary: body.summary,
      contentHtml: body.contentHtml ?? "",
      effectiveAt: body.effectiveAt ?? null,
      isCompleteLegalText: Boolean(body.isCompleteLegalText),
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ updated: true });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "policies.publish");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as { versionId?: string };
  if (!body.versionId) return adminFailure(400, "MISSING_VERSION_ID", "Policy version id is required.");
  const res = await publishAdminPolicyVersion(body.versionId, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ published: true });
}
