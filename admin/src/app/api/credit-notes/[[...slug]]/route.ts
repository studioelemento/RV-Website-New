import type { NextRequest } from "next/server";
import { relayAdminBackend, relayAdminBinary } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

function resolvePath(slug: string[] | undefined, search: string): `/api/v1/admin/credit-notes${string}` | null {
  const segs = slug ?? [];
  if (segs.length > 3) return null;
  for (const seg of segs) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(seg) || seg.includes("..")) return null;
  }
  const suffix = segs.length > 0 ? `/${segs.join("/")}` : "";
  const cleanSearch = search && search.startsWith("?") ? search : "";
  return `/api/v1/admin/credit-notes${suffix}${cleanSearch}` as `/api/v1/admin/credit-notes${string}`;
}

export async function GET(request: NextRequest, { params }: Params) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const backendPath = resolvePath(slug, request.nextUrl.search);
  if (!backendPath) return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid credit-notes API path." } }, 404);
  if (slug && slug[slug.length - 1] === "pdf") {
    return relayAdminBinary(backendPath);
  }
  const res = await relayAdminBackend(backendPath, { method: "GET", includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function POST(request: NextRequest, { params }: Params) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const backendPath = resolvePath(slug, request.nextUrl.search);
  if (!backendPath) return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid credit-notes API path." } }, 404);
  const raw = await request.text();
  let body: unknown = {};
  if (raw.trim()) {
    try { body = JSON.parse(raw); } catch { return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON." } }, 400); }
  }
  const res = await relayAdminBackend(backendPath, { method: "POST", body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}
