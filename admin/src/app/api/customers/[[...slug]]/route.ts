import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

function resolvePath(slug: string[] | undefined, search: string): `/api/v1/admin/customers${string}` | null {
  const segs = slug ?? [];
  if (segs.length > 4) return null;
  for (const seg of segs) {
    if (!/^[a-zA-Z0-9_=-]{1,400}$/.test(seg) || seg.includes("..")) return null;
  }
  const suffix = segs.length > 0 ? `/${segs.join("/")}` : "";
  const cleanSearch = search && search.startsWith("?") ? search : "";
  return `/api/v1/admin/customers${suffix}${cleanSearch}` as `/api/v1/admin/customers${string}`;
}

async function handle(method: "GET" | "POST" | "PATCH", request: NextRequest, params: Params["params"]) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const backendPath = resolvePath(slug, request.nextUrl.search);
  if (!backendPath) return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid customers API path." } }, 404);
  let body: unknown = undefined;
  if (method !== "GET") {
    const raw = await request.text();
    if (raw.trim()) {
      try { body = JSON.parse(raw); } catch { return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON." } }, 400); }
    } else body = {};
  }
  const res = await relayAdminBackend(backendPath, { method, body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function GET(req: NextRequest, { params }: Params) { return handle("GET", req, params); }
export async function POST(req: NextRequest, { params }: Params) { return handle("POST", req, params); }
export async function PATCH(req: NextRequest, { params }: Params) { return handle("PATCH", req, params); }
