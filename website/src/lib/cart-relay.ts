import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  cartCookieName,
  cartSessionHeader,
  defaultBuyNowLifetimeHours,
  defaultCartLifetimeDays,
  emptyPublicCart,
  maxCartBodyBytes,
  type PublicCart,
} from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import { cartFunctionalityEnabled } from "./cart-preview";

const noStoreHeaders = { "Cache-Control": "no-store" };
const fallbackError = "Cart service is temporarily unavailable. Please try again.";

function expectedWebsiteOrigin(): string | null {
  return process.env.WEBSITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? null;
}

function cookieSecurityAttributes(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function getInitialCart(): Promise<{ cart: PublicCart; failed: boolean }> {
  if (!cartFunctionalityEnabled()) return { cart: emptyPublicCart(), failed: false };

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(cartCookieName)?.value?.trim();
  if (!sessionToken) return { cart: emptyPublicCart(), failed: false };

  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) return { cart: emptyPublicCart(), failed: true };

  try {
    const response = await fetch(new URL("/api/v1/cart", baseUrl), {
      headers: { [cartSessionHeader]: sessionToken },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return { cart: emptyPublicCart(), failed: true };
    const json = await response.json() as { ok?: boolean; data?: { cart?: PublicCart } };
    if (json?.ok === true && json.data?.cart) {
      return { cart: json.data.cart, failed: false };
    }
    return { cart: emptyPublicCart(), failed: true };
  } catch {
    return { cart: emptyPublicCart(), failed: true };
  }
}

type RelayOptions = {
  request: Request;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  backendPath: `/api/v1/${string}`;
  cookieName: string;
  sessionHeader: string;
  issuedHeader?: string;
  clearHeader?: string;
  maxAgeSeconds?: number;
};

export async function relayCartRequest({
  request,
  method,
  backendPath,
  cookieName,
  sessionHeader,
  issuedHeader,
  clearHeader,
  maxAgeSeconds = defaultCartLifetimeDays * 24 * 60 * 60,
}: RelayOptions) {
  if (!cartFunctionalityEnabled()) {
    return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Resource not found." } }, { status: 404, headers: noStoreHeaders });
  }

  const origin = expectedWebsiteOrigin();
  if (method !== "GET" && (!origin || request.headers.get("origin") !== origin)) {
    return NextResponse.json({ ok: false, error: { code: "ORIGIN_NOT_ALLOWED", message: "Invalid request origin." } }, { status: 403, headers: noStoreHeaders });
  }

  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) {
    return NextResponse.json({ ok: false, error: { code: "CART_UNAVAILABLE", message: fallbackError } }, { status: 503, headers: noStoreHeaders });
  }

  let parsedBody: unknown;
  if (method === "POST" || method === "PATCH") {
    const body = await readBoundedJson(request, maxCartBodyBytes);
    if (!body.ok) {
      return NextResponse.json({ ok: false, error: { code: body.code, message: body.message } }, { status: body.status, headers: noStoreHeaders });
    }
    parsedBody = body.data;
  }

  const cookieStore = await cookies();
  const existingToken = cookieStore.get(cookieName)?.value?.trim();

  const upstreamHeaders: Record<string, string> = {};
  if (existingToken) upstreamHeaders[sessionHeader] = existingToken;
  if (origin && method !== "GET") upstreamHeaders.Origin = origin;
  if (method === "POST" || method === "PATCH") upstreamHeaders["Content-Type"] = "application/json";

  try {
    const upstream = await fetch(new URL(backendPath, baseUrl), {
      method,
      headers: upstreamHeaders,
      body: method === "POST" || method === "PATCH" ? JSON.stringify(parsedBody) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });

    const json = await upstream.json().catch(() => null) as {
      ok?: boolean;
      data?: unknown;
      error?: { code?: string; message?: string; fields?: Record<string, string> };
    } | null;

    const responseHeaders = new Headers(noStoreHeaders);
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter && /^\d+$/.test(retryAfter)) {
      responseHeaders.set("Retry-After", retryAfter);
    }

    let nextResponse: NextResponse;
    if (upstream.ok && json?.ok === true) {
      nextResponse = NextResponse.json(
        { ok: true, data: json.data },
        { status: upstream.status, headers: responseHeaders },
      );
    } else if (
      [400, 403, 404, 409, 413, 415, 422, 429, 503].includes(upstream.status)
      && json?.ok === false
      && typeof json.error?.message === "string"
    ) {
      nextResponse = NextResponse.json(
        { ok: false, error: { code: json.error.code, message: json.error.message, fields: json.error.fields } },
        { status: upstream.status, headers: responseHeaders },
      );
    } else {
      nextResponse = NextResponse.json(
        { ok: false, error: { code: "CART_UNAVAILABLE", message: fallbackError } },
        { status: 503, headers: responseHeaders },
      );
    }

    const issuedToken = issuedHeader ? upstream.headers.get(issuedHeader)?.trim() : null;
    const clearSession = clearHeader ? upstream.headers.get(clearHeader) === "1" : false;

    if (issuedToken) {
      nextResponse.cookies.set(cookieName, issuedToken, cookieSecurityAttributes(maxAgeSeconds));
    } else if (clearSession) {
      nextResponse.cookies.set(cookieName, "", cookieSecurityAttributes(0));
    }

    return nextResponse;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "CART_UNAVAILABLE", message: fallbackError } },
      { status: 503, headers: noStoreHeaders },
    );
  }
}

export const buyNowMaxAgeSeconds = defaultBuyNowLifetimeHours * 60 * 60;
