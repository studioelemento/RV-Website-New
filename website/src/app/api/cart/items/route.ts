import { cartCookieName, cartSessionHeader } from "@shared/cart";
import { relayCartRequest } from "@/lib/cart-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return relayCartRequest({
    request,
    method: "POST",
    backendPath: "/api/v1/cart/items",
    cookieName: cartCookieName,
    sessionHeader: cartSessionHeader,
    issuedHeader: "x-issued-cart-session",
  });
}

export function DELETE(request: Request) {
  return relayCartRequest({
    request,
    method: "DELETE",
    backendPath: "/api/v1/cart/items",
    cookieName: cartCookieName,
    sessionHeader: cartSessionHeader,
    clearHeader: "x-clear-cart-session",
  });
}
