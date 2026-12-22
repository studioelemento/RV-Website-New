import "server-only";
import type { CheckoutPolicyVersions } from "@shared/policies";
import {
  checkoutLimits,
  defaultCountryCode,
  findIndianRegion,
  hasDisallowedTextChars,
  isValidBusinessName,
  isValidCheckoutEmail,
  isValidPersonName,
  normalizeGstin,
  normalizeIndianMobile,
  normalizeIndianPinCode,
  validateGstinFormat,
  type CheckoutDetailsPayload,
  type CheckoutFieldErrors,
  type CheckoutSourceMode,
} from "@shared/checkout";

const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const revisionPattern = /^[a-f0-9]{16,64}$/i;

const forbiddenClientKeys = new Set([
  "unitPrice",
  "price",
  "regularPrice",
  "salePrice",
  "effectivePrice",
  "total",
  "subtotal",
  "lineSubtotal",
  "productSubtotal",
  "validatedSubtotal",
  "discount",
  "savings",
  "includedSavings",
  "tax",
  "gstAmount",
  "gstRate",
  "shippingCharge",
  "deliveryCharge",
  "payableTotal",
  "cartId",
  "directPurchaseIntentId",
  "sessionId",
  "sessionToken",
  "tokenHash",
  "status",
  "purchasable",
  "orderId",
  "orderNumber",
  "invoiceNumber",
  "userId",
  "customerId",
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function containsForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > 3 || !isPlainRecord(value)) return false;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenClientKeys.has(key)) return true;
    if (isPlainRecord(child) && containsForbiddenKey(child, depth + 1)) return true;
  }
  return false;
}

export function parseCheckoutSource(raw: string | null | undefined): CheckoutSourceMode | null {
  if (raw === undefined || raw === null || raw === "" || raw === "cart") return "cart";
  if (raw === "buy-now") return "buy-now";
  return null;
}

function readDraftString(
  record: Record<string, unknown>,
  key: string,
  maxLength: number,
  fieldKey: keyof CheckoutFieldErrors,
  fields: CheckoutFieldErrors,
): string {
  const raw = record[key];
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") {
    fields[fieldKey] = "Enter a valid text value.";
    return "";
  }
  const trimmed = raw.trim();
  if (hasDisallowedTextChars(trimmed)) {
    fields[fieldKey] = "Remove unsupported characters or HTML symbols.";
    return "";
  }
  if (trimmed.length > maxLength) {
    fields[fieldKey] = `Use ${maxLength} characters or fewer.`;
    return "";
  }
  return trimmed;
}

export type ValidCheckoutDraftInput = CheckoutDetailsPayload;

export type ValidCheckoutSubmissionInput = CheckoutDetailsPayload & {
  summaryRevision: string;
  idempotencyKey: string | null;
};

