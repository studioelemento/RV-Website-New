import type { NextRequest } from "next/server";
import { relayAdminBackend, relayAdminMultipart } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled, readRelayBody } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_RESOURCES = new Set(["products", "categories", "brands", "attributes", "inventory", "media"]);

type Params = { params: Promise<{ slug: string[] }> };

function resolveBackendPath(slug: string[], search: string): `/api/v1/admin/catalogue/${string}` | null {
  if (!Array.isArray(slug) || slug.length === 0 || slug.length > 4) return null;
  if (!ALLOWED_RESOURCES.has(slug[0])) return null;
  for (const seg of slug) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(seg) || seg.includes("..")) {
      return null;
    }
  }
  const cleanSearch = search && search.startsWith("?") ? search : "";
  return `/api/v1/admin/catalogue/${slug.join("/")}${cleanSearch}` as `/api/v1/admin/catalogue/${string}`;
}

async function handleJsonRelay(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  request: NextRequest,
  params: Params["params"],
) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const { slug } = await params;
  const backendPath = resolveBackendPath(slug, request.nextUrl.search);
  if (!backendPath) {
    return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid catalogue API path." } }, 404);
  }

  let body: unknown = undefined;
  if (method === "POST" || method === "PATCH") {
    const contentType = request.headers.get("content-type") ?? "";
    if (method === "POST" && slug[0] === "media" && slug.length === 1 && contentType.toLowerCase().includes("multipart/form-data")) {
      const formData = await request.formData();
      const res = await relayAdminMultipart(backendPath, formData);
      return adminNoStoreJson(res.payload, res.status);
    }

    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Invalid JSON object." } }, 400);
        }
        body = parsed;
      } catch {
        return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON request body." } }, 400);
      }
    } else if (slug.at(-1) !== "duplicate") {
      const check = await readRelayBody(new Request(request.url, { method: "POST", body: "{}" }));
      if (!check.ok) return check.response;
      body = {};
    }
  }

  const res = await relayAdminBackend(backendPath, {
    method,
    body,
    includeSession: true,
  });
  return adminNoStoreJson(res.payload, res.status);
}

export function GET(request: NextRequest, { params }: Params) {
  return handleJsonRelay("GET", request, params);
}

export function POST(request: NextRequest, { params }: Params) {
  return handleJsonRelay("POST", request, params);
}

export function PATCH(request: NextRequest, { params }: Params) {
  return handleJsonRelay("PATCH", request, params);
}

export function DELETE(request: NextRequest, { params }: Params) {
  return handleJsonRelay("DELETE", request, params);
}
