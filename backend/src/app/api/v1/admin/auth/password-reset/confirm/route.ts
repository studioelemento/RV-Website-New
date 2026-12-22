import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
} from "@/http/admin";
import { completeAdminPasswordReset } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const data = body.data as Record<string, unknown> | null;
  const token = typeof data?.token === "string" ? data.token.trim() : "";
  const password = typeof data?.password === "string" ? data.password : "";
  if (!token) return adminFailure(422, "INVALID_TOKEN", "Password recovery token is required.");

  const res = await completeAdminPasswordReset(token, password, adminCorrelationId(request));
  if (!res.ok) return adminFailure(422, "PASSWORD_RESET_FAILED", res.message);

  return adminSuccess({ reset: true });
}
