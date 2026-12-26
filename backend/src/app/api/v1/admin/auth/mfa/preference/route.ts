import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import { adminCorrelationId, adminFailure, adminSuccess, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { checkAdminRateLimit } from "@/security/admin-rate-limit";
import { changeAdminMfa } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request);
  if (!auth.ok) return auth.response;
  const limit = await checkAdminRateLimit("mfa_preference", auth.state.admin.id, 5, 15 * 60_000);
  if (!limit.allowed) return adminFailure(429, "RATE_LIMITED", "Too many security-setting attempts. Try again later.");
  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);
  const data = body.data as Record<string, unknown> | null;
  if (typeof data?.enabled !== "boolean" || typeof data.currentPassword !== "string") return adminFailure(422, "INVALID_INPUT", "Choose an MFA setting and enter your current password.");
  const result = await changeAdminMfa(auth.state.admin.id, data.enabled, data.currentPassword, typeof data.otpCode === "string" ? data.otpCode : "", adminCorrelationId(request));
  if (!result.ok) return adminFailure(422, "MFA_CHANGE_FAILED", result.message);
  return adminSuccess(result);
}
