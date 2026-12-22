import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const res = await relayAdminBackend("/api/v1/admin/settings/invoicing", { method: "GET", includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function PATCH(request: NextRequest) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const raw = await request.text();
  let body: unknown = {};
  if (raw.trim()) {
    try { body = JSON.parse(raw); } catch { return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON." } }, 400); }
  }
  const res = await relayAdminBackend("/api/v1/admin/settings/invoicing", { method: "PATCH", body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}
