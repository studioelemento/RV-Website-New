import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { listNotificationLogs, retryFailedNotification } from "@/services/notifications/delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "notifications.read");
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  return adminSuccess({
    logs: await listNotificationLogs({
      status: searchParams.get("status") ?? undefined,
      search: searchParams.get("search") ?? undefined,
    }),
  });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "notifications.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as { id: string };
  const res = await retryFailedNotification(body.id, { admin: auth.state.admin, correlationId: request.headers.get("x-correlation-id") });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ queued: true });
}
