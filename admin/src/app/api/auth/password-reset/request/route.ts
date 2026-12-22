import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled, readRelayBody } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const parsed = await readRelayBody(request);
  if (!parsed.ok) return parsed.response;

  const relayed = await relayAdminBackend("/api/v1/admin/auth/password-reset/request", {
    method: "POST",
    body: { email: parsed.data.email },
  });

  return adminNoStoreJson(relayed.payload, relayed.status);
}
