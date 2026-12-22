import { cartSessionHeader, maxCartBodyBytes } from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import { cartSuccess, guardCartMutation } from "@/http/cart";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { addCartItem, clearCartItems } from "@/services/cart/cart";
import { validateAddCartItemInput } from "@/validation/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxCartBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateAddCartItemInput(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_CART_INPUT", validated.message, validated.fields);
  }

  try {
    const sessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const outcome = await addCartItem(sessionToken, validated.data);

    switch (outcome.kind) {
      case "created":
      case "updated":
      case "idempotent":
        return cartSuccess(
          { cart: outcome.cart },
          outcome.kind === "created" ? 201 : 200,
          { issuedHeader: "x-issued-cart-session", issuedToken: outcome.issuedSessionToken },
        );
      case "not_found":
        return failure(404, "SKU_NOT_FOUND", outcome.message);
      case "unavailable":
        return failure(422, "ITEM_UNAVAILABLE", outcome.message);
      case "not_purchasable":
        return failure(422, "ITEM_NOT_PURCHASABLE", outcome.message);
      case "quantity_limit":
        return failure(422, "QUANTITY_LIMIT_EXCEEDED", outcome.message, outcome.fields);
      case "conflict":
        return failure(409, "CART_CONFLICT", outcome.message);
    }
  } catch {
    return failure(503, "CART_UNAVAILABLE", "We couldn’t update your cart right now. Please try again.");
  }
}

export async function DELETE(request: Request) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  try {
    const sessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const result = await clearCartItems(sessionToken);
    return cartSuccess({ cart: result.cart }, 200, {
      clearHeader: "x-clear-cart-session",
      clear: result.clearSession,
    });
  } catch {
    return failure(503, "CART_UNAVAILABLE", "We couldn’t clear your cart right now. Please try again.");
  }
}
