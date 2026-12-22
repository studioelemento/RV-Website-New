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
import { verifyMfaChallenge } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const challengeToken = readAdminChallengeToken(request);
  if (!challengeToken) {
    return adminFailure(401, "MFA_CHALLENGE_MISSING", "Sign in before verifying two-factor authentication.");
  }

  const limit = await checkAdminRateLimit("mfa_verify", challengeToken.slice(0, 16), 10, 10 * 60_000);
  if (!limit.allowed) {
    return adminFailure(429, "RATE_LIMITED", "Too many verification attempts. Please try again later.");
  }

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const data = body.data as Record<string, unknown> | null;
  const code = typeof data?.code === "string" ? data.code : "";
  const useRecoveryCode = data?.useRecoveryCode === true;

  const res = await verifyMfaChallenge(
    challengeToken,
    code,
    useRecoveryCode,
    request.headers.get("user-agent"),
    adminCorrelationId(request),
  );

  if (!res.ok) {
    const status = res.code === "CHALLENGE_INVALID" ? 401 : res.code === "MFA_LOCKED" ? 423 : 422;
    return adminFailure(status, res.code, res.message);
  }

  return adminSuccess({
    sessionToken: res.sessionToken,
    state: res.state,
  });
}
