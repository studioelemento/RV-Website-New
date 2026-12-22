import QRCode from "qrcode";
import {
  adminChallengeCookieName,
  adminSecurityDefaults,
  adminSessionCookieName,
  type AdminMfaSetupDto,
  type AdminSessionStateDto,
} from "@shared/admin";
import { adminCookieOptions, relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled, readRelayBody } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const relayed = await relayAdminBackend("/api/v1/admin/auth/mfa/enrol", {
    method: "GET",
    includeChallenge: true,
  });

  if (!relayed.ok || relayed.payload.ok !== true || !relayed.payload.data) {
    return adminNoStoreJson(relayed.payload, relayed.status);
  }

  const setup = relayed.payload.data as AdminMfaSetupDto;
  const qrDataUrl = await QRCode.toDataURL(setup.otpauthUri, {
    width: 220,
    margin: 2,
    color: { dark: "#102B3F", light: "#FFFFFF" },
  });

  return adminNoStoreJson({
    ok: true,
    data: {
      email: setup.email,
      issuer: setup.issuer,
      manualKey: setup.manualKey,
      qrDataUrl,
    },
  });
}

export async function POST(request: Request) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const parsed = await readRelayBody(request);
  if (!parsed.ok) return parsed.response;

  const relayed = await relayAdminBackend("/api/v1/admin/auth/mfa/enrol", {
    method: "POST",
    body: { code: parsed.data.code },
    includeChallenge: true,
  });

  if (!relayed.ok || relayed.payload.ok !== true || !relayed.payload.data) {
    return adminNoStoreJson(relayed.payload, relayed.status);
  }

  const data = relayed.payload.data as {
    sessionToken: string;
    recoveryCodes: string[];
    state: AdminSessionStateDto;
  };

  const response = adminNoStoreJson(
    {
      ok: true,
      data: {
        recoveryCodes: data.recoveryCodes,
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
