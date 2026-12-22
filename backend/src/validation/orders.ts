import "server-only";
import { hasDisallowedTextChars } from "@shared/checkout";
import { cancellationLimits, couponLimits, normalizeCouponCode } from "@shared/orders";
import { validateCheckoutSubmissionInput, type ValidCheckoutSubmissionInput } from "./checkout";

const orderRefPattern = /^RVB-ORD-\d{8}-[A-Z0-9]{6,10}$/;
const revisionHexPattern = /^[a-f0-9]{32,64}$/i;

export type ValidCreateOrderInput = ValidCheckoutSubmissionInput & {
  quoteRevision: string;
  couponCode: string | null;
};

export function validateCreateOrderInput(
  raw: unknown,
): { ok: true; data: ValidCreateOrderInput } | { ok: false; message: string; fields?: Record<string, string> } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Invalid order preparation request." };
  }
  const record = raw as Record<string, unknown>;

  const checkoutValid = validateCheckoutSubmissionInput(raw);
  if (!checkoutValid.ok) return checkoutValid;

  const quoteRevision = typeof record.quoteRevision === "string" ? record.quoteRevision.trim().toLowerCase() : "";
  if (!revisionHexPattern.test(quoteRevision)) {
    return {
      ok: false,
      message: "Commercial quote revision is missing or invalid. Please refresh checkout and try again.",
    };
  }

  let couponCode: string | null = null;
  if (record.couponCode !== undefined && record.couponCode !== null && record.couponCode !== "") {
    if (typeof record.couponCode !== "string") {
      return { ok: false, message: "Invalid coupon code format." };
    }
    const normalized = normalizeCouponCode(record.couponCode);
    if (normalized.length > couponLimits.codeMax) {
      return { ok: false, message: "Coupon code is too long." };
    }
    couponCode = normalized;
  }

  return {
    ok: true,
    data: {
      ...checkoutValid.data,
      quoteRevision,
      couponCode,
    },
  };
}

export function validOrderReference(raw: string): boolean {
  return orderRefPattern.test(raw.trim().toUpperCase());
}

export function validateCancellationRequestInput(
  raw: unknown,
): { ok: true; reason: string } | { ok: false; message: string; fields?: Record<string, string> } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Invalid cancellation request payload." };
  }
  const record = raw as Record<string, unknown>;
  const rawReason = record.reason;
  if (typeof rawReason !== "string") {
    return { ok: false, message: "Enter a cancellation reason.", fields: { reason: "Enter a cancellation reason." } };
  }
  const reason = rawReason.trim();
  if (hasDisallowedTextChars(reason)) {
    return {
      ok: false,
      message: "Remove unsupported characters or HTML symbols from your reason.",
      fields: { reason: "Remove unsupported characters or HTML symbols." },
    };
  }
  if (reason.length < cancellationLimits.reasonMin) {
    const msg = `Please enter at least ${cancellationLimits.reasonMin} characters explaining your cancellation request.`;
    return { ok: false, message: msg, fields: { reason: msg } };
  }
  if (reason.length > cancellationLimits.reasonMax) {
    const msg = `Please keep your cancellation reason within ${cancellationLimits.reasonMax} characters.`;
    return { ok: false, message: msg, fields: { reason: msg } };
  }
  return { ok: true, reason };
}
