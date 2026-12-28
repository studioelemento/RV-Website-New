import "server-only";
import { commerceEnabled } from "@shared/production-features";
import { failure, success } from "@/http/responses";
import { cartRateLimit } from "@/security/cart-rate-limit";

export function cartBackendEnabled(): boolean {
  return commerceEnabled() || process.env.NODE_ENV === "development" || process.env.ENABLE_CART_PREVIEW !== "false";
}

export function guardCartRead() {
  if (!cartBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }
  return null;
}

export async function guardCartMutation(request: Request) {
  if (!cartBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }

  const origin = request.headers.get("origin");
  if (!process.env.WEBSITE_URL || origin !== process.env.WEBSITE_URL) {
    return failure(403, "ORIGIN_NOT_ALLOWED", "The request origin is not allowed.");
  }

  const retryAfter = await cartRateLimit(request);
  if (retryAfter) {
    const response = failure(429, "RATE_LIMITED", "Too many cart requests. Please wait a moment and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  return null;
}

export function cartSuccess<T>(
  data: T,
  status = 200,
  session?: { issuedHeader?: string; issuedToken?: string | null; clearHeader?: string; clear?: boolean },
) {
  const response = success(data, status);
  if (session?.issuedHeader && session.issuedToken) {
    response.headers.set(session.issuedHeader, session.issuedToken);
  }
  if (session?.clearHeader && session.clear) {
    response.headers.set(session.clearHeader, "1");
  }
  return response;
}