export function validateCheckoutDraftPatchInput(
  raw: unknown,
): { ok: true; data: ValidCheckoutDraftInput } | { ok: false; message: string; fields?: CheckoutFieldErrors } {
  if (!isPlainRecord(raw)) {
    return { ok: false, message: "Invalid checkout details payload." };
  }
  if (containsForbiddenKey(raw)) {
    return { ok: false, message: "Client-supplied prices, tax amounts, or session identifiers are not permitted." };
  }

  const source = raw.source === "buy-now" ? "buy-now" : raw.source === "cart" ? "cart" : null;
  if (!source) {
    return { ok: false, message: "Select a valid checkout source." };
  }

  const contactRaw = isPlainRecord(raw.contact) ? raw.contact : {};
  const deliveryRaw = isPlainRecord(raw.delivery) ? raw.delivery : {};
  const billingRaw = isPlainRecord(raw.billing) ? raw.billing : {};
  const gstRaw = isPlainRecord(raw.gst) ? raw.gst : {};

  if (
    typeof billingRaw.sameAsDelivery !== "boolean"
    || typeof gstRaw.requested !== "boolean"
    || typeof raw.policyAcknowledged !== "boolean"
    || (raw.marketingConsentOptIn !== undefined && typeof raw.marketingConsentOptIn !== "boolean")
  ) {
    return { ok: false, message: "Invalid checkout preference selection." };
  }

  let acknowledgedPolicyVersions: Partial<CheckoutPolicyVersions> | undefined;
  if (raw.acknowledgedPolicyVersions !== undefined) {
    if (!isPlainRecord(raw.acknowledgedPolicyVersions)) {
      return { ok: false, message: "Invalid policy version acknowledgement." };
    }
    acknowledgedPolicyVersions = {};
    for (const k of ["termsVersion", "privacyPolicyVersion", "shippingPolicyVersion", "returnRefundPolicyVersion"] as const) {
      const v = raw.acknowledgedPolicyVersions[k];
      if (v !== undefined) {
        if (typeof v !== "string" || v.length > 40) {
          return { ok: false, message: "Invalid policy version format." };
        }
        acknowledgedPolicyVersions[k] = v;
      }
    }
  }

  const fields: CheckoutFieldErrors = {};

  const fullName = readDraftString(contactRaw, "fullName", checkoutLimits.fullName, "contact.fullName", fields);
  const email = readDraftString(contactRaw, "email", checkoutLimits.email, "contact.email", fields).toLowerCase();
  const rawMobile = readDraftString(contactRaw, "mobile", checkoutLimits.mobileRaw, "contact.mobile", fields);
  const normalizedMobile = rawMobile ? (normalizeIndianMobile(rawMobile) ?? rawMobile) : "";

  const deliveryCountryRaw = deliveryRaw.country ?? defaultCountryCode;
  if (deliveryCountryRaw !== defaultCountryCode) {
    fields["delivery.country"] = "Delivery is currently configured for India only.";
  }
  const deliveryLine1 = readDraftString(deliveryRaw, "addressLine1", checkoutLimits.addressLine1, "delivery.addressLine1", fields);
  const deliveryLocality = readDraftString(deliveryRaw, "locality", checkoutLimits.locality, "delivery.locality", fields);
  const deliveryLandmark = readDraftString(deliveryRaw, "landmark", checkoutLimits.landmark, "delivery.landmark", fields);
  const deliveryPinRaw = readDraftString(deliveryRaw, "postalCode", 10, "delivery.postalCode", fields);
  const deliveryPostalCode = deliveryPinRaw ? (normalizeIndianPinCode(deliveryPinRaw) ?? deliveryPinRaw.slice(0, 10)) : "";
  const deliveryCity = readDraftString(deliveryRaw, "city", checkoutLimits.city, "delivery.city", fields);
  const deliveryStateRaw = readDraftString(deliveryRaw, "stateCode", 10, "delivery.stateCode", fields).toUpperCase();
  if (deliveryStateRaw && !findIndianRegion(deliveryStateRaw)) {
    fields["delivery.stateCode"] = "Select a valid Indian state or Union Territory.";
  }

  const sameAsDelivery = billingRaw.sameAsDelivery;
  let billingFullName = "";
  let billingLine1 = "";
  let billingLocality = "";
  let billingLandmark = "";
  let billingPostalCode = "";
  let billingCity = "";
  let billingStateCode = "";

  if (!sameAsDelivery) {
    const billingCountryRaw = billingRaw.country ?? defaultCountryCode;
    if (billingCountryRaw !== defaultCountryCode) {
      fields["billing.country"] = "Billing country must be India.";
    }
    billingFullName = readDraftString(billingRaw, "fullName", checkoutLimits.fullName, "billing.fullName", fields);
    billingLine1 = readDraftString(billingRaw, "addressLine1", checkoutLimits.addressLine1, "billing.addressLine1", fields);
    billingLocality = readDraftString(billingRaw, "locality", checkoutLimits.locality, "billing.locality", fields);
    billingLandmark = readDraftString(billingRaw, "landmark", checkoutLimits.landmark, "billing.landmark", fields);
    const billingPinRaw = readDraftString(billingRaw, "postalCode", 10, "billing.postalCode", fields);
    billingPostalCode = billingPinRaw ? (normalizeIndianPinCode(billingPinRaw) ?? billingPinRaw.slice(0, 10)) : "";
    billingCity = readDraftString(billingRaw, "city", checkoutLimits.city, "billing.city", fields);
    billingStateCode = readDraftString(billingRaw, "stateCode", 10, "billing.stateCode", fields).toUpperCase();
    if (billingStateCode && !findIndianRegion(billingStateCode)) {
      fields["billing.stateCode"] = "Select a valid Indian state or Union Territory.";
    }
  }

  const gstRequested = gstRaw.requested;
  let businessLegalName = "";
  let gstin = "";
  if (gstRequested) {
    businessLegalName = readDraftString(gstRaw, "businessLegalName", checkoutLimits.businessLegalName, "gst.businessLegalName", fields);
    const rawGstin = readDraftString(gstRaw, "gstin", 20, "gst.gstin", fields);
    gstin = normalizeGstin(rawGstin).slice(0, checkoutLimits.gstin);
  }

  const firstError = Object.values(fields)[0];
  if (firstError) {
    return { ok: false, message: firstError, fields };
  }

  return {
    ok: true,
    data: {
      source,
      contact: {
        fullName,
        email,
        mobile: normalizedMobile.slice(0, 20),
      },
      delivery: {
        country: "IN",
        addressLine1: deliveryLine1,
        locality: deliveryLocality,
        landmark: deliveryLandmark,
        postalCode: deliveryPostalCode,
        city: deliveryCity,
        stateCode: deliveryStateRaw,
      },
      billing: {
        sameAsDelivery,
        fullName: billingFullName,
        country: "IN",
        addressLine1: billingLine1,
        locality: billingLocality,
        landmark: billingLandmark,
        postalCode: billingPostalCode,
        city: billingCity,
        stateCode: billingStateCode,
      },
      gst: {
        requested: gstRequested,
        businessLegalName,
        gstin,
      },
      policyAcknowledged: raw.policyAcknowledged,
      marketingConsentOptIn: Boolean(raw.marketingConsentOptIn),
      acknowledgedPolicyVersions,
    },
  };
}

