import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

function resolvePath(slug: string[] | undefined, search: string): `/api/v1/admin/settings/business-calendar${string}` | null {
  const segs = slug ?? [];
  if (segs.length > 2) return null;
  for (const seg of segs) {
    if (!/^[a-z0-9_-]{1,40}$/.test(seg)) return null;
  }
  const suffix = segs.length > 0 ? `/${segs.join("/")}` : "";
  return `/api/v1/admin/settings/business-calendar${suffix}${search || ""}` as `/api/v1/admin/settings/business-calendar${string}`;
}

async function handle(method: "GET" | "POST" | "PATCH" | "DELETE", request: NextRequest, params: Params["params"]) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const backendPath = resolvePath(slug, request.nextUrl.search);
  if (!backendPath) return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid calendar path." } }, 404);
  let body: unknown = undefined;
  if (method === "POST" || method === "PATCH") {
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
export async function DELETE(req: NextRequest, { params }: Params) { return handle("DELETE", req, params); }
