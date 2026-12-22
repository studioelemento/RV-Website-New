import { cartSessionHeader, maxCartBodyBytes } from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import { cartSuccess, guardCartMutation } from "@/http/cart";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { removeCartItem, updateCartItemQuantity } from "@/services/cart/cart";
import { validCartItemId, validateUpdateCartItemInput } from "@/validation/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  const { itemId } = await params;
  if (!validCartItemId(itemId)) {
    return failure(400, "INVALID_CART_ITEM", "Invalid cart item identifier.");
  }

  const body = await readBoundedJson(request, maxCartBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateUpdateCartItemInput(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_CART_INPUT", validated.message, validated.fields);
  }

  try {
    const sessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const outcome = await updateCartItemQuantity(sessionToken, itemId, validated.data.quantity);

    if (outcome.kind === "updated") {
      return cartSuccess({ cart: outcome.cart }, 200);
    }
    if (outcome.kind === "not_found") {
      const response = failure(404, "CART_ITEM_NOT_FOUND", outcome.message);
      if (outcome.clearSession) response.headers.set("x-clear-cart-session", "1");
      return response;
    }
    if (outcome.kind === "session_expired") {
      const response = failure(404, "CART_SESSION_EXPIRED", outcome.message);
      response.headers.set("x-clear-cart-session", "1");
      return response;
    }
    if (outcome.kind === "not_purchasable") {
      return failure(422, "ITEM_NOT_PURCHASABLE", outcome.message);
    }
    return failure(422, "QUANTITY_LIMIT_EXCEEDED", outcome.message, outcome.fields);
  } catch {
    return failure(503, "CART_UNAVAILABLE", "We couldn’t update your cart right now. Please try again.");
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  const { itemId } = await params;
  if (!validCartItemId(itemId)) {
    return failure(400, "INVALID_CART_ITEM", "Invalid cart item identifier.");
  }

  try {
    const sessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const outcome = await removeCartItem(sessionToken, itemId);

    if (outcome.kind === "updated") {
      return cartSuccess({ cart: outcome.cart }, 200);
    }
    const response = failure(
      404,
      outcome.kind === "session_expired" ? "CART_SESSION_EXPIRED" : "CART_ITEM_NOT_FOUND",
      outcome.message,
    );
    if (outcome.clearSession) response.headers.set("x-clear-cart-session", "1");
    return response;
  } catch {
    return failure(503, "CART_UNAVAILABLE", "We couldn’t remove this item right now. Please try again.");
  }
}
