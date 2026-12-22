import {
  adminCorrelationId,
  adminSuccess,
  guardAdminRequest,
  readAdminSessionToken,
} from "@/http/admin";
import { logoutAdminSession } from "@/services/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const token = readAdminSessionToken(request);
  if (token) {
    await logoutAdminSession(token, adminCorrelationId(request));
  }

  return adminSuccess({ loggedOut: true });
}
