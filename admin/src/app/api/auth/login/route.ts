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

  const relayed = await relayAdminBackend("/api/v1/admin/auth/login", {
    method: "POST",
    body: {
      email: parsed.data.email,
      password: parsed.data.password,
    },
  });

  if (!relayed.ok || relayed.payload.ok !== true || !relayed.payload.data) {
    return adminNoStoreJson(relayed.payload, relayed.status);
  }

  const data = relayed.payload.data as
    | {
        step: "AUTHENTICATED";
        sessionToken: string;
        state: AdminSessionStateDto;
      }
    | {
        step: "MFA_ENROLMENT_REQUIRED" | "MFA_VERIFICATION_REQUIRED";
        challengeExpiresAt: string;
        challengeToken: string;
      };

  if (data.step === "AUTHENTICATED") {
    const response = adminNoStoreJson(
      {
        ok: true,
        data: {
          step: "AUTHENTICATED",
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

  const response = adminNoStoreJson(
    {
      ok: true,
      data: {
        step: data.step,
        challengeExpiresAt: data.challengeExpiresAt,
      },
    },
    200,
  );
  response.cookies.set(
    adminChallengeCookieName,
    data.challengeToken,
    adminCookieOptions(adminSecurityDefaults.mfaChallengeMinutes * 60),
  );
  return response;
}
