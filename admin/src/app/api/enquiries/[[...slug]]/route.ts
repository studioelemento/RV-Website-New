import type { NextRequest } from "next/server";
import { relayAdminBackend, relayAdminBinary } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

async function handle(method: "GET" | "POST" | "PATCH", req: NextRequest, params: Params["params"]) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const segs = slug ?? [];
  for (const s of segs) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(s)) {
      return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid enquiries path." } }, 404);
    }
  }
  const qs = req.nextUrl.search || "";
  const backendPath = `/api/v1/admin/enquiries${segs.length ? `/${segs.join("/")}` : ""}${qs}` as `/api/v1/admin/enquiries${string}`;

  if (method === "GET" && segs.length === 1 && segs[0] === "export") {
    return relayAdminBinary(backendPath);
  }

  let body: unknown = undefined;
  if (method !== "GET") {
    const raw = await req.text();
    body = raw.trim() ? JSON.parse(raw) : {};
  }
  const res = await relayAdminBackend(backendPath, { method, body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function GET(r: NextRequest, c: Params) { return handle("GET", r, c.params); }
export async function POST(r: NextRequest, c: Params) { return handle("POST", r, c.params); }
export async function PATCH(r: NextRequest, c: Params) { return handle("PATCH", r, c.params); }
