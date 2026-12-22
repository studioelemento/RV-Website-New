import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const res = await relayAdminBackend("/api/v1/admin/scheduled-tasks", { method: "GET", includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function POST(req: NextRequest) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const body = await req.json().catch(() => ({}));
  const res = await relayAdminBackend("/api/v1/admin/scheduled-tasks", { method: "POST", body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}
