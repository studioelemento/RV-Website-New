import type { NextRequest } from "next/server";
import { relayAdminBackend, relayAdminMultipart } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

async function handle(method: "GET" | "POST" | "PATCH" | "DELETE", req: NextRequest, params: Params["params"]) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;
  const { slug } = await params;
  const segs = slug ?? [];
  for (const s of segs) {
    if (!/^[a-z0-9_-]{1,50}$/i.test(s)) {
      return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid CMS path." } }, 404);
    }
  }
  const qs = req.nextUrl.search || "";
  const backendPath = `/api/v1/admin/cms${segs.length ? `/${segs.join("/")}` : ""}${qs}` as `/api/v1/admin/cms${string}`;

  const contentType = req.headers.get("content-type") ?? "";
  if (method === "POST" && contentType.toLowerCase().includes("multipart/form-data")) {
    const form = await req.formData();
    const res = await relayAdminMultipart(backendPath, form);
    return adminNoStoreJson(res.payload, res.status);
  }

  let body: unknown = undefined;
  if (method === "POST" || method === "PATCH") {
    const raw = await req.text();
    body = raw.trim() ? JSON.parse(raw) : {};
  }
  const res = await relayAdminBackend(backendPath, { method, body, includeSession: true });
  return adminNoStoreJson(res.payload, res.status);
}

export async function GET(r: NextRequest, c: Params) { return handle("GET", r, c.params); }
export async function POST(r: NextRequest, c: Params) { return handle("POST", r, c.params); }
export async function PATCH(r: NextRequest, c: Params) { return handle("PATCH", r, c.params); }
export async function DELETE(r: NextRequest, c: Params) { return handle("DELETE", r, c.params); }
