import type {
  CheckoutDetailsPayload,
  CheckoutFieldErrors,
  CheckoutSourceMode,
  CheckoutValidatePayload,
  PublicCheckoutState,
} from "@shared/checkout";

export type CheckoutValidationConfirmation = {
  ready: boolean;
  orderCreated: boolean;
  paymentCollected: boolean;
  notice: string;
  validatedAt: string | null;
};

export type CheckoutClientResponse<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      fields?: CheckoutFieldErrors;
      checkout?: PublicCheckoutState;
    };

async function requestCheckoutJson<T>(
  path: string,
  init: RequestInit,
): Promise<CheckoutClientResponse<T>> {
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
      data?: T & { checkout?: PublicCheckoutState };
      error?: { code?: string; message?: string; fields?: CheckoutFieldErrors };
    } | null;

    if (response.ok && json?.ok === true && json.data) {
      return { ok: true, status: response.status, data: json.data };
    }

    return {
      ok: false,
      status: response.status,
      code: json?.error?.code ?? "CHECKOUT_ERROR",
      message: json?.error?.message ?? "Checkout is temporarily unavailable. Please try again.",
      fields: json?.error?.fields,
      checkout: json?.data?.checkout,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "NETWORK_ERROR",
      message: "Unable to reach checkout right now. Your entered details have been kept on this page.",
    };
  }
}

export function fetchCheckoutRequest(source: CheckoutSourceMode) {
  const query = source === "buy-now" ? "?source=buy-now" : "?source=cart";
  return requestCheckoutJson<{ checkout: PublicCheckoutState }>(`/api/checkout${query}`, { method: "GET" });
}

export function patchCheckoutDetailsRequest(payload: CheckoutDetailsPayload) {
  return requestCheckoutJson<{ checkout: PublicCheckoutState }>("/api/checkout/details", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function postCheckoutValidateRequest(payload: CheckoutValidatePayload) {
  return requestCheckoutJson<{
    checkout: PublicCheckoutState;
    validation: CheckoutValidationConfirmation;
  }>("/api/checkout/validate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function postCheckoutCouponRequest(source: CheckoutSourceMode, code: string | null) {
  return requestCheckoutJson<{ checkout: PublicCheckoutState; message: string }>("/api/checkout/coupon", {
    method: "POST",
    body: JSON.stringify({ source, code }),
  });
}
