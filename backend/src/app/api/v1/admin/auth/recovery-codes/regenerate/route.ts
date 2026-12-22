import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { regenerateAdminRecoveryCodes } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request);
  if (!auth.ok) return auth.response;

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const data = body.data as Record<string, unknown> | null;
  const currentPassword = typeof data?.currentPassword === "string" ? data.currentPassword : "";
  const otpCode = typeof data?.otpCode === "string" ? data.otpCode : "";

  const res = await regenerateAdminRecoveryCodes(
    auth.sessionToken,
    currentPassword,
    otpCode,
    adminCorrelationId(request),
  );

  if (!res.ok) return adminFailure(422, "RECOVERY_REGEN_FAILED", res.message);
  return adminSuccess({ recoveryCodes: res.recoveryCodes });
}
