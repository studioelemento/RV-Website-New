import "server-only";
import { commerceEnabled } from "@shared/production-features";
import { failure, success } from "@/http/responses";
import { orderRateLimit } from "@/security/order-rate-limit";

export function orderBackendEnabled(): boolean {
  return commerceEnabled() || process.env.NODE_ENV === "development"
    || (
      process.env.ENABLE_CART_PREVIEW !== "false"
      && process.env.ENABLE_CHECKOUT_PREVIEW !== "false"
      && process.env.ENABLE_ORDER_PREVIEW !== "false"
    );
}

export function guardOrderRead() {
  if (!orderBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }
  return null;
}

export async function guardOrderMutation(request: Request) {
  if (!orderBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }

  const origin = request.headers.get("origin");
  if (!process.env.WEBSITE_URL || origin !== process.env.WEBSITE_URL) {
    return failure(403, "ORIGIN_NOT_ALLOWED", "The request origin is not allowed.");
  }

  const retryAfter = await orderRateLimit(request);
  if (retryAfter) {
    const response = failure(429, "RATE_LIMITED", "Too many order requests. Please wait a moment and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  return null;
}

export function orderSuccess<T>(
  data: T,
  status = 200,
  session?: {
    issuedOrderToken?: string | null;
    clearCartSession?: boolean;
    clearBuyNowSession?: boolean;
    clearOrderSession?: boolean;
  },
) {
  const response = success(data, status);
  if (session?.issuedOrderToken) {
    response.headers.set("x-issued-order-session", session.issuedOrderToken);
  }
  if (session?.clearCartSession) {
    response.headers.set("x-clear-cart-session", "1");
  }
  if (session?.clearBuyNowSession) {
    response.headers.set("x-clear-buy-now-session", "1");
  }
  if (session?.clearOrderSession) {
    response.headers.set("x-clear-order-session", "1");
  }
  return response;
}

export function orderFailure(
  status: number,
  code: string,
  message: string,
  session?: {
    fields?: Record<string, string>;
    clearCartSession?: boolean;
    clearBuyNowSession?: boolean;
    clearOrderSession?: boolean;
  },
) {
  const response = failure(status, code, message, session?.fields);
  if (session?.clearCartSession) {
    response.headers.set("x-clear-cart-session", "1");
  }
  if (session?.clearBuyNowSession) {
    response.headers.set("x-clear-buy-now-session", "1");
  }
  if (session?.clearOrderSession) {
    response.headers.set("x-clear-order-session", "1");
  }
  return response;
}
