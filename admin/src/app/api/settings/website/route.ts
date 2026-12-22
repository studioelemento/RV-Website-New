import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(method: "GET" | "PATCH", req: NextRequest) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  let body: unknown = undefined;
  if (method === "PATCH") {
    const raw = await req.text();
    body = raw.trim() ? JSON.parse(raw) : {};
  }
  const res = await relayAdminBackend("/api/v1/admin/settings/website", { method, body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function GET(r: NextRequest) { return handle("GET", r); }
export async function PATCH(r: NextRequest) { return handle("PATCH", r); }
