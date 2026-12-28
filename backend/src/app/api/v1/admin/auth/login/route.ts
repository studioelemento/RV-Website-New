import { maxAdminBodyBytes, normalizeAdminEmail } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
} from "@/http/admin";
import { checkAdminRateLimit } from "@/security/admin-rate-limit";
import { loginAdminWithPassword } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const data = body.data as Record<string, unknown> | null;
  const email = typeof data?.email === "string" ? normalizeAdminEmail(data.email) : "";
  const password = typeof data?.password === "string" ? data.password : "";
  if (!email || !email.includes("@") || !password) {
    return adminFailure(422, "INVALID_LOGIN_INPUT", "Enter your email address and password.");
  }

  const limit = await checkAdminRateLimit("login", email, 10, 10 * 60_000);
  if (!limit.allowed) {
    return adminFailure(429, "RATE_LIMITED", "Too many login attempts. Please wait and try again.");
  }

  const result = await loginAdminWithPassword(
    email,
    password,
    adminCorrelationId(request),
    undefined,
    undefined,
    request.headers.get("user-agent"),
    "WEB",
  );
  if (!result.ok) {
    const status = result.code === "ACCOUNT_LOCKED" ? 423 : 401;
    return adminFailure(status, result.code, result.message);
  }

  if (result.step === "AUTHENTICATED") {
    return adminSuccess({
      step: "AUTHENTICATED",
      sessionToken: result.sessionToken,
      state: result.state,
    });
  }

  return adminSuccess({
    step: result.step,
    challengeExpiresAt: result.challengeExpiresAt,
    challengeToken: result.challengeToken,
  });
}
