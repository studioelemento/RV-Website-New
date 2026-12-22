import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  readAdminChallengeToken,
} from "@/http/admin";
import { checkAdminRateLimit } from "@/security/admin-rate-limit";
import { completeMfaEnrolment, getMfaEnrolmentSetup } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const challengeToken = readAdminChallengeToken(request);
  if (!challengeToken) {
    return adminFailure(401, "MFA_CHALLENGE_MISSING", "Sign in to set up two-factor authentication.");
  }

  const res = await getMfaEnrolmentSetup(challengeToken);
  if (!res.ok) return adminFailure(401, "MFA_CHALLENGE_INVALID", res.message);

  return adminSuccess(res.setup);
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const challengeToken = readAdminChallengeToken(request);
  if (!challengeToken) {
    return adminFailure(401, "MFA_CHALLENGE_MISSING", "Sign in to complete two-factor authentication.");
  }

  const limit = await checkAdminRateLimit("mfa_enrol", challengeToken.slice(0, 16), 10, 10 * 60_000);
  if (!limit.allowed) {
    return adminFailure(429, "RATE_LIMITED", "Too many verification attempts. Please wait.");
  }

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);
  const otpCode = typeof (body.data as Record<string, unknown>)?.code === "string"
    ? String((body.data as Record<string, unknown>).code)
    : "";

  const res = await completeMfaEnrolment(
    challengeToken,
    otpCode,
    request.headers.get("user-agent"),
    adminCorrelationId(request),
  );

  if (!res.ok) {
    return adminFailure(res.code === "CHALLENGE_INVALID" ? 401 : 422, res.code, res.message);
  }

  return adminSuccess({
    sessionToken: res.sessionToken,
    recoveryCodes: res.recoveryCodes,
    state: res.state,
  });
}
