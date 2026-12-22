import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { assignAdminAccountRoles } from "@/services/admin/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "roles.manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const roleKeys = Array.isArray((body.data as Record<string, unknown>)?.roleKeys)
    ? ((body.data as Record<string, unknown>).roleKeys as unknown[]).filter(
        (k): k is string => typeof k === "string",
      )
    : [];

  try {
    const updated = await assignAdminAccountRoles(
      id,
      roleKeys,
      auth.state.admin.id,
      adminCorrelationId(request),
    );
    return adminSuccess({ admin: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "CANNOT_REMOVE_FINAL_SUPER_ADMIN") {
      return adminFailure(409, msg, "Cannot remove SUPER_ADMIN from the final active Super Admin.");
    }
    if (msg === "ADMIN_NOT_FOUND") {
      return adminFailure(404, msg, "Administrator account not found.");
    }
    if (msg === "INVALID_ADMIN_ROLES") {
      return adminFailure(422, msg, "Select at least one valid administrator role.");
    }
    return adminFailure(500, "ROLES_UPDATE_FAILED", "Unable to update administrator roles.");
  }
}
