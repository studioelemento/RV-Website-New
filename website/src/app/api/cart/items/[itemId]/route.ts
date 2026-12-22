import { NextResponse } from "next/server";
import { cartCookieName, cartSessionHeader } from "@shared/cart";
import { relayCartRequest } from "@/lib/cart-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validItemId = /^[a-z0-9_-]{10,40}$/i;

export async function PATCH(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  if (!validItemId.test(itemId)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_CART_ITEM", message: "Invalid cart item identifier." } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  return relayCartRequest({
    request,
    method: "PATCH",
    backendPath: `/api/v1/cart/items/${encodeURIComponent(itemId)}`,
    cookieName: cartCookieName,
    sessionHeader: cartSessionHeader,
    clearHeader: "x-clear-cart-session",
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  if (!validItemId.test(itemId)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_CART_ITEM", message: "Invalid cart item identifier." } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  return relayCartRequest({
    request,
    method: "DELETE",
    backendPath: `/api/v1/cart/items/${encodeURIComponent(itemId)}`,
    cookieName: cartCookieName,
    sessionHeader: cartSessionHeader,
    clearHeader: "x-clear-cart-session",
  });
}
