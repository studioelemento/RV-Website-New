"use client";

import type { RazorpayCheckoutInitDto } from "@shared/payments";

export type RazorpaySuccessPayload = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayFailurePayload = {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
};

type RazorpayConstructor = new (options: {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: { color?: string };
  notes?: Record<string, string>;
  handler: (response: RazorpaySuccessPayload) => void;
  modal?: { ondismiss?: () => void };
}) => {
  open: () => void;
  on: (event: "payment.failed", handler: (response: RazorpayFailurePayload) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
    /**
     * Strictly development-only test adapter for automated browser verification.
     * Dead-code eliminated and never checked when NODE_ENV === "production".
     */
    __RVB_MOCK_RAZORPAY_CHECKOUT__?: (params: {
      checkout: RazorpayCheckoutInitDto;
      onSuccess: (response: RazorpaySuccessPayload) => void;
      onFailure: (reason: string) => void;
      onDismiss: () => void;
    }) => void;
  }
}

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<void> | null = null;

/**
 * Loads the official Razorpay Standard Checkout script securely once per browser tab.
 */
export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Checkout script can only load in the browser."));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => {
        scriptPromise = null;
        reject(new Error("Unable to load Razorpay Checkout script."));
      }, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => {
      scriptPromise = null;
      reject(new Error("Timed out loading Razorpay Checkout. Please check your connection and retry."));
    }, 15_000);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) {
        resolve();
      } else {
        scriptPromise = null;
        reject(new Error("Razorpay Checkout script loaded without initializing window.Razorpay."));
      }
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      scriptPromise = null;
      reject(new Error("Failed to load Razorpay Checkout. Please check your network or content blocker."));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Launches Razorpay Standard Checkout using the server-created order DTO.
 * Never embeds or exposes provider secrets in the browser.
 */
export async function openRazorpayStandardCheckout(params: {
  checkout: RazorpayCheckoutInitDto;
  onSuccess: (response: RazorpaySuccessPayload) => void;
  onFailure: (reason: string) => void;
  onDismiss: () => void;
}): Promise<void> {
  // Development-only mock adapter (completely unreachable in production builds)
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && window.__RVB_MOCK_RAZORPAY_CHECKOUT__) {
    window.__RVB_MOCK_RAZORPAY_CHECKOUT__(params);
    return;
  }

  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error("Razorpay Checkout is unavailable right now.");
  }

  const rzp = new window.Razorpay({
    key: params.checkout.keyId,
    amount: params.checkout.amountPaise,
    currency: params.checkout.currency,
    name: "RV Brothers Business Consortium",
    description: `Order ${params.checkout.orderReference}`,
    order_id: params.checkout.razorpayOrderId,
    prefill: {
      name: params.checkout.customerPrefill.name,
      email: params.checkout.customerPrefill.email,
      contact: params.checkout.customerPrefill.contact,
    },
    notes: {
      orderReference: params.checkout.orderReference,
    },
    theme: { color: "#102B3F" },
    handler: (response) => {
      params.onSuccess(response);
    },
    modal: {
      ondismiss: () => {
        params.onDismiss();
      },
    },
  });

  rzp.on("payment.failed", (resp) => {
    const desc = resp?.error?.description || resp?.error?.reason || "Payment could not be completed.";
    params.onFailure(desc);
  });

  rzp.open();
}
