import { buyNowSessionHeader, cartSessionHeader } from "@shared/cart";
import { maxCheckoutBodyBytes } from "@shared/checkout";
import { readBoundedJson } from "@shared/http-json";
import { checkoutFailure, checkoutSuccess, guardCheckoutMutation } from "@/http/checkout";
import { readSessionTokenHeader } from "@/security/cart-session";
import { applyCheckoutCoupon } from "@/services/checkout/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = await guardCheckoutMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxCheckoutBodyBytes);
  if (!body.ok) return checkoutFailure(body.status, body.code, body.message);

  if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
    return checkoutFailure(422, "INVALID_COUPON_INPUT", "Invalid coupon request.");
  }

  const record = body.data as Record<string, unknown>;
  const source = record.source === "buy-now" ? "buy-now" : record.source === "cart" ? "cart" : null;
  if (!source) {
    return checkoutFailure(422, "INVALID_CHECKOUT_SOURCE", "Select a valid checkout source.");
  }

  let code: string | null = null;
  if (record.code !== undefined && record.code !== null) {
    if (typeof record.code !== "string") {
      return checkoutFailure(422, "INVALID_COUPON_INPUT", "Enter a valid coupon code.");
    }
    code = record.code.trim() || null;
  }

  try {
    const cartSessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const buyNowSessionToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const outcome = await applyCheckoutCoupon({ cartSessionToken, buyNowSessionToken }, source, code);

    switch (outcome.kind) {
      case "updated":
        return checkoutSuccess({ checkout: outcome.checkout, message: outcome.message }, 200);
      case "invalid_coupon":
        return checkoutFailure(422, "INVALID_COUPON", outcome.message, {
          fields: { couponCode: outcome.message },
          checkout: outcome.checkout,
          clearCartSession: outcome.clearCartSession,
          clearBuyNowSession: outcome.clearBuyNowSession,
        });
      case "session_expired":
        return checkoutFailure(404, "CHECKOUT_SESSION_EXPIRED", outcome.message, {
          checkout: outcome.checkout,
          clearCartSession: outcome.clearCartSession,
          clearBuyNowSession: outcome.clearBuyNowSession,
        });
      case "blocked":
        return checkoutFailure(422, "CHECKOUT_ITEMS_UNAVAILABLE", outcome.message, {
          checkout: outcome.checkout,
        });
    }
  } catch {
    return checkoutFailure(503, "CHECKOUT_UNAVAILABLE", "Unable to verify coupon right now. Please try again.");
  }
}
