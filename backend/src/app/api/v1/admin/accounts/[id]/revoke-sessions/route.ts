import {
  adminCorrelationId,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { revokeTargetAdminSessions } from "@/services/admin/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "admin_accounts.manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const revokedCount = await revokeTargetAdminSessions(
    id,
    "ADMIN_REVOKED",
    auth.state.admin.id,
    adminCorrelationId(request),
  );
  return adminSuccess({ revokedCount });
}
