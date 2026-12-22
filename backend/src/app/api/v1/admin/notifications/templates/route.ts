import type { EmailTemplateKey } from "@shared/phase10b";
import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { listEmailTemplatesDto, restoreDefaultEmailTemplate, updateEmailTemplate } from "@/services/notifications/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "notifications.read");
  if (!auth.ok) return auth.response;
  return adminSuccess({ templates: await listEmailTemplatesDto() });
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "notifications.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as { key: EmailTemplateKey; subject: string; bodyHtml: string; isEnabled?: boolean };
  const res = await updateEmailTemplate(body.key, body, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ template: res.template });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "notifications.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as { key: EmailTemplateKey; action: "restore" };
  if (body.action !== "restore") return adminFailure(400, "INVALID_ACTION", "Unsupported template action.");
  const res = await restoreDefaultEmailTemplate(body.key, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ template: res.template });
}
