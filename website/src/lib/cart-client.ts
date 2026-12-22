import type { PublicCart, PublicDirectPurchaseIntent } from "@shared/cart";

export type CartClientResponse<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code?: string; message: string; fields?: Record<string, string> };

async function sendCartJson<T>(url: string, init?: RequestInit): Promise<CartClientResponse<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const payload = await response.json().catch(() => null) as {
      ok?: boolean;
      data?: T;
      error?: { code?: string; message?: string; fields?: Record<string, string> };
    } | null;

    if (response.ok && payload?.ok === true && payload.data !== undefined) {
      return { ok: true, data: payload.data };
    }

    return {
      ok: false,
      status: response.status,
      code: payload?.error?.code,
      message: payload?.error?.message ?? "We couldn’t update your cart right now. Please try again.",
      fields: payload?.error?.fields,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "Network error while contacting the store. Please try again.",
    };
  }
}

export function fetchCartRequest() {
  return sendCartJson<{ cart: PublicCart }>("/api/cart", { method: "GET" });
}

export function addToCartRequest(input: { sku: string; quantity: number; idempotencyKey?: string }) {
  return sendCartJson<{ cart: PublicCart }>("/api/cart/items", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCartItemRequest(itemId: string, quantity: number) {
  return sendCartJson<{ cart: PublicCart }>(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export function removeCartItemRequest(itemId: string) {
  return sendCartJson<{ cart: PublicCart }>(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export function clearCartRequest() {
  return sendCartJson<{ cart: PublicCart }>("/api/cart/items", { method: "DELETE" });
}

export function fetchBuyNowIntentRequest() {
  return sendCartJson<{ intent: PublicDirectPurchaseIntent | null }>("/api/buy-now", { method: "GET" });
}

export function createBuyNowIntentRequest(input: { sku: string; quantity: number; idempotencyKey?: string }) {
  return sendCartJson<{ intent: PublicDirectPurchaseIntent }>("/api/buy-now", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function clearBuyNowIntentRequest() {
  return sendCartJson<{ cleared: boolean }>("/api/buy-now", { method: "DELETE" });
}
