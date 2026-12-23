import { adminSecurityDefaults } from "@shared/admin";
import { adminAbsoluteTimeoutMs, adminIdleTimeoutMs } from "@/security/admin-config";
import { adminFailure, adminSuccess, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request);
  if (!auth.ok) return auth.response;
  if (!auth.state.admin.permissions.some((p) => p === "admin_accounts.read" || p === "audit_logs.read")) {
    return adminFailure(403, "ADMIN_FORBIDDEN", "You do not have permission to view security policy.");
  }
  return adminSuccess({
    idleMinutes: adminIdleTimeoutMs() / 60_000,
    absoluteHours: adminAbsoluteTimeoutMs() / 3_600_000,
    loginAttempts: adminSecurityDefaults.maxFailedLoginAttempts,
    loginLockMinutes: adminSecurityDefaults.loginLockMinutes,
    mfaAttempts: adminSecurityDefaults.maxFailedMfaAttempts,
    mfaLockMinutes: adminSecurityDefaults.mfaLockMinutes,
  });
}
