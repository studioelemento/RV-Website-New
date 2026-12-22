import { buyNowSessionHeader, cartSessionHeader } from "@shared/cart";
import { checkoutFailure, checkoutSuccess, guardCheckoutRead } from "@/http/checkout";
import { readSessionTokenHeader } from "@/security/cart-session";
import { getPublicCheckout } from "@/services/checkout/checkout";
import { parseCheckoutSource } from "@/validation/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardCheckoutRead();
  if (blocked) return blocked;

  const url = new URL(request.url);
  const source = parseCheckoutSource(url.searchParams.get("source"));
  if (!source) {
    return checkoutFailure(400, "INVALID_CHECKOUT_SOURCE", "Invalid checkout source parameter.");
  }

  try {
    const cartSessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const buyNowSessionToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const result = await getPublicCheckout(source, { cartSessionToken, buyNowSessionToken });
    return checkoutSuccess({ checkout: result.checkout }, 200, {
      clearCartSession: result.clearCartSession,
      clearBuyNowSession: result.clearBuyNowSession,
    });
  } catch {
    return checkoutFailure(503, "CHECKOUT_UNAVAILABLE", "Checkout is temporarily unavailable. Please try again.");
  }
}
