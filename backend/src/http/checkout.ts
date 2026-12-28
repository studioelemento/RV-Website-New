import "server-only";
import { commerceEnabled } from "@shared/production-features";
import type { PublicCheckoutState } from "@shared/checkout";
import { failure } from "@/http/responses";
import { checkoutRateLimit } from "@/security/checkout-rate-limit";

const noStoreHeaders = { "Cache-Control": "no-store" };

export function checkoutBackendEnabled(): boolean {
  return commerceEnabled() || process.env.NODE_ENV === "development"
    || (process.env.ENABLE_CART_PREVIEW !== "false" && process.env.ENABLE_CHECKOUT_PREVIEW !== "false");
}

export function guardCheckoutRead() {
  if (!checkoutBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }
  return null;
}

export async function guardCheckoutMutation(request: Request) {
  if (!checkoutBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }

  const origin = request.headers.get("origin");
  if (!process.env.WEBSITE_URL || origin !== process.env.WEBSITE_URL) {
    return failure(403, "ORIGIN_NOT_ALLOWED", "The request origin is not allowed.");
  }

  const retryAfter = await checkoutRateLimit(request);
  if (retryAfter) {
    const response = failure(429, "RATE_LIMITED", "Too many checkout requests. Please wait a moment and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  return null;
}

export function checkoutSuccess<T>(
  data: T,
  status = 200,
  clearFlags?: { clearCartSession?: boolean; clearBuyNowSession?: boolean },
) {
  const response = Response.json({ ok: true, data }, { status, headers: noStoreHeaders });
  if (clearFlags?.clearCartSession) {
    response.headers.set("x-clear-cart-session", "1");
  }
  if (clearFlags?.clearBuyNowSession) {
    response.headers.set("x-clear-buy-now-session", "1");
  }
  return response;
}

export function checkoutFailure(
  status: number,
  code: string,
  message: string,
  options?: {
    fields?: Record<string, string>;
    checkout?: PublicCheckoutState;
    clearCartSession?: boolean;
    clearBuyNowSession?: boolean;
  },
) {
  const response = Response.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(options?.fields ? { fields: options.fields } : {}),
      },
      ...(options?.checkout ? { data: { checkout: options.checkout } } : {}),
    },
    { status, headers: noStoreHeaders },
  );
  if (options?.clearCartSession) {
    response.headers.set("x-clear-cart-session", "1");
  }
  if (options?.clearBuyNowSession) {
    response.headers.set("x-clear-buy-now-session", "1");
  }
  return response;
}
