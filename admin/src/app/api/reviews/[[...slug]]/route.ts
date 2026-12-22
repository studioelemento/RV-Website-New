import type { NextRequest } from "next/server";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug?: string[] }> };

function resolveReviewsPath(slug: string[] | undefined, search: string): `/api/v1/admin/reviews${string}` | null {
  const segs = slug ?? [];
  if (segs.length > 3) return null;
  for (const seg of segs) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(seg) || seg.includes("..")) {
      return null;
    }
  }
  const suffix = segs.length > 0 ? `/${segs.join("/")}` : "";
  const cleanSearch = search && search.startsWith("?") ? search : "";
  return `/api/v1/admin/reviews${suffix}${cleanSearch}` as `/api/v1/admin/reviews${string}`;
}

async function handleRelay(
  method: "GET" | "POST" | "PATCH",
  request: NextRequest,
  params: Params["params"],
) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const { slug } = await params;
  const backendPath = resolveReviewsPath(slug, request.nextUrl.search);
  if (!backendPath) {
    return adminNoStoreJson({ ok: false, error: { code: "INVALID_ROUTE", message: "Invalid review API path." } }, 404);
  }

  let body: unknown = undefined;
  if (method === "POST" || method === "PATCH") {
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Invalid JSON object." } }, 400);
        }
        body = parsed;
      } catch {
        return adminNoStoreJson({ ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON body." } }, 400);
      }
    } else {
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
  return handleRelay("GET", request, params);
}

export function POST(request: NextRequest, { params }: Params) {
  return handleRelay("POST", request, params);
}

export function PATCH(request: NextRequest, { params }: Params) {
  return handleRelay("PATCH", request, params);
}
