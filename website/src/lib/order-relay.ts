import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  buyNowCookieName,
  buyNowSessionHeader,
  cartCookieName,
  cartSessionHeader,
} from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import {
  maxOrderBodyBytes,
  orderCookieName,
  orderSessionHeader,
  type PublicOrderDetail,
} from "@shared/orders";
import { orderFunctionalityEnabled } from "./cart-preview";

const noStoreHeaders = { "Cache-Control": "no-store" };
const fallbackError = "Order service is temporarily unavailable. Please try again.";
const orderSessionMaxAgeSeconds = 30 * 24 * 60 * 60;

function expectedWebsiteOrigin(): string | null {
  return process.env.WEBSITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? null;
}

function orderCookieAttributes(maxAge = orderSessionMaxAgeSeconds) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export type InitialGuestOrderOutcome =
  | { kind: "ok"; order: PublicOrderDetail }
  | { kind: "access_denied"; message: string }
  | { kind: "not_found"; message: string }
  | { kind: "unavailable"; message: string };

export async function getInitialGuestOrder(orderReference: string): Promise<InitialGuestOrderOutcome> {
  if (!orderFunctionalityEnabled()) {
    return { kind: "not_found", message: "Order view is not available." };
  }

  const cookieStore = await cookies();
  const orderToken = cookieStore.get(orderCookieName)?.value?.trim();
  if (!orderToken) {
    return {
      kind: "access_denied",
      message: "This unpaid test order is protected. Open it from the browser session that prepared the order.",
    };
  }

  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) {
    return { kind: "unavailable", message: fallbackError };
  }

  try {
    const target = new URL(`/api/v1/orders/${encodeURIComponent(orderReference)}`, baseUrl);
    const response = await fetch(target, {
      headers: { [orderSessionHeader]: orderToken },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });

    const json = (await response.json().catch(() => null)) as {
      ok?: boolean;
      data?: { order?: PublicOrderDetail };
      error?: { message?: string };
    } | null;

    if (response.ok && json?.ok === true && json.data?.order) {
      return { kind: "ok", order: json.data.order };
    }
    if (response.status === 403) {
      return {
        kind: "access_denied",
        message: json?.error?.message ?? "This order cannot be accessed from the current browser session.",
      };
    }
    if (response.status === 404) {
      return {
        kind: "not_found",
        message: json?.error?.message ?? "Order reference was not found.",
      };
    }
    return { kind: "unavailable", message: fallbackError };
  } catch {
    return { kind: "unavailable", message: fallbackError };
  }
}

export async function relayOrderRequest(params: {
  request: Request;
  method: "GET" | "POST";
  backendPath: `/api/v1/orders${string}`;
}) {
  const { request, method, backendPath } = params;
  if (!orderFunctionalityEnabled()) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Resource not found." } },
      { status: 404, headers: noStoreHeaders },
    );
  }

  const origin = expectedWebsiteOrigin();
  if (method !== "GET" && (!origin || request.headers.get("origin") !== origin)) {
    return NextResponse.json(
      { ok: false, error: { code: "ORIGIN_NOT_ALLOWED", message: "Invalid request origin." } },
      { status: 403, headers: noStoreHeaders },
    );
  }

  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) {
    return NextResponse.json(
      { ok: false, error: { code: "ORDER_UNAVAILABLE", message: fallbackError } },
      { status: 503, headers: noStoreHeaders },
    );
  }

  let parsedBody: unknown;
  if (method === "POST") {
    const body = await readBoundedJson(request, maxOrderBodyBytes);
    if (!body.ok) {
      return NextResponse.json(
        { ok: false, error: { code: body.code, message: body.message } },
        { status: body.status, headers: noStoreHeaders },
      );
    }
    parsedBody = body.data;
  }

  const cookieStore = await cookies();
  const cartToken = cookieStore.get(cartCookieName)?.value?.trim();
  const buyNowToken = cookieStore.get(buyNowCookieName)?.value?.trim();
  const orderToken = cookieStore.get(orderCookieName)?.value?.trim();

  const upstreamHeaders: Record<string, string> = {};
  if (cartToken) upstreamHeaders[cartSessionHeader] = cartToken;
  if (buyNowToken) upstreamHeaders[buyNowSessionHeader] = buyNowToken;
  if (orderToken) upstreamHeaders[orderSessionHeader] = orderToken;
  if (origin && method !== "GET") upstreamHeaders.Origin = origin;
  if (method === "POST") upstreamHeaders["Content-Type"] = "application/json";

  try {
    const targetUrl = new URL(backendPath, baseUrl);
    const upstream = await fetch(targetUrl, {
      method,
      headers: upstreamHeaders,
      body: method === "POST" ? JSON.stringify(parsedBody) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });

    const json = (await upstream.json().catch(() => null)) as {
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
        {
          ok: false,
          error: {
            code: json.error.code,
            message: json.error.message,
            fields: json.error.fields,
          },
          ...(json.data ? { data: json.data } : {}),
        },
        { status: upstream.status, headers: responseHeaders },
      );
    } else {
      nextResponse = NextResponse.json(
        { ok: false, error: { code: "ORDER_UNAVAILABLE", message: fallbackError } },
        { status: 503, headers: responseHeaders },
      );
    }

    const issuedOrderToken = upstream.headers.get("x-issued-order-session")?.trim();
    if (issuedOrderToken) {
      nextResponse.cookies.set(orderCookieName, issuedOrderToken, orderCookieAttributes());
    }
    if (upstream.headers.get("x-clear-cart-session") === "1") {
      nextResponse.cookies.set(cartCookieName, "", orderCookieAttributes(0));
    }
    if (upstream.headers.get("x-clear-buy-now-session") === "1") {
      nextResponse.cookies.set(buyNowCookieName, "", orderCookieAttributes(0));
    }
    if (upstream.headers.get("x-clear-order-session") === "1") {
      nextResponse.cookies.set(orderCookieName, "", orderCookieAttributes(0));
    }

    return nextResponse;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "ORDER_UNAVAILABLE", message: fallbackError } },
      { status: 503, headers: noStoreHeaders },
    );
  }
}
