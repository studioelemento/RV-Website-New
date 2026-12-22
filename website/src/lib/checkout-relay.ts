import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  buyNowCookieName,
  buyNowSessionHeader,
  cartCookieName,
  cartSessionHeader,
} from "@shared/cart";
import {
  emptyCheckoutDraft,
  maxCheckoutBodyBytes,
  type CheckoutSourceMode,
  type PublicCheckoutState,
} from "@shared/checkout";
import { readBoundedJson } from "@shared/http-json";
import { checkoutFunctionalityEnabled } from "./cart-preview";

const noStoreHeaders = { "Cache-Control": "no-store" };
const fallbackError = "Checkout is temporarily unavailable. Please try again.";

function expectedWebsiteOrigin(): string | null {
  return process.env.WEBSITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? null;
}

function clearCookieAttributes() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}

function buildLocalEmptyCheckoutState(source: CheckoutSourceMode): PublicCheckoutState {
  const isCart = source === "cart";
  const razorpayVerified = process.env.RAZORPAY_INTEGRATION_VERIFIED === "true";
  return {
    source,
    readyForDetails: false,
    blockingReason: isCart ? "EMPTY_CART" : "BUY_NOW_MISSING",
    blockingMessage: isCart
      ? "Your shopping cart is currently empty. Add products before proceeding to checkout."
      : "No direct-purchase selection was found. Select Buy Now from a product page or review your shopping cart.",
    returnHref: isCart ? "/cart" : "/#products",
    returnLabel: isCart ? "Return to shopping cart" : "Explore products",
    items: [],
    totalQuantity: 0,
    includedQuantity: 0,
    lineCount: 0,
    productSubtotal: "0.00",
    includedSavings: null,
    currency: "INR",
    hasUnavailableItems: false,
    hasPriceChanges: false,
    summaryRevision: "00000000000000000000000000000000",
    commercial: null,
    orderPreparationEnabled: false,
    draft: emptyCheckoutDraft(),
    deliveryMethods: [
      {
        key: "standard_pending",
        label: "Standard delivery",
        status: "pending_configuration",
        description: "Shipping options and charges will be confirmed once delivery configuration is available.",
      },
    ],
    payment: {
      status: razorpayVerified ? "configured" : "pending_integration",
      gateway: "razorpay",
      heading: "Online payment (Razorpay)",
      description: razorpayVerified
        ? "Secure online payment via Razorpay will be processed at order confirmation."
        : "Planned online payment gateway (Razorpay). Live payment collection and order creation remain disabled during checkout preview.",
      cashOnDeliveryAvailable: false,
    },
    policies: {
      termsHref: "/terms-and-conditions",
      privacyHref: "/privacy-policy",
      shippingHref: "/shipping-policy",
      refundHref: "/return-refund-policy",
      termsVersion: "preview-pending-owner-approval",
      privacyPolicyVersion: "preview-pending-owner-approval",
      shippingPolicyVersion: "preview-draft-v1",
      returnRefundPolicyVersion: "preview-draft-v1",
      policiesPendingFinalApproval: process.env.POLICIES_OWNER_APPROVED !== "true",
    },
    validationReady: false,
    validatedAt: null,
  };
}

export async function getInitialCheckout(
  source: CheckoutSourceMode,
): Promise<{ checkout: PublicCheckoutState | null; failed: boolean }> {
  if (!checkoutFunctionalityEnabled()) {
    return { checkout: buildLocalEmptyCheckoutState(source), failed: false };
  }

  const cookieStore = await cookies();
  const cartToken = cookieStore.get(cartCookieName)?.value?.trim();
  const buyNowToken = cookieStore.get(buyNowCookieName)?.value?.trim();

  if (source === "cart" && !cartToken) {
    return { checkout: buildLocalEmptyCheckoutState("cart"), failed: false };
  }
  if (source === "buy-now" && !buyNowToken) {
    return { checkout: buildLocalEmptyCheckoutState("buy-now"), failed: false };
  }

  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) {
    return { checkout: null, failed: true };
  }

  const upstreamHeaders: Record<string, string> = {};
  if (cartToken) upstreamHeaders[cartSessionHeader] = cartToken;
  if (buyNowToken) upstreamHeaders[buyNowSessionHeader] = buyNowToken;

  try {
    const target = new URL("/api/v1/checkout", baseUrl);
    target.searchParams.set("source", source);
    const response = await fetch(target, {
      headers: upstreamHeaders,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return { checkout: null, failed: true };
    const json = (await response.json()) as { ok?: boolean; data?: { checkout?: PublicCheckoutState } };
    if (json?.ok === true && json.data?.checkout) {
      return { checkout: json.data.checkout, failed: false };
    }
    return { checkout: null, failed: true };
  } catch {
    return { checkout: null, failed: true };
  }
}

export async function relayCheckoutRequest(params: {
  request: Request;
  method: "GET" | "PATCH" | "POST";
  backendPath: `/api/v1/checkout${string}`;
}) {
  const { request, method, backendPath } = params;
  if (!checkoutFunctionalityEnabled()) {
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
      { ok: false, error: { code: "CHECKOUT_UNAVAILABLE", message: fallbackError } },
      { status: 503, headers: noStoreHeaders },
    );
  }

  let parsedBody: unknown;
  if (method === "PATCH" || method === "POST") {
    const body = await readBoundedJson(request, maxCheckoutBodyBytes);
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

  const upstreamHeaders: Record<string, string> = {};
  if (cartToken) upstreamHeaders[cartSessionHeader] = cartToken;
  if (buyNowToken) upstreamHeaders[buyNowSessionHeader] = buyNowToken;
  if (origin && method !== "GET") upstreamHeaders.Origin = origin;
  if (method === "PATCH" || method === "POST") upstreamHeaders["Content-Type"] = "application/json";

  try {
    const incomingUrl = new URL(request.url);
    const targetUrl = new URL(backendPath, baseUrl);
    if (method === "GET") {
      const sourceParam = incomingUrl.searchParams.get("source");
      if (sourceParam !== null) targetUrl.searchParams.set("source", sourceParam);
    }

    const upstream = await fetch(targetUrl, {
      method,
      headers: upstreamHeaders,
      body: method === "PATCH" || method === "POST" ? JSON.stringify(parsedBody) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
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
        { ok: false, error: { code: "CHECKOUT_UNAVAILABLE", message: fallbackError } },
        { status: 503, headers: responseHeaders },
      );
    }

    if (upstream.headers.get("x-clear-cart-session") === "1") {
      nextResponse.cookies.set(cartCookieName, "", clearCookieAttributes());
    }
    if (upstream.headers.get("x-clear-buy-now-session") === "1") {
      nextResponse.cookies.set(buyNowCookieName, "", clearCookieAttributes());
    }

    return nextResponse;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "CHECKOUT_UNAVAILABLE", message: fallbackError } },
      { status: 503, headers: noStoreHeaders },
    );
  }
}
