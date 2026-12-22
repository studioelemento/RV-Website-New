import { maxAdminBodyBytes, type AdminAccountStatusType } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { updateAdminAccountStatus } from "@/services/admin/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedStatuses = new Set<AdminAccountStatusType>([
  "ACTIVE",
  "SUSPENDED",
  "LOCKED",
  "DEACTIVATED",
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "admin_accounts.manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const status = (body.data as Record<string, unknown>)?.status as AdminAccountStatusType;
  if (!allowedStatuses.has(status)) {
    return adminFailure(422, "INVALID_STATUS", "Specify a valid administrator account status.");
  }

  try {
    const updated = await updateAdminAccountStatus(
      id,
      status,
      auth.state.admin.id,
      adminCorrelationId(request),
    );
    return adminSuccess({ admin: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "CANNOT_DISABLE_FINAL_SUPER_ADMIN") {
      return adminFailure(409, msg, "Cannot disable or suspend the final active Super Admin account.");
    }
    if (msg === "ADMIN_NOT_FOUND") {
      return adminFailure(404, msg, "Administrator account not found.");
    }
    return adminFailure(500, "STATUS_UPDATE_FAILED", "Unable to update administrator status.");
  }
}
