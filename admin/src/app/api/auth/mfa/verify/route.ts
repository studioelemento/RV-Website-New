import {
  adminChallengeCookieName,
  adminSecurityDefaults,
  adminSessionCookieName,
  type AdminSessionStateDto,
} from "@shared/admin";
import { adminCookieOptions, relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled, readRelayBody } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const parsed = await readRelayBody(request);
  if (!parsed.ok) return parsed.response;

  const relayed = await relayAdminBackend("/api/v1/admin/auth/mfa/verify", {
    method: "POST",
    body: {
      code: parsed.data.code,
      useRecoveryCode: parsed.data.useRecoveryCode === true,
    },
    includeChallenge: true,
  });

  if (!relayed.ok || relayed.payload.ok !== true || !relayed.payload.data) {
    return adminNoStoreJson(relayed.payload, relayed.status);
  }

  const data = relayed.payload.data as {
    sessionToken: string;
    state: AdminSessionStateDto;
  };

  const response = adminNoStoreJson(
    {
      ok: true,
      data: {
        state: data.state,
      },
    },
    200,
  );
  response.cookies.set(
    adminSessionCookieName,
    data.sessionToken,
    adminCookieOptions(adminSecurityDefaults.absoluteTimeoutHours * 3600),
  );
  response.cookies.delete(adminChallengeCookieName);
  return response;
}
