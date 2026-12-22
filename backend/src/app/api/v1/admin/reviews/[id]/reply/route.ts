import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import {
  saveOfficialReviewReply,
  setOfficialReviewReplyVisibility,
} from "@/services/admin/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.moderate");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{ body?: string; publish?: boolean }>(request);
  if (!body || typeof body.body !== "string") {
    return adminCatalogueError({
      status: 422,
      code: "INVALID_REPLY_PAYLOAD",
      message: "Provide an official response message.",
    });
  }

  const res = await saveOfficialReviewReply(
    id,
    { body: body.body, publish: body.publish === true },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.review);
}

export async function PATCH(request: Request, { params }: Params) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "reviews.moderate");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readAdminCatalogueJson<{ visible?: boolean }>(request);
  if (!body || typeof body.visible !== "boolean") {
    return adminCatalogueError({
      status: 422,
      code: "INVALID_VISIBILITY_PAYLOAD",
      message: "Specify whether the official response should be published (true/false).",
    });
  }

  const res = await setOfficialReviewReplyVisibility(
    id,
    body.visible,
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminCatalogueError(res);
  return adminSuccess(res.review);
}
