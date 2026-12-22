import { cartCookieName, cartSessionHeader } from "@shared/cart";
import { relayCartRequest } from "@/lib/cart-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return relayCartRequest({
    request,
    method: "GET",
    backendPath: "/api/v1/cart",
    cookieName: cartCookieName,
    sessionHeader: cartSessionHeader,
    clearHeader: "x-clear-cart-session",
  });
}
