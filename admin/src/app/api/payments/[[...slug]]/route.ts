import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

function resolvePath(slug: string[] | undefined): `/api/v1/admin/payments${string}` | null {
  const segs = slug ?? [];
  if (segs.length > 2) return null;
  for (const seg of segs) {
    if (!/^[a-z0-9_-]{1,40}$/.test(seg)) return null;
  }
  const suffix = segs.length > 0 ? `/${segs.join("/")}` : "";
  return `/api/v1/admin/payments${suffix}` as `/api/v1/admin/payments${string}`;
}

export async function GET(req: NextRequest, { params }: Params) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const backendPath = resolvePath(slug);
  if (!backendPath) {
    return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid payments path." } }, 404);
  }
  const res = await relayAdminBackend(backendPath, { method: "GET", includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}
