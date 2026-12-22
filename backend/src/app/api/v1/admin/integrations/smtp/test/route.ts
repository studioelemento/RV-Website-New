import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { testSmtpConnection } from "@/services/integrations/smtp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;
  let body: { testRecipientEmail?: string } = {};
  try { body = (await request.json()) as typeof body; } catch { body = {}; }
  return adminSuccess(await testSmtpConnection({ admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") }, body.testRecipientEmail));
}
