import { maxAdminBodyBytes, normalizeAdminEmail } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
} from "@/http/admin";
import { checkAdminRateLimit } from "@/security/admin-rate-limit";
import { requestAdminPasswordReset } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const email = typeof (body.data as Record<string, unknown>)?.email === "string"
    ? normalizeAdminEmail(String((body.data as Record<string, unknown>).email))
    : "";
  if (!email || !email.includes("@")) {
    return adminFailure(422, "INVALID_EMAIL", "Enter a valid administrator email address.");
  }

  const limit = await checkAdminRateLimit("pw_reset", email, 5, 15 * 60_000);
  if (!limit.allowed) {
    return adminFailure(429, "RATE_LIMITED", "Too many recovery requests. Please try again later.");
  }

  const res = await requestAdminPasswordReset(email, adminCorrelationId(request));
  return adminSuccess({ message: res.genericMessage });
}
