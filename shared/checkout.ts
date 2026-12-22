import type { PublicCartItem } from "./cart";
import type { PublicCommercialQuote } from "./orders";
import type { CheckoutMarketingConsentState, CheckoutPolicyVersions } from "./policies";

export const defaultCheckoutDraftLifetimeHours = 24;
export const maxCheckoutBodyBytes = 16 * 1024;
export const checkoutTermsVersion = "preview-pending-owner-approval";
export const checkoutPrivacyPolicyVersion = "preview-pending-owner-approval";
export const defaultCountryCode = "IN" as const;

export type CheckoutSourceMode = "cart" | "buy-now";

export const checkoutLimits = {
  fullNameMin: 2,
  fullName: 120,
  email: 254,
  mobileRaw: 24,
  addressLine1Min: 4,
  addressLine1: 240,
  locality: 160,
  landmark: 160,
  postalCode: 6,
  cityMin: 2,
  city: 120,
  businessLegalNameMin: 2,
  businessLegalName: 160,
  gstin: 15,
} as const;

export type IndianRegion = {
  code: string;
  name: string;
  kind: "STATE" | "UT";
  gstCodes: readonly string[];
};

export const indianStatesAndUts: readonly IndianRegion[] = [
  { code: "AN", name: "Andaman and Nicobar Islands", kind: "UT", gstCodes: ["35"] },
  { code: "AP", name: "Andhra Pradesh", kind: "STATE", gstCodes: ["37", "28"] },
  { code: "AR", name: "Arunachal Pradesh", kind: "STATE", gstCodes: ["12"] },
  { code: "AS", name: "Assam", kind: "STATE", gstCodes: ["18"] },
  { code: "BR", name: "Bihar", kind: "STATE", gstCodes: ["10"] },
  { code: "CH", name: "Chandigarh", kind: "UT", gstCodes: ["04"] },
  { code: "CT", name: "Chhattisgarh", kind: "STATE", gstCodes: ["22"] },
  { code: "DD", name: "Dadra and Nagar Haveli and Daman and Diu", kind: "UT", gstCodes: ["26", "25"] },
  { code: "DL", name: "Delhi", kind: "UT", gstCodes: ["07"] },
  { code: "GA", name: "Goa", kind: "STATE", gstCodes: ["30"] },
  { code: "GJ", name: "Gujarat", kind: "STATE", gstCodes: ["24"] },
  { code: "HR", name: "Haryana", kind: "STATE", gstCodes: ["06"] },
  { code: "HP", name: "Himachal Pradesh", kind: "STATE", gstCodes: ["02"] },
  { code: "JK", name: "Jammu and Kashmir", kind: "UT", gstCodes: ["01"] },
  { code: "JH", name: "Jharkhand", kind: "STATE", gstCodes: ["20"] },
  { code: "KA", name: "Karnataka", kind: "STATE", gstCodes: ["29"] },
  { code: "KL", name: "Kerala", kind: "STATE", gstCodes: ["32"] },
  { code: "LA", name: "Ladakh", kind: "UT", gstCodes: ["38"] },
  { code: "LD", name: "Lakshadweep", kind: "UT", gstCodes: ["31"] },
  { code: "MP", name: "Madhya Pradesh", kind: "STATE", gstCodes: ["23"] },
  { code: "MH", name: "Maharashtra", kind: "STATE", gstCodes: ["27"] },
  { code: "MN", name: "Manipur", kind: "STATE", gstCodes: ["14"] },
  { code: "ML", name: "Meghalaya", kind: "STATE", gstCodes: ["17"] },
  { code: "MZ", name: "Mizoram", kind: "STATE", gstCodes: ["15"] },
  { code: "NL", name: "Nagaland", kind: "STATE", gstCodes: ["13"] },
  { code: "OD", name: "Odisha", kind: "STATE", gstCodes: ["21"] },
  { code: "PY", name: "Puducherry", kind: "UT", gstCodes: ["34"] },
  { code: "PB", name: "Punjab", kind: "STATE", gstCodes: ["03"] },
  { code: "RJ", name: "Rajasthan", kind: "STATE", gstCodes: ["08"] },
  { code: "SK", name: "Sikkim", kind: "STATE", gstCodes: ["11"] },
  { code: "TN", name: "Tamil Nadu", kind: "STATE", gstCodes: ["33"] },
  { code: "TS", name: "Telangana", kind: "STATE", gstCodes: ["36"] },
  { code: "TR", name: "Tripura", kind: "STATE", gstCodes: ["16"] },
  { code: "UP", name: "Uttar Pradesh", kind: "STATE", gstCodes: ["09"] },
  { code: "UK", name: "Uttarakhand", kind: "STATE", gstCodes: ["05"] },
  { code: "WB", name: "West Bengal", kind: "STATE", gstCodes: ["19"] },
] as const;

