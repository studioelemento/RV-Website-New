import { buyNowSessionHeader, cartSessionHeader } from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import { maxOrderBodyBytes, orderSessionHeader } from "@shared/orders";
import { guardOrderMutation, orderFailure, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { createOrderFromCheckout } from "@/services/orders/orders";
import { validateCreateOrderInput } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = await guardOrderMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxOrderBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateCreateOrderInput(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_ORDER_INPUT", validated.message, validated.fields);
  }

  try {
    const cartSessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const buyNowSessionToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);

    const outcome = await createOrderFromCheckout(
      { cartSessionToken, buyNowSessionToken, orderSessionToken },
      validated.data,
    );

    switch (outcome.kind) {
      case "created":
      case "idempotent":
        return orderSuccess(
          { order: outcome.order },
          outcome.kind === "created" ? 201 : 200,
          {
            issuedOrderToken: outcome.issuedOrderToken,
            clearCartSession: outcome.clearCartSession,
            clearBuyNowSession: outcome.clearBuyNowSession,
          },
        );
      case "session_expired":
        return orderFailure(404, "CHECKOUT_SESSION_EXPIRED", outcome.message, {
          clearCartSession: outcome.clearCartSession,
          clearBuyNowSession: outcome.clearBuyNowSession,
        });
      case "conflict":
        return failure(409, "ORDER_CONFLICT", outcome.message);
      case "quote_changed":
        return failure(409, "COMMERCIAL_QUOTE_CHANGED", outcome.message);
      case "policy_changed":
        return failure(409, "POLICY_VERSION_CHANGED", outcome.message);
      case "items_unavailable":
      case "insufficient_stock":
      case "invalid_coupon":
      case "commercial_config_error":
        return failure(422, outcome.kind.toUpperCase(), outcome.message);
    }
  } catch {
    return failure(503, "ORDER_UNAVAILABLE", "Unable to prepare your order right now. Your checkout details remain preserved.");
  }
}
