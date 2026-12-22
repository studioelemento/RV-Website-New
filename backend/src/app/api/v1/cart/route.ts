import { cartSessionHeader } from "@shared/cart";
import { cartSuccess, guardCartRead } from "@/http/cart";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { getPublicCart } from "@/services/cart/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardCartRead();
  if (blocked) return blocked;

  try {
    const sessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const result = await getPublicCart(sessionToken);
    return cartSuccess({ cart: result.cart }, 200, {
      clearHeader: "x-clear-cart-session",
      clear: result.clearSession,
    });
  } catch {
    return failure(503, "CART_UNAVAILABLE", "Shopping cart is temporarily unavailable.");
  }
}
