import { adminChallengeCookieName, adminSessionCookieName } from "@shared/admin";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  await relayAdminBackend("/api/v1/admin/auth/logout", {
    method: "POST",
    includeSession: true,
  });

  const response = adminNoStoreJson({ ok: true, data: { signedOut: true } }, 200);
  response.cookies.delete(adminSessionCookieName);
  response.cookies.delete(adminChallengeCookieName);
  return response;
}