const stateByCode = new Map(indianStatesAndUts.map((region) => [region.code, region]));
const validGstStatePrefixes = new Set<string>([
  ...indianStatesAndUts.flatMap((region) => region.gstCodes),
  "97", // Other Territory per GSTN specification
]);

export function findIndianRegion(code: string | null | undefined): IndianRegion | null {
  if (!code) return null;
  return stateByCode.get(code.trim().toUpperCase()) ?? null;
}

const controlOrHtmlPattern = /[\u0000-\u001F\u007F<>]/;
const personNamePattern = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u;
const businessNamePattern = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s.,'’&()/+-]*$/u;

export function hasDisallowedTextChars(value: string): boolean {
  return controlOrHtmlPattern.test(value);
}

export function isValidPersonName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < checkoutLimits.fullNameMin || trimmed.length > checkoutLimits.fullName) return false;
  if (hasDisallowedTextChars(trimmed)) return false;
  return personNamePattern.test(trimmed);
}

export function isValidBusinessName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < checkoutLimits.businessLegalNameMin || trimmed.length > checkoutLimits.businessLegalName) return false;
  if (hasDisallowedTextChars(trimmed)) return false;
  return businessNamePattern.test(trimmed);
}

export function isValidCheckoutEmail(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed.length > checkoutLimits.email || hasDisallowedTextChars(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/**
 * Normalises Indian mobile inputs including `+91 98765 43210`, `+91-9876543210`,
 * `09876543210`, `919876543210`, and `9876543210` to canonical `+91XXXXXXXXXX`.
 */
export function normalizeIndianMobile(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > checkoutLimits.mobileRaw) return null;
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, "");
  let core: string | null = null;

  if (digits.length === 10) {
    core = digits;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    core = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    core = digits.slice(2);
  } else if (digits.length === 13 && digits.startsWith("091")) {
    core = digits.slice(3);
  }

  if (!core || !/^[6-9]\d{9}$/.test(core)) return null;
  return `+91${core}`;
}

export function normalizeIndianPinCode(raw: string): string | null {
  const compact = raw.trim().replace(/\s+/g, "");
  if (!/^[1-9]\d{5}$/.test(compact)) return null;
  return compact;
}

const gstinAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeGstin(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function validateGstinFormat(raw: string): { valid: true; normalized: string } | { valid: false; reason: string } {
  const normalized = normalizeGstin(raw);
  if (normalized.length !== 15) {
    return { valid: false, reason: "Enter a 15-character GSTIN." };
  }
  const statePrefix = normalized.slice(0, 2);
  if (!validGstStatePrefixes.has(statePrefix)) {
    return { valid: false, reason: "Enter a GSTIN with a valid 2-digit Indian state code." };
  }
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(normalized)) {
    return { valid: false, reason: "Enter a valid 15-character GSTIN (for example, 32AAAAA0000A1Z5)." };
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = gstinAlphabet.indexOf(normalized[i]);
    if (codePoint < 0) {
      return { valid: false, reason: "Enter a valid 15-character GSTIN." };
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const checkIndex = (36 - (sum % 36)) % 36;
  const expectedCheckChar = gstinAlphabet[checkIndex];
  if (normalized[14] !== expectedCheckChar) {
    return { valid: false, reason: "GSTIN check digit does not match. Please verify all 15 characters." };
  }

  return { valid: true, normalized };
}

export type CheckoutContactInput = {
  fullName: string;
  email: string;
  mobile: string;
};

export type CheckoutAddressInput = {
  country: "IN";
  addressLine1: string;
  locality: string;
  landmark: string;
  postalCode: string;
  city: string;
  stateCode: string;
};

export type CheckoutBillingInput = {
  sameAsDelivery: boolean;
  fullName: string;
  country: "IN";
  addressLine1: string;
  locality: string;
  landmark: string;
  postalCode: string;
  city: string;
  stateCode: string;
};

export type CheckoutGstInput = {
  requested: boolean;
  businessLegalName: string;
  gstin: string;
};

export type CheckoutDetailsPayload = {
  source: CheckoutSourceMode;
  contact: CheckoutContactInput;
  delivery: CheckoutAddressInput;
  billing: CheckoutBillingInput;
  gst: CheckoutGstInput;
  policyAcknowledged: boolean;
  marketingConsentOptIn?: boolean;
  acknowledgedPolicyVersions?: Partial<CheckoutPolicyVersions>;
};

export type CheckoutValidatePayload = CheckoutDetailsPayload & {
  summaryRevision: string;
  idempotencyKey?: string;
};

export type CheckoutFieldKey =
  | "contact.fullName"
  | "contact.email"
  | "contact.mobile"
  | "delivery.country"
  | "delivery.addressLine1"
  | "delivery.locality"
  | "delivery.landmark"
  | "delivery.postalCode"
  | "delivery.city"
  | "delivery.stateCode"
  | "billing.fullName"
  | "billing.country"
  | "billing.addressLine1"
  | "billing.locality"
  | "billing.landmark"
  | "billing.postalCode"
  | "billing.city"
  | "billing.stateCode"
  | "gst.businessLegalName"
  | "gst.gstin"
  | "policyAcknowledged";

export type CheckoutFieldErrors = Partial<Record<CheckoutFieldKey, string>>;

export type PublicCheckoutDraft = {
  contact: CheckoutContactInput;
  delivery: CheckoutAddressInput;
  billing: CheckoutBillingInput;
  gst: CheckoutGstInput;
  policyAcknowledged: boolean;
  marketingConsentOptIn?: boolean;
  appliedCouponCode: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
  validatedAt: string | null;
};

export type CheckoutBlockingReason =
  | "EMPTY_CART"
  | "CART_SESSION_EXPIRED"
  | "BUY_NOW_MISSING"
  | "BUY_NOW_EXPIRED"
  | "ITEMS_REQUIRE_ATTENTION";

export type CheckoutDeliveryMethodOption = {
  key: "standard_pending";
  label: string;
  status: "pending_configuration";
  description: string;
};

export type CheckoutPaymentSectionConfig = {
  status: "pending_integration" | "configured";
  gateway: "razorpay";
  heading: string;
  description: string;
  cashOnDeliveryAvailable: false;
};

export type CheckoutPolicyConfig = {
  termsHref: "/terms-and-conditions";
  privacyHref: "/privacy-policy";
  shippingHref: "/shipping-policy";
  refundHref: "/return-refund-policy";
  termsVersion: string;
  privacyPolicyVersion: string;
  shippingPolicyVersion: string;
  returnRefundPolicyVersion: string;
  policiesPendingFinalApproval: boolean;
};

export type PublicCheckoutState = {
  source: CheckoutSourceMode;
  readyForDetails: boolean;
  blockingReason: CheckoutBlockingReason | null;
  blockingMessage: string | null;
  returnHref: string;
  returnLabel: string;
  items: PublicCartItem[];
  totalQuantity: number;
  includedQuantity: number;
  lineCount: number;
  productSubtotal: string;
  includedSavings: string | null;
  currency: "INR";
  hasUnavailableItems: boolean;
  hasPriceChanges: boolean;
  summaryRevision: string;
  commercial: PublicCommercialQuote | null;
  orderPreparationEnabled: boolean;
  draft: PublicCheckoutDraft;
  marketingConsent?: CheckoutMarketingConsentState;
  deliveryMethods: CheckoutDeliveryMethodOption[];
  payment: CheckoutPaymentSectionConfig;
  policies: CheckoutPolicyConfig;
  validationReady: boolean;
  validatedAt: string | null;
};

export function emptyCheckoutDraft(): PublicCheckoutDraft {
  return {
    contact: { fullName: "", email: "", mobile: "" },
    delivery: {
      country: "IN",
      addressLine1: "",
      locality: "",
      landmark: "",
      postalCode: "",
      city: "",
      stateCode: "",
    },
    billing: {
      sameAsDelivery: true,
      fullName: "",
      country: "IN",
      addressLine1: "",
      locality: "",
      landmark: "",
      postalCode: "",
      city: "",
      stateCode: "",
    },
    gst: {
      requested: false,
      businessLegalName: "",
      gstin: "",
    },
    policyAcknowledged: false,
    appliedCouponCode: null,
    updatedAt: null,
    expiresAt: null,
    validatedAt: null,
  };
}
