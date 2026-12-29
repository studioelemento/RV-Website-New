import type { CheckoutFieldErrors } from "@shared/checkout";
import type { PublicOrderDetail } from "@shared/orders";
import type { RazorpayCheckoutInitDto } from "@shared/payments";

export type OrderClientResponse<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      fields?: CheckoutFieldErrors | Record<string, string>;
    };

async function requestOrderJson<T>(
  path: string,
  init: RequestInit,
): Promise<OrderClientResponse<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });

    const json = (await response.json().catch(() => null)) as {
      ok?: boolean;
      data?: T;
      error?: { code?: string; message?: string; fields?: Record<string, string> };
    } | null;

    if (response.ok && json?.ok === true && json.data) {
      return { ok: true, status: response.status, data: json.data };
    }

    return {
      ok: false,
      status: response.status,
      code: json?.error?.code ?? "ORDER_ERROR",
      message: json?.error?.message ?? "Order request failed. Please try again.",
      fields: json?.error?.fields,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "NETWORK_ERROR",
      message: "Unable to connect to the order service. Please try again.",
    };
  }
}

// A single in-memory handoff survives client navigation, but not refresh or a shared link.
let paymentHandoff: string | null = null;

export function requestPaymentOnArrival(orderReference: string) {
  paymentHandoff = orderReference;
}

export function consumePaymentHandoff(orderReference: string): boolean {
  if (paymentHandoff !== orderReference) return false;
  paymentHandoff = null;
  return true;
}

export function postCreateOrderRequest(payload: unknown) {
  return requestOrderJson<{ order: PublicOrderDetail }>("/api/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchOrderDetailRequest(orderReference: string) {
  return requestOrderJson<{ order: PublicOrderDetail }>(
    `/api/orders/${encodeURIComponent(orderReference)}`,
    { method: "GET" },
  );
}

export function postOrderCancellationRequest(orderReference: string, reason: string) {
  return requestOrderJson<{ order: PublicOrderDetail }>(
    `/api/orders/${encodeURIComponent(orderReference)}/cancellation-requests`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
  );
}

export function postCreateRazorpayOrder(orderReference: string, idempotencyKey: string) {
  return requestOrderJson<RazorpayCheckoutInitDto>(
    `/api/orders/${encodeURIComponent(orderReference)}/payments/razorpay`,
    {
      method: "POST",
      body: JSON.stringify({ idempotencyKey }),
    },
  );
}

export function postVerifyRazorpayPayment(
  orderReference: string,
  payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
) {
  return requestOrderJson<{ ok: true; outcome: string; idempotent: boolean }>(
    `/api/orders/${encodeURIComponent(orderReference)}/payments/verify`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function postRecordRazorpayFailure(
  orderReference: string,
  payload: {
    razorpay_order_id: string;
    reason?: string;
  },
) {
  return requestOrderJson<{ ok: true; status: "FAILED" | "NOOP" }>(
    `/api/orders/${encodeURIComponent(orderReference)}/payments/failure`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}
