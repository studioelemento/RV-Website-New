import { buyNowCookieName, buyNowSessionHeader } from "@shared/cart";
import { buyNowMaxAgeSeconds, relayCartRequest } from "@/lib/cart-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return relayCartRequest({
    request,
    method: "GET",
    backendPath: "/api/v1/buy-now",
    cookieName: buyNowCookieName,
    sessionHeader: buyNowSessionHeader,
    clearHeader: "x-clear-buy-now-session",
    maxAgeSeconds: buyNowMaxAgeSeconds,
  });
}

export function POST(request: Request) {
  return relayCartRequest({
    request,
    method: "POST",
    backendPath: "/api/v1/buy-now",
    cookieName: buyNowCookieName,
    sessionHeader: buyNowSessionHeader,
    issuedHeader: "x-issued-buy-now-session",
    maxAgeSeconds: buyNowMaxAgeSeconds,
  });
}

export function DELETE(request: Request) {
  return relayCartRequest({
    request,
    method: "DELETE",
    backendPath: "/api/v1/buy-now",
    cookieName: buyNowCookieName,
    sessionHeader: buyNowSessionHeader,
    clearHeader: "x-clear-buy-now-session",
    maxAgeSeconds: buyNowMaxAgeSeconds,
  });
}
