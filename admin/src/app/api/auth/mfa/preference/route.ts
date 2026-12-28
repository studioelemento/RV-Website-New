import { adminChallengeCookieName, adminSessionCookieName, adminSecurityDefaults } from "@shared/admin";
import { adminCookieOptions, relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled, readRelayBody } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const parsed = await readRelayBody(request);
  if (!parsed.ok) return parsed.response;
  const relayed = await relayAdminBackend("/api/v1/admin/auth/mfa/preference", {
    method: "POST", includeSession: true,
    body: { enabled: parsed.data.enabled, currentPassword: parsed.data.currentPassword, otpCode: parsed.data.otpCode },
  });
  if (!relayed.ok || relayed.payload.ok !== true || !relayed.payload.data) return adminNoStoreJson(relayed.payload, relayed.status);
  const data = relayed.payload.data as { challengeToken?: string };
  const response = adminNoStoreJson({ ok: true, data: { enrolmentRequired: Boolean(data.challengeToken) } }, 200);
  response.cookies.delete(adminSessionCookieName);
  if (data.challengeToken) {
    response.cookies.set(adminChallengeCookieName, data.challengeToken, adminCookieOptions(adminSecurityDefaults.mfaChallengeMinutes * 60));
  } else {
    response.cookies.delete(adminChallengeCookieName);
  }
  return response;
}