export function validateCheckoutSubmissionInput(
  raw: unknown,
): { ok: true; data: ValidCheckoutSubmissionInput } | { ok: false; message: string; fields?: CheckoutFieldErrors } {
  const draftCheck = validateCheckoutDraftPatchInput(raw);
  if (!draftCheck.ok) return draftCheck;

  const record = raw as Record<string, unknown>;
  const summaryRevision = typeof record.summaryRevision === "string" ? record.summaryRevision.trim().toLowerCase() : "";
  if (!revisionPattern.test(summaryRevision)) {
    return { ok: false, message: "Order summary revision is missing or invalid. Refresh the page and try again." };
  }

  let idempotencyKey: string | null = null;
  if (record.idempotencyKey !== undefined && record.idempotencyKey !== null && record.idempotencyKey !== "") {
    if (typeof record.idempotencyKey !== "string" || !uuidV4Pattern.test(record.idempotencyKey.trim())) {
      return { ok: false, message: "Invalid checkout validation request identifier." };
    }
    idempotencyKey = record.idempotencyKey.trim().toLowerCase();
  }

  const d = draftCheck.data;
  const fields: CheckoutFieldErrors = {};

  // Contact validation
  if (!d.contact.fullName) {
    fields["contact.fullName"] = "Enter your full name.";
  } else if (!isValidPersonName(d.contact.fullName)) {
    fields["contact.fullName"] = "Enter a valid full name (at least 2 characters, without symbols or HTML).";
  }

  if (!d.contact.email) {
    fields["contact.email"] = "Enter your email address.";
  } else if (!isValidCheckoutEmail(d.contact.email)) {
    fields["contact.email"] = "Enter a valid email address.";
  }

  const normalizedMobile = normalizeIndianMobile(d.contact.mobile);
  if (!d.contact.mobile) {
    fields["contact.mobile"] = "Enter your 10-digit Indian mobile number.";
  } else if (!normalizedMobile) {
    fields["contact.mobile"] = "Enter a valid 10-digit Indian mobile number (with or without +91).";
  }

  // Delivery address validation
  if (!d.delivery.addressLine1) {
    fields["delivery.addressLine1"] = "Enter your house, flat, building, and street address.";
  } else if (d.delivery.addressLine1.length < checkoutLimits.addressLine1Min) {
    fields["delivery.addressLine1"] = "Enter a complete street or building address.";
  }

  const deliveryPin = normalizeIndianPinCode(d.delivery.postalCode);
  if (!d.delivery.postalCode) {
    fields["delivery.postalCode"] = "Enter a 6-digit Indian PIN code.";
  } else if (!deliveryPin) {
    fields["delivery.postalCode"] = "Enter a valid 6-digit Indian PIN code.";
  }

  if (!d.delivery.city) {
    fields["delivery.city"] = "Enter your city or town.";
  } else if (d.delivery.city.length < checkoutLimits.cityMin) {
    fields["delivery.city"] = "Enter a valid city or town name.";
  }

  if (!d.delivery.stateCode || !findIndianRegion(d.delivery.stateCode)) {
    fields["delivery.stateCode"] = "Select your state or Union Territory.";
  }

  // Separate billing address validation (only when sameAsDelivery === false)
  let billingPin: string | null = null;
  if (!d.billing.sameAsDelivery) {
    if (!d.billing.fullName) {
      fields["billing.fullName"] = "Enter the billing recipient or entity name.";
    } else if (!isValidPersonName(d.billing.fullName) && !isValidBusinessName(d.billing.fullName)) {
      fields["billing.fullName"] = "Enter a valid billing name.";
    }

    if (!d.billing.addressLine1) {
      fields["billing.addressLine1"] = "Enter the billing street and building address.";
    } else if (d.billing.addressLine1.length < checkoutLimits.addressLine1Min) {
      fields["billing.addressLine1"] = "Enter a complete billing street address.";
    }

    billingPin = normalizeIndianPinCode(d.billing.postalCode);
    if (!d.billing.postalCode) {
      fields["billing.postalCode"] = "Enter the 6-digit billing PIN code.";
    } else if (!billingPin) {
      fields["billing.postalCode"] = "Enter a valid 6-digit Indian PIN code.";
    }

    if (!d.billing.city) {
      fields["billing.city"] = "Enter the billing city or town.";
    } else if (d.billing.city.length < checkoutLimits.cityMin) {
      fields["billing.city"] = "Enter a valid billing city or town.";
    }

    if (!d.billing.stateCode || !findIndianRegion(d.billing.stateCode)) {
      fields["billing.stateCode"] = "Select the billing state or Union Territory.";
    }
  }

  // Optional GST validation (only when gst.requested === true)
  let normalizedGstin = "";
  if (d.gst.requested) {
    if (!d.gst.businessLegalName) {
      fields["gst.businessLegalName"] = "Enter the registered business name for the GST invoice.";
    } else if (!isValidBusinessName(d.gst.businessLegalName)) {
      fields["gst.businessLegalName"] = "Enter a valid registered business name.";
    }

    if (!d.gst.gstin) {
      fields["gst.gstin"] = "Enter your 15-character GSTIN.";
    } else {
      const gstCheck = validateGstinFormat(d.gst.gstin);
      if (!gstCheck.valid) {
        fields["gst.gstin"] = gstCheck.reason;
      } else {
        normalizedGstin = gstCheck.normalized;
      }
    }
  }

  if (!d.policyAcknowledged) {
    fields.policyAcknowledged = "Agree to the Terms and Conditions and acknowledge the Privacy Policy to continue.";
  }

  if (Object.keys(fields).length > 0) {
    return {
      ok: false,
      message: "Please review the highlighted checkout fields before continuing.",
      fields,
    };
  }

  return {
    ok: true,
    data: {
      source: d.source,
      contact: {
        fullName: d.contact.fullName,
        email: d.contact.email,
        mobile: normalizedMobile!,
      },
      delivery: {
        country: "IN",
        addressLine1: d.delivery.addressLine1,
        locality: d.delivery.locality,
        landmark: d.delivery.landmark,
        postalCode: deliveryPin!,
        city: d.delivery.city,
        stateCode: d.delivery.stateCode,
      },
      billing: d.billing.sameAsDelivery
        ? {
            sameAsDelivery: true,
            fullName: "",
            country: "IN",
            addressLine1: "",
            locality: "",
            landmark: "",
            postalCode: "",
            city: "",
            stateCode: "",
          }
        : {
            sameAsDelivery: false,
            fullName: d.billing.fullName,
            country: "IN",
            addressLine1: d.billing.addressLine1,
            locality: d.billing.locality,
            landmark: d.billing.landmark,
            postalCode: billingPin!,
            city: d.billing.city,
            stateCode: d.billing.stateCode,
          },
      gst: d.gst.requested
        ? {
            requested: true,
            businessLegalName: d.gst.businessLegalName,
            gstin: normalizedGstin,
          }
        : {
            requested: false,
            businessLegalName: "",
            gstin: "",
          },
      policyAcknowledged: true,
      marketingConsentOptIn: Boolean(draftCheck.data.marketingConsentOptIn),
      acknowledgedPolicyVersions: draftCheck.data.acknowledgedPolicyVersions,
      summaryRevision,
      idempotencyKey,
    },
  };
}
