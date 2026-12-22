import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { getSmtpIntegrationDetail, updateSmtpIntegration } from "@/services/integrations/smtp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.read");
  if (!auth.ok) return auth.response;
  return adminSuccess(await getSmtpIntegrationDetail());
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as Parameters<typeof updateSmtpIntegration>[0];
  const res = await updateSmtpIntegration(body, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess(res.smtp);
}
