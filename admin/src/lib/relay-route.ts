import { NextResponse } from "next/server";
import { adminFeaturesEnabled } from "./backend-relay";

export function adminNoStoreJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function ensureAdminRelayEnabled(): NextResponse | null {
  if (!adminFeaturesEnabled()) {
    return adminNoStoreJson(
      { ok: false, error: { code: "ADMIN_DISABLED", message: "Administration portal is disabled." } },
      403,
    );
  }
  return null;
}

export async function readRelayBody(request: Request): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        ok: false,
        response: adminNoStoreJson(
          { ok: false, error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
          400,
        ),
      };
    }
    return { ok: true, data: raw as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: adminNoStoreJson(
        { ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON request body." } },
        400,
      ),
    };
  }
}
