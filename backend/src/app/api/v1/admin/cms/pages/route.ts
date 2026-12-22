import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminSuccess } from "@/http/admin-catalogue";
import { listCmsPagesAdmin } from "@/services/cms/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "corporate.read");
  if (!auth.ok) return auth.response;

  const items = await listCmsPagesAdmin();
  return adminSuccess({ items });
}
