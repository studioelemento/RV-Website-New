import type { NextRequest } from "next/server";
import { relayAdminBackend, relayAdminBinary } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

export async function GET(request: NextRequest, { params }: Params) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const segs = slug ?? [];
  if (segs.length === 0 || segs.length > 2) {
    return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid reports API path." } }, 404);
  }
  for (const seg of segs) {
    if (!/^[a-z0-9_-]{1,40}$/.test(seg)) {
      return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid reports segment." } }, 404);
    }
  }
  const backendPath = `/api/v1/admin/reports/${segs.join("/")}${request.nextUrl.search || ""}` as `/api/v1/admin/reports/${string}`;
  if (segs[1] === "export") {
    return relayAdminBinary(backendPath);
  }
  const res = await relayAdminBackend(backendPath, { method: "GET", includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}
