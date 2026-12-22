import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(method: "GET" | "POST" | "PATCH", req: NextRequest) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const qs = req.nextUrl.search || "";
  const backendPath = `/api/v1/admin/articles${qs}` as `/api/v1/admin/articles${string}`;
  let body: unknown = undefined;
  if (method !== "GET") {
    const raw = await req.text();
    body = raw.trim() ? JSON.parse(raw) : {};
  }
  const res = await relayAdminBackend(backendPath, { method, body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function GET(r: NextRequest) { return handle("GET", r); }
export async function POST(r: NextRequest) { return handle("POST", r); }
export async function PATCH(r: NextRequest) { return handle("PATCH", r); }
