"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Headset,
  MapPin,
  Package,
  Receipt,
  RotateCw,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  User,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PublicCartItem } from "@shared/cart";
import {
  checkoutLimits,
  emptyCheckoutDraft,
  findIndianRegion,
  hasDisallowedTextChars,
  indianStatesAndUts,
  isValidBusinessName,
  isValidCheckoutEmail,
  isValidPersonName,
  normalizeGstin,
  normalizeIndianMobile,
  normalizeIndianPinCode,
  validateGstinFormat,
  type CheckoutDetailsPayload,
  type CheckoutFieldErrors,
  type CheckoutFieldKey,
  type CheckoutSourceMode,
  type PublicCheckoutDraft,
  type PublicCheckoutState,
} from "@shared/checkout";
import { PaymentTrustStrip } from "@/components/shop/payment-trust-strip";
import { Container } from "@/components/ui/layout";
import { formatRupees } from "@/lib/catalogue-product";
import {
  fetchCheckoutRequest,
  patchCheckoutDetailsRequest,
  postCheckoutCouponRequest,
  postCheckoutValidateRequest,
  type CheckoutValidationConfirmation,
} from "@/lib/checkout-client";
import { postCreateOrderRequest } from "@/lib/order-client";
import { trackGaEvent } from "@/lib/analytics";
import type { PaymentTrustConfig } from "@/lib/payment-trust";
import "./checkout.css";

type CheckoutViewProps = {
  source: CheckoutSourceMode;
  initialCheckout: PublicCheckoutState | null;
  initialFailed: boolean;
  paymentTrust: PaymentTrustConfig;
};

type SeparateBillingMemory = {
  fullName: string;
  addressLine1: string;
  locality: string;
  landmark: string;
  postalCode: string;
  city: string;
  stateCode: string;
};

const fieldDomIds: Record<CheckoutFieldKey, string> = {
  "contact.fullName": "co-contact-name",
  "contact.email": "co-contact-email",
  "contact.mobile": "co-contact-mobile",
  "delivery.country": "co-delivery-country",
  "delivery.addressLine1": "co-delivery-line1",
  "delivery.locality": "co-delivery-locality",
  "delivery.landmark": "co-delivery-landmark",
  "delivery.postalCode": "co-delivery-pin",
  "delivery.city": "co-delivery-city",
  "delivery.stateCode": "co-delivery-state",
  "billing.fullName": "co-billing-name",
  "billing.country": "co-billing-country",
  "billing.addressLine1": "co-billing-line1",
  "billing.locality": "co-billing-locality",
  "billing.landmark": "co-billing-landmark",
  "billing.postalCode": "co-billing-pin",
  "billing.city": "co-billing-city",
  "billing.stateCode": "co-billing-state",
  "gst.businessLegalName": "co-gst-business",
  "gst.gstin": "co-gst-gstin",
  policyAcknowledged: "co-policy-ack",
};

const orderedFieldKeys: CheckoutFieldKey[] = [
  "contact.fullName",
  "contact.email",
  "contact.mobile",
  "delivery.addressLine1",
  "delivery.locality",
  "delivery.landmark",
  "delivery.postalCode",
  "delivery.city",
  "delivery.stateCode",
  "billing.fullName",
  "billing.addressLine1",
  "billing.locality",
  "billing.landmark",
  "billing.postalCode",
  "billing.city",
  "billing.stateCode",
  "gst.businessLegalName",
  "gst.gstin",
  "policyAcknowledged",
];

function money(value: string | null | undefined): string {
  return formatRupees(value) ?? "—";
}

function itemsCountLabel(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

function itemMeta(item: PublicCartItem): string {
  const parts = item.attributes.map((a) => `${a.name}: ${a.label}`);
  if (item.packageInformation) parts.push(item.packageInformation);
  return parts.join(" · ");
}

function validateClientFields(form: PublicCheckoutDraft, separateBilling: SeparateBillingMemory): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};

  const fullName = form.contact.fullName.trim();
  if (!fullName) {
    errors["contact.fullName"] = "Enter your full name.";
  } else if (!isValidPersonName(fullName)) {
    errors["contact.fullName"] = "Enter a valid full name (at least 2 characters, without symbols or HTML).";
  }

  const email = form.contact.email.trim();
  if (!email) {
    errors["contact.email"] = "Enter your email address.";
  } else if (!isValidCheckoutEmail(email)) {
    errors["contact.email"] = "Enter a valid email address.";
  }

  const mobile = form.contact.mobile.trim();
  if (!mobile) {
    errors["contact.mobile"] = "Enter your 10-digit Indian mobile number.";
  } else if (!normalizeIndianMobile(mobile)) {
    errors["contact.mobile"] = "Enter a valid 10-digit Indian mobile number (with or without +91).";
  }

  const line1 = form.delivery.addressLine1.trim();
  if (!line1) {
    errors["delivery.addressLine1"] = "Enter your house, flat, building, and street address.";
  } else if (hasDisallowedTextChars(line1) || line1.length < checkoutLimits.addressLine1Min) {
    errors["delivery.addressLine1"] = "Enter a complete street or building address.";
  }

  if (form.delivery.locality && hasDisallowedTextChars(form.delivery.locality)) {
    errors["delivery.locality"] = "Remove unsupported characters.";
  }
  if (form.delivery.landmark && hasDisallowedTextChars(form.delivery.landmark)) {
    errors["delivery.landmark"] = "Remove unsupported characters.";
  }

  const pin = form.delivery.postalCode.trim();
  if (!pin) {
    errors["delivery.postalCode"] = "Enter a 6-digit Indian PIN code.";
  } else if (!normalizeIndianPinCode(pin)) {
    errors["delivery.postalCode"] = "Enter a valid 6-digit Indian PIN code.";
  }

  const city = form.delivery.city.trim();
  if (!city) {
    errors["delivery.city"] = "Enter your city or town.";
  } else if (hasDisallowedTextChars(city) || city.length < checkoutLimits.cityMin) {
    errors["delivery.city"] = "Enter a valid city or town name.";
  }

  if (!form.delivery.stateCode || !findIndianRegion(form.delivery.stateCode)) {
    errors["delivery.stateCode"] = "Select your state or Union Territory.";
  }

  if (!form.billing.sameAsDelivery) {
    const bName = separateBilling.fullName.trim();
    if (!bName) {
      errors["billing.fullName"] = "Enter the billing recipient or entity name.";
    } else if (!isValidPersonName(bName) && !isValidBusinessName(bName)) {
      errors["billing.fullName"] = "Enter a valid billing name.";
    }

    const bLine1 = separateBilling.addressLine1.trim();
    if (!bLine1) {
      errors["billing.addressLine1"] = "Enter the billing street and building address.";
    } else if (hasDisallowedTextChars(bLine1) || bLine1.length < checkoutLimits.addressLine1Min) {
      errors["billing.addressLine1"] = "Enter a complete billing street address.";
    }

    const bPin = separateBilling.postalCode.trim();
    if (!bPin) {
      errors["billing.postalCode"] = "Enter the 6-digit billing PIN code.";
    } else if (!normalizeIndianPinCode(bPin)) {
      errors["billing.postalCode"] = "Enter a valid 6-digit Indian PIN code.";
    }

    const bCity = separateBilling.city.trim();
    if (!bCity) {
      errors["billing.city"] = "Enter the billing city or town.";
    } else if (hasDisallowedTextChars(bCity) || bCity.length < checkoutLimits.cityMin) {
      errors["billing.city"] = "Enter a valid billing city or town.";
    }

    if (!separateBilling.stateCode || !findIndianRegion(separateBilling.stateCode)) {
      errors["billing.stateCode"] = "Select the billing state or Union Territory.";
    }
  }

  if (form.gst.requested) {
    const biz = form.gst.businessLegalName.trim();
    if (!biz) {
      errors["gst.businessLegalName"] = "Enter the registered business name for the GST invoice.";
    } else if (!isValidBusinessName(biz)) {
      errors["gst.businessLegalName"] = "Enter a valid registered business name.";
    }

    const gstin = form.gst.gstin.trim();
    if (!gstin) {
      errors["gst.gstin"] = "Enter your 15-character GSTIN.";
    } else {
      const check = validateGstinFormat(gstin);
      if (!check.valid) {
        errors["gst.gstin"] = check.reason;
      }
    }
  }

  if (!form.policyAcknowledged) {
    errors.policyAcknowledged = "Agree to the Terms and Conditions and acknowledge the Privacy Policy to continue.";
  }

  return errors;
}

function buildDetailsPayload(
  source: CheckoutSourceMode,
  form: PublicCheckoutDraft,
  separateBilling: SeparateBillingMemory,
  policies?: PublicCheckoutState["policies"],
): CheckoutDetailsPayload {
  return {
    source,
    contact: {
      fullName: form.contact.fullName.trim(),
      email: form.contact.email.trim().toLowerCase(),
      mobile: form.contact.mobile.trim(),
    },
    delivery: {
      country: "IN",
      addressLine1: form.delivery.addressLine1.trim(),
      locality: form.delivery.locality.trim(),
      landmark: form.delivery.landmark.trim(),
      postalCode: form.delivery.postalCode.trim(),
      city: form.delivery.city.trim(),
      stateCode: form.delivery.stateCode,
    },
    billing: form.billing.sameAsDelivery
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
          fullName: separateBilling.fullName.trim(),
          country: "IN",
          addressLine1: separateBilling.addressLine1.trim(),
          locality: separateBilling.locality.trim(),
          landmark: separateBilling.landmark.trim(),
          postalCode: separateBilling.postalCode.trim(),
          city: separateBilling.city.trim(),
          stateCode: separateBilling.stateCode,
        },
    gst: form.gst.requested
      ? {
          requested: true,
          businessLegalName: form.gst.businessLegalName.trim(),
          gstin: normalizeGstin(form.gst.gstin),
        }
      : {
          requested: false,
          businessLegalName: "",
          gstin: "",
        },
    policyAcknowledged: form.policyAcknowledged,
    marketingConsentOptIn: Boolean(form.marketingConsentOptIn),
    acknowledgedPolicyVersions: policies
      ? {
          termsVersion: policies.termsVersion,
          privacyPolicyVersion: policies.privacyPolicyVersion,
          shippingPolicyVersion: policies.shippingPolicyVersion,
          returnRefundPolicyVersion: policies.returnRefundPolicyVersion,
        }
      : undefined,
  };
}

type OrderSummaryContentProps = {
  checkout: PublicCheckoutState;
  couponInput: string;
  onCouponInputChange: (val: string) => void;
  couponOpen: boolean;
  onToggleCouponOpen: () => void;
  couponBusy: boolean;
  couponError: string | null;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
};

function OrderSummaryContent({
  checkout,
  couponInput,
  onCouponInputChange,
  couponOpen,
  onToggleCouponOpen,
  couponBusy,
  couponError,
  onApplyCoupon,
  onRemoveCoupon,
}: OrderSummaryContentProps) {
  const commercial = checkout.commercial;
  const tax = commercial?.tax ?? null;
  const shipping = commercial?.shipping ?? null;
  const coupon = commercial?.coupon ?? null;
  const showCouponForm = couponOpen || Boolean(coupon?.applied) || Boolean(couponError);

  return (
    <>
      <ul className="co-summary-items" role="list" aria-label="Selected products">
        {checkout.items.map((item) => {
          const meta = itemMeta(item);
          return (
            <li key={item.itemId} className="co-item">
              <div className="co-item-media" aria-hidden="true">
                {item.image ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    fill
                    sizes="72px"
                    unoptimized={item.image.url.startsWith("https:")}
                  />
                ) : (
                  <Package size={22} strokeWidth={1.4} />
                )}
              </div>
              <div className="co-item-body">
                {item.brandName && <p className="co-item-brand">{item.brandName}</p>}
                <p className="co-item-name">{item.productName}</p>
                {meta && <p className="co-item-meta">{meta}</p>}
                <p className="co-item-qty-row">
                  <span>Qty {item.quantity}</span>
                  {item.unitPrice && <span>· {money(item.unitPrice)} each</span>}
                  {item.onSale && item.regularPrice && (
                    <s className="co-item-was">
                      <span className="sr-only">Regular price </span>
                      {money(item.regularPrice)}
                    </s>
                  )}
                </p>
                {item.notice && (
                  <p className="co-item-notice" data-attention={item.requiresAttention || undefined}>
                    {item.notice}
                  </p>
                )}
              </div>
              <p className="co-item-total">
                <span className="sr-only">Line subtotal </span>
                {item.lineSubtotal ? money(item.lineSubtotal) : "—"}
              </p>
            </li>
          );
        })}
      </ul>

      {checkout.readyForDetails && (
        <div className="co-coupon-box">
          {!showCouponForm ? (
            <button
              type="button"
              className="co-coupon-toggle"
              onClick={onToggleCouponOpen}
              aria-expanded={false}
            >
              <Tag size={14} aria-hidden="true" />
              <span>Have a coupon code?</span>
            </button>
          ) : (
            <div className="co-coupon-panel">
              <div className="co-coupon-header">
                <span className="co-coupon-heading">
                  <Tag size={14} aria-hidden="true" />
                  Coupon code
                </span>
                {!coupon?.applied && (
                  <button
                    type="button"
                    className="co-coupon-close"
                    onClick={onToggleCouponOpen}
                    aria-label="Hide coupon code input"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>

              {coupon?.applied && coupon.code ? (
                <div className="co-coupon-applied">
                  <div>
                    <span className="co-coupon-badge">{coupon.code}</span>
                    {coupon.description && (
                      <p className="co-coupon-msg">{coupon.description}</p>
                    )}
                    {coupon.message && !coupon.description && (
                      <p className="co-coupon-msg">{coupon.message}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="co-coupon-remove"
                    disabled={couponBusy}
                    onClick={onRemoveCoupon}
                  >
                    {couponBusy ? "Removing…" : "Remove"}
                  </button>
                </div>
              ) : (
                <div className="co-coupon-row">
                  <label className="sr-only" htmlFor="co-coupon-code-input">
                    Coupon code
                  </label>
                  <input
                    id="co-coupon-code-input"
                    type="text"
                    className="co-coupon-input"
                    placeholder="Enter coupon code"
                    value={couponInput}
                    maxLength={40}
                    autoCapitalize="characters"
                    onChange={(e) => onCouponInputChange(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onApplyCoupon();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="co-coupon-apply"
                    disabled={couponBusy || !couponInput.trim()}
                    onClick={onApplyCoupon}
                  >
                    {couponBusy ? "Applying…" : "Apply"}
                  </button>
                </div>
              )}

              {(couponError || coupon?.error) && (
                <p className="co-coupon-error" role="alert">
                  {couponError ?? coupon?.error}
                </p>
              )}
              {!couponError && !coupon?.error && coupon?.applied && (
                <p className="co-coupon-hint">
                  Applies to eligible product totals; shipping charge remains weight-based.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <dl className="co-totals">
        <div className="co-totals-row">
          <dt>Product subtotal ({itemsCountLabel(checkout.includedQuantity)})</dt>
          <dd>{money(commercial?.productSubtotal ?? checkout.productSubtotal)}</dd>
        </div>
        {(commercial?.includedSaleSavings ?? checkout.includedSavings) && (
          <div className="co-totals-row co-totals-row--savings">
            <dt>Sale savings included</dt>
            <dd>{money(commercial?.includedSaleSavings ?? checkout.includedSavings)}</dd>
          </div>
        )}
        {coupon?.applied && (
          <>
            <div className="co-totals-row co-totals-row--savings">
              <dt>Coupon ({coupon.code})</dt>
              <dd>−{money(coupon.discountAmount)}</dd>
            </div>
            <div className="co-totals-row">
              <dt>Discounted product total</dt>
              <dd>{money(commercial?.discountedProductTotal)}</dd>
            </div>
          </>
        )}

        {shipping ? (
          <div className="co-totals-row">
            <dt>Shipping</dt>
            {shipping.ok && shipping.chargeInr ? (
              <dd>{money(shipping.chargeInr)}</dd>
            ) : (
              <dd className="co-totals-error">Unavailable</dd>
            )}
          </div>
        ) : (
          <div className="co-totals-row">
            <dt>Delivery</dt>
            <dd className="co-totals-muted">Pending configuration</dd>
          </div>
        )}
      </dl>

      {tax && (
        <div className="co-tax-breakdown">
          <p className="co-tax-heading">
            <Receipt size={12} aria-hidden="true" />
            <span>GST included in product prices</span>
          </p>
          <dl className="co-tax-list co-tax-list--compact">
            <div className="co-tax-item">
              <dt>Taxable</dt>
              <dd>{money(tax.taxableAmount)}</dd>
            </div>
            {tax.componentMode === "INTRA_STATE_SGST" && (
              <div className="co-tax-item">
                <dt>CGST + SGST ({tax.placeOfSupplyStateCode})</dt>
                <dd>{money(tax.cgstAmount)} + {money(tax.sgstAmount)}</dd>
              </div>
            )}
            {tax.componentMode === "INTRA_STATE_UTGST" && (
              <div className="co-tax-item">
                <dt>CGST + UTGST ({tax.placeOfSupplyStateCode})</dt>
                <dd>{money(tax.cgstAmount)} + {money(tax.utgstAmount)}</dd>
              </div>
            )}
            {tax.componentMode === "INTER_STATE_IGST" && (
              <div className="co-tax-item">
                <dt>IGST ({tax.supplierStateCode} → {tax.placeOfSupplyStateCode})</dt>
                <dd>{money(tax.igstAmount)}</dd>
              </div>
            )}
            {tax.componentMode === "UNCONFIGURED" && (
              <div className="co-tax-item">
                <dt>Total GST included</dt>
                <dd>{money(tax.totalGstAmount)}</dd>
              </div>
            )}
          </dl>
          {tax.componentMode === "UNCONFIGURED" && tax.note && (
            <p className="co-tax-note">{tax.note}</p>
          )}
        </div>
      )}

      <div className="co-grand">
        {commercial?.commercialReady && commercial.finalPayableAmount ? (
          <>
            <div className="co-grand-row">
              <span className="co-grand-label">Final payable total</span>
              <span className="co-grand-amount">{money(commercial.finalPayableAmount)}</span>
            </div>
            <p className="co-grand-note">
              Includes GST-inclusive products &amp; {shipping?.totalWeightGrams} g weight-based shipping.
              {commercial.isPreviewFixtureQuote ? " Development preview — not a live charge." : ""}
            </p>
          </>
        ) : (
          <>
            <div className="co-grand-row">
              <span className="co-grand-label">
                {shipping && !shipping.ok ? "Shipping pending" : "Estimated total"}
              </span>
              <span className="co-grand-amount">
                {money(commercial?.discountedProductTotal ?? checkout.productSubtotal)}
              </span>
            </div>
            <p className="co-grand-note co-grand-note--warn">
              {shipping && !shipping.ok
                ? shipping.errorMessage
                : "Select delivery state to confirm tax split and final payable total."}
            </p>
          </>
        )}
      </div>
    </>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="co-grid" role="status" aria-live="polite">
      <span className="sr-only">Loading your checkout details</span>
      <div className="co-form-col">
        <div className="co-skeleton-box" aria-hidden="true">
          <span className="co-skel co-skel--short" />
          <span className="co-skel co-skel--title" />
          <span className="co-skel co-skel--input" />
          <span className="co-skel co-skel--input" />
          <span className="co-skel co-skel--input" />
        </div>
      </div>
      <div className="co-side-col" aria-hidden="true">
        <div className="co-skeleton-sage">
          <span className="co-skel co-skel--short" />
          <span className="co-skel co-skel--title" />
          <span className="co-skel" />
          <span className="co-skel" />
          <span className="co-skel co-skel--cta" />
        </div>
      </div>
    </div>
  );
}

export function CheckoutView({
  source,
  initialCheckout,
  initialFailed,
  paymentTrust,
}: CheckoutViewProps) {
  const router = useRouter();
  const [checkout, setCheckout] = useState<PublicCheckoutState | null>(initialCheckout);
  const [loadStatus, setLoadStatus] = useState<"loading" | "error" | "ready">(
    initialFailed || !initialCheckout ? "loading" : "ready",
  );
  const [retrying, setRetrying] = useState(initialFailed || !initialCheckout);

  const seedDraft = initialCheckout?.draft ?? emptyCheckoutDraft();
  const [form, setForm] = useState<PublicCheckoutDraft>(seedDraft);
  const [separateBilling, setSeparateBilling] = useState<SeparateBillingMemory>({
    fullName: seedDraft.billing.fullName,
    addressLine1: seedDraft.billing.addressLine1,
    locality: seedDraft.billing.locality,
    landmark: seedDraft.billing.landmark,
    postalCode: seedDraft.billing.postalCode,
    city: seedDraft.billing.city,
    stateCode: seedDraft.billing.stateCode,
  });

  const [touched, setTouched] = useState<Partial<Record<CheckoutFieldKey, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<CheckoutFieldErrors>({});
  const [banner, setBanner] = useState<{ kind: "error" | "notice"; title: string; message: string } | null>(null);
  const [draftState, setDraftState] = useState<"idle" | "saving" | "saved" | "failed">(
    seedDraft.updatedAt ? "saved" : "idle",
  );
  const [submitting, setSubmitting] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [couponInput, setCouponInput] = useState(seedDraft.appliedCouponCode ?? "");
  const [couponOpen, setCouponOpen] = useState(Boolean(seedDraft.appliedCouponCode));
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<CheckoutValidationConfirmation | null>(
    initialCheckout?.validationReady
      ? {
          ready: true,
          orderCreated: false,
          paymentCollected: false,
          notice:
            "Checkout details are validated and ready. No order has been created, no payment has been collected, and final shipping and tax calculations remain pending.",
          validatedAt: initialCheckout.validatedAt,
        }
      : null,
  );
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const dirtySinceLoadRef = useRef(false);
  const bannerRef = useRef<HTMLDivElement>(null);
  const validatedRef = useRef<HTMLDivElement>(null);

  const hydrateFromServer = useCallback((nextCheckout: PublicCheckoutState, overwriteFields: boolean) => {
    setCheckout(nextCheckout);
    setLoadStatus("ready");
    if (overwriteFields) {
      setForm(nextCheckout.draft);
      if (!nextCheckout.draft.billing.sameAsDelivery) {
        setSeparateBilling({
          fullName: nextCheckout.draft.billing.fullName,
          addressLine1: nextCheckout.draft.billing.addressLine1,
          locality: nextCheckout.draft.billing.locality,
          landmark: nextCheckout.draft.billing.landmark,
          postalCode: nextCheckout.draft.billing.postalCode,
          city: nextCheckout.draft.billing.city,
          stateCode: nextCheckout.draft.billing.stateCode,
        });
      }
      if (nextCheckout.draft.updatedAt) setDraftState("saved");
    }
  }, []);

  useEffect(() => {
    trackGaEvent("beginCheckout", "begin_checkout", { currency: "INR" });
  }, []);

  useEffect(() => {
    if (!initialFailed && initialCheckout) return;
    let cancelled = false;
    void fetchCheckoutRequest(source).then((result) => {
      if (cancelled) return;
      setRetrying(false);
      if (result.ok) {
        hydrateFromServer(result.data.checkout, true);
      } else {
        setLoadStatus("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialFailed, initialCheckout, source, hydrateFromServer]);

  async function handleRetryLoad() {
    setRetrying(true);
    setLoadStatus("loading");
    const result = await fetchCheckoutRequest(source);
    setRetrying(false);
    if (result.ok) {
      hydrateFromServer(result.data.checkout, !dirtySinceLoadRef.current);
    } else {
      setLoadStatus("error");
    }
  }

  // Debounced background draft persistence (24-hour server-side draft; zero browser localStorage)
  useEffect(() => {
    if (!dirtySinceLoadRef.current || !checkout?.readyForDetails || submitting) return;
    const timer = window.setTimeout(async () => {
      setDraftState("saving");
      const payload = buildDetailsPayload(source, form, separateBilling, checkout?.policies);
      const res = await patchCheckoutDetailsRequest(payload);
      if (res.ok) {
        setCheckout((prev) =>
          prev
            ? {
                ...res.data.checkout,
                draft: form,
              }
            : res.data.checkout,
        );
        setDraftState("saved");
      } else {
        setDraftState("failed");
        if (res.checkout) {
          setCheckout(res.checkout);
        }
      }
    }, 950);
    return () => window.clearTimeout(timer);
  }, [form, separateBilling, source, checkout?.readyForDetails, checkout?.policies, submitting]);

  const clientErrors = useMemo(() => validateClientFields(form, separateBilling), [form, separateBilling]);

  const visibleErrors = useMemo(() => {
    const merged: CheckoutFieldErrors = {};
    for (const key of orderedFieldKeys) {
      if (serverErrors[key]) {
        merged[key] = serverErrors[key];
      } else if ((submitAttempted || touched[key]) && clientErrors[key]) {
        merged[key] = clientErrors[key];
      }
    }
    return merged;
  }, [clientErrors, serverErrors, submitAttempted, touched]);

  function markEdited(fieldKey?: CheckoutFieldKey) {
    dirtySinceLoadRef.current = true;
    setValidationResult(null);
    if (fieldKey && serverErrors[fieldKey]) {
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  }

  function markTouched(fieldKey: CheckoutFieldKey) {
    setTouched((prev) => (prev[fieldKey] ? prev : { ...prev, [fieldKey]: true }));
  }

  function focusFirstInvalid(errors: CheckoutFieldErrors) {
    for (const key of orderedFieldKeys) {
      if (errors[key]) {
        const el = document.getElementById(fieldDomIds[key]);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.focus({ preventScroll: true });
        }
        return;
      }
    }
  }

  async function handleSaveDraftManual() {
    if (!checkout?.readyForDetails || submitting) return;
    setDraftState("saving");
    setBanner(null);
    const payload = buildDetailsPayload(source, form, separateBilling);
    const res = await patchCheckoutDetailsRequest(payload);
    if (res.ok) {
      setCheckout(res.data.checkout);
      setDraftState("saved");
    } else {
      setDraftState("failed");
      if (res.checkout) setCheckout(res.checkout);
      setBanner({
        kind: "error",
        title: "Draft could not be saved",
        message: res.message,
      });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkout || !checkout.readyForDetails || submitting) return;

    setSubmitAttempted(true);
    setBanner(null);
    setServerErrors({});

    const currentClientErrors = validateClientFields(form, separateBilling);
    if (Object.keys(currentClientErrors).length > 0) {
      const count = Object.keys(currentClientErrors).length;
      setBanner({
        kind: "error",
        title: `Please complete ${count} required ${count === 1 ? "field" : "fields"}`,
        message: "Review the highlighted fields below and try again.",
      });
      window.requestAnimationFrame(() => focusFirstInvalid(currentClientErrors));
      return;
    }

    setSubmitting(true);
    trackGaEvent("shippingPayment", "add_shipping_info", {
      currency: "INR",
      shipping_tier: "weight_based",
    });
    const idempotencyKey = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    const payload = {
      ...buildDetailsPayload(source, form, separateBilling, checkout.policies),
      summaryRevision: checkout.summaryRevision,
      idempotencyKey,
    };

    const result = await postCheckoutValidateRequest(payload);
    setSubmitting(false);

    if (result.ok) {
      dirtySinceLoadRef.current = false;
      setCheckout(result.data.checkout);
      setForm(result.data.checkout.draft);
      setDraftState("saved");
      setValidationResult(result.data.validation);
      setBanner(null);
      window.requestAnimationFrame(() => {
        validatedRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        validatedRef.current?.focus({ preventScroll: true });
      });
      return;
    }

    if (result.checkout) {
      setCheckout(result.checkout);
    }

    if (result.fields && Object.keys(result.fields).length > 0) {
      setServerErrors(result.fields);
      setBanner({
        kind: "error",
        title: "Please review your checkout details",
        message: result.message,
      });
      window.requestAnimationFrame(() => focusFirstInvalid(result.fields!));
      return;
    }

    if (result.code === "CHECKOUT_PRICE_UPDATED") {
      setBanner({
        kind: "notice",
        title: "Order summary updated",
        message: result.message,
      });
      window.requestAnimationFrame(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }

    if (result.code === "POLICY_VERSION_CHANGED") {
      setForm((prev) => ({ ...prev, policyAcknowledged: false }));
      setBanner({
        kind: "notice",
        title: "Website policies updated",
        message: result.message,
      });
      window.requestAnimationFrame(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }

    setBanner({
      kind: "error",
      title: "Unable to complete validation",
      message: result.message,
    });
    window.requestAnimationFrame(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  async function handleApplyCoupon() {
    if (!checkout || couponBusy) return;
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponError("Enter a coupon code.");
      return;
    }

    setCouponBusy(true);
    setCouponError(null);
    const res = await postCheckoutCouponRequest(source, trimmed);
    setCouponBusy(false);

    if (res.ok) {
      setCheckout((prev) =>
        prev
          ? {
              ...res.data.checkout,
              draft: { ...form, appliedCouponCode: res.data.checkout.draft.appliedCouponCode },
            }
          : res.data.checkout,
      );
      setForm((prev) => ({
        ...prev,
        appliedCouponCode: res.data.checkout.draft.appliedCouponCode,
      }));
      setCouponInput(res.data.checkout.draft.appliedCouponCode ?? trimmed);
      setValidationResult(null);
      return;
    }

    if (res.checkout) {
      setCheckout((prev) =>
        prev
          ? {
              ...res.checkout!,
              draft: { ...form, appliedCouponCode: res.checkout!.draft.appliedCouponCode },
            }
          : res.checkout!,
      );
    }
    setCouponError(res.message);
  }

  async function handleRemoveCoupon() {
    if (!checkout || couponBusy) return;
    setCouponBusy(true);
    setCouponError(null);
    const res = await postCheckoutCouponRequest(source, null);
    setCouponBusy(false);
    if (res.ok) {
      setCheckout((prev) =>
        prev
          ? {
              ...res.data.checkout,
              draft: { ...form, appliedCouponCode: null },
            }
          : res.data.checkout,
      );
      setForm((prev) => ({ ...prev, appliedCouponCode: null }));
      setCouponInput("");
      setCouponOpen(false);
      setValidationResult(null);
    } else {
      setCouponError(res.message);
    }
  }

  async function handlePrepareOrder() {
    if (!checkout || !checkout.readyForDetails || creatingOrder || submitting) return;

    setSubmitAttempted(true);
    setBanner(null);
    setServerErrors({});

    const currentClientErrors = validateClientFields(form, separateBilling);
    if (Object.keys(currentClientErrors).length > 0) {
      const count = Object.keys(currentClientErrors).length;
      setBanner({
        kind: "error",
        title: `Please complete ${count} required ${count === 1 ? "field" : "fields"}`,
        message: "Review the highlighted fields below and try again.",
      });
      window.requestAnimationFrame(() => focusFirstInvalid(currentClientErrors));
      return;
    }

    setCreatingOrder(true);
    const detailsPayload = buildDetailsPayload(source, form, separateBilling);

    // Flush unsaved draft state so place-of-supply quoteRevision reflects current form choices
    let activeQuoteRevision = checkout.commercial?.quoteRevision ?? checkout.summaryRevision;
    let activeCouponCode = checkout.commercial?.coupon.applied ? checkout.commercial.coupon.code : null;
    if (dirtySinceLoadRef.current) {
      const draftSync = await patchCheckoutDetailsRequest(detailsPayload);
      if (draftSync.ok) {
        dirtySinceLoadRef.current = false;
        setCheckout((prev) => (prev ? { ...draftSync.data.checkout, draft: form } : draftSync.data.checkout));
        if (draftSync.data.checkout.commercial) {
          activeQuoteRevision = draftSync.data.checkout.commercial.quoteRevision;
          activeCouponCode = draftSync.data.checkout.commercial.coupon.applied
            ? draftSync.data.checkout.commercial.coupon.code
            : null;
        }
      }
    }

    trackGaEvent("shippingPayment", "add_shipping_info", {
      currency: "INR",
      shipping_tier: "weight_based",
    });
    const idempotencyKey = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    const orderResult = await postCreateOrderRequest({
      ...detailsPayload,
      summaryRevision: checkout.summaryRevision,
      quoteRevision: activeQuoteRevision,
      couponCode: activeCouponCode,
      idempotencyKey,
    });
    setCreatingOrder(false);

    if (orderResult.ok) {
      dirtySinceLoadRef.current = false;
      router.push(`/checkout/orders/${encodeURIComponent(orderResult.data.order.orderReference)}`);
      return;
    }

    if (orderResult.fields && Object.keys(orderResult.fields).length > 0) {
      setServerErrors(orderResult.fields as CheckoutFieldErrors);
      setBanner({
        kind: "error",
        title: "Please review your checkout details",
        message: orderResult.message,
      });
      window.requestAnimationFrame(() => focusFirstInvalid(orderResult.fields as CheckoutFieldErrors));
      return;
    }

    if (orderResult.code === "COMMERCIAL_QUOTE_CHANGED" || orderResult.code === "POLICY_VERSION_CHANGED") {
      const refreshed = await fetchCheckoutRequest(source);
      if (refreshed.ok) {
        setCheckout((prev) => (prev ? { ...refreshed.data.checkout, draft: form } : refreshed.data.checkout));
      }
      if (orderResult.code === "POLICY_VERSION_CHANGED") {
        setForm((prev) => ({ ...prev, policyAcknowledged: false }));
      }
      setBanner({
        kind: "notice",
        title: orderResult.code === "POLICY_VERSION_CHANGED" ? "Website policies updated" : "Order summary updated",
        message: orderResult.message,
      });
      window.requestAnimationFrame(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }

    setBanner({
      kind: "error",
      title: "Unable to prepare unpaid test order",
      message: orderResult.message,
    });
    window.requestAnimationFrame(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  const summaryProps = {
    couponInput,
    onCouponInputChange: setCouponInput,
    couponOpen,
    onToggleCouponOpen: () => {
      setCouponError(null);
      setCouponOpen((open) => !open);
    },
    couponBusy,
    couponError,
    onApplyCoupon: () => void handleApplyCoupon(),
    onRemoveCoupon: () => void handleRemoveCoupon(),
  };

  const returnHref = checkout?.returnHref ?? (source === "buy-now" ? "/#products" : "/cart");
  const returnLabel = checkout?.returnLabel ?? (source === "buy-now" ? "Back to products" : "Back to cart");

  return (
    <div className="co-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>

      <header className="co-header">
        <Container className="co-header-row">
          <Link href="/" aria-label="RV Brothers Business Consortium home" className="co-logo-link">
            <Image
              src="/brand/rv-brothers-logo.png"
              alt=""
              width={961}
              height={215}
              sizes="(min-width: 70rem) 208px, 152px"
              priority
              className="co-logo-img"
            />
          </Link>
          <Link href={returnHref} className="co-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{returnLabel}</span>
          </Link>
        </Container>
      </header>

      <main id="main-content" className="co-main" tabIndex={-1}>
        <Container>
          <nav aria-label="Checkout progress" className="co-progress">
            <ol role="list">
              <li>
                <Link href={returnHref}>{source === "buy-now" ? "Product" : "Cart"}</Link>
              </li>
              <li>
                <ChevronRight size={13} aria-hidden="true" />
                <span aria-current="step">Checkout</span>
              </li>
              <li>
                <ChevronRight size={13} aria-hidden="true" />
                <span className="co-progress-upcoming" aria-disabled="true">
                  Confirmation (upcoming)
                </span>
              </li>
            </ol>
          </nav>

          <header className="co-intro">
            <p className="co-eyebrow">Complete your purchase</p>
            <h1 className="co-title">Checkout</h1>
            <div className="co-subtitle-row">
              <p className="co-subtitle">You’re just a few details away from placing your order.</p>
              {source === "buy-now" && (
                <span className="co-source-pill">
                  <Zap size={13} aria-hidden="true" />
                  Direct Buy Now — your regular cart stays unchanged
                </span>
              )}
            </div>
          </header>

          {loadStatus === "loading" && <CheckoutSkeleton />}

          {loadStatus === "error" && (
            <section className="co-state-panel" role="alert" aria-labelledby="co-outage-title">
              <span className="co-state-icon" aria-hidden="true">
                <AlertCircle size={24} strokeWidth={1.6} />
              </span>
              <h2 className="co-state-title" id="co-outage-title">We couldn’t load checkout.</h2>
              <p className="co-state-copy">
                Checkout service is temporarily unreachable. Your shopping selection has not been modified.
              </p>
              <div className="co-state-actions">
                <button
                  type="button"
                  className="co-primary-btn co-primary-btn--inline"
                  onClick={() => void handleRetryLoad()}
                  disabled={retrying}
                >
                  <RotateCw size={16} aria-hidden="true" />
                  {retrying ? "Retrying…" : "Try again"}
                </button>
                <Link href={returnHref} className="co-secondary-btn">
                  {returnLabel}
                </Link>
              </div>
            </section>
          )}

          {loadStatus === "ready" && checkout && !checkout.readyForDetails && (
            <div className={checkout.items.length > 0 ? "co-grid" : undefined}>
              <div className="co-form-col">
                <section className="co-state-panel" role="status" aria-labelledby="co-blocked-title">
                  <span className="co-state-icon" aria-hidden="true">
                    <ShoppingBag size={24} strokeWidth={1.5} />
                  </span>
                  <h2 className="co-state-title" id="co-blocked-title">
                    {checkout.blockingReason === "EMPTY_CART" && "Your shopping cart is empty."}
                    {checkout.blockingReason === "CART_SESSION_EXPIRED" && "Your cart session has expired."}
                    {checkout.blockingReason === "BUY_NOW_MISSING" && "No direct-purchase item selected."}
                    {checkout.blockingReason === "BUY_NOW_EXPIRED" && "Your Buy Now session has expired."}
                    {checkout.blockingReason === "ITEMS_REQUIRE_ATTENTION" && "Items require your attention before checkout."}
                  </h2>
                  <p className="co-state-copy">{checkout.blockingMessage}</p>
                  <div className="co-state-actions">
                    <Link href={checkout.returnHref} className="co-primary-btn co-primary-btn--inline">
                      {checkout.returnLabel}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                    {source === "buy-now" && (
                      <Link href="/cart" className="co-secondary-btn">
                        View shopping cart
                      </Link>
                    )}
                    {checkout.blockingReason === "ITEMS_REQUIRE_ATTENTION" && (
                      <button
                        type="button"
                        className="co-secondary-btn"
                        onClick={() => void handleRetryLoad()}
                        disabled={retrying}
                      >
                        <RotateCw size={15} aria-hidden="true" />
                        Refresh availability
                      </button>
                    )}
                  </div>
                </section>
              </div>

              {checkout.items.length > 0 && (
                <aside className="co-side-col" style={{ display: "grid" }} aria-labelledby="co-blocked-summary-title">
                  <div className="co-summary">
                    <div className="co-summary-head">
                      <div>
                        <p className="co-eyebrow">Your purchase</p>
                        <h2 className="co-summary-title" id="co-blocked-summary-title">Order summary</h2>
                      </div>
                      <span className="co-summary-qty">{itemsCountLabel(checkout.totalQuantity)}</span>
                    </div>
                    <OrderSummaryContent checkout={checkout} {...summaryProps} />
                  </div>
                </aside>
              )}
            </div>
          )}

          {loadStatus === "ready" && checkout && checkout.readyForDetails && (
            <>
              {/* Collapsible Mobile Order Summary */}
              <section className="co-mobile-summary" aria-label="Mobile order summary">
                <button
                  type="button"
                  className="co-mobile-summary-toggle"
                  aria-expanded={mobileSummaryOpen}
                  aria-controls="checkout-mobile-summary-panel"
                  onClick={() => setMobileSummaryOpen((open) => !open)}
                >
                  <span className="co-mobile-summary-lead">
                    <ShoppingBag size={18} aria-hidden="true" />
                    <span>{mobileSummaryOpen ? "Hide order summary" : "Show order summary"}</span>
                    <ChevronDown size={16} className="co-mobile-summary-chevron" aria-hidden="true" />
                  </span>
                  <span className="co-mobile-summary-amount">
                    {money(
                      checkout.commercial?.finalPayableAmount
                        ?? checkout.commercial?.discountedProductTotal
                        ?? checkout.productSubtotal,
                    )}
                  </span>
                </button>
                <div
                  id="checkout-mobile-summary-panel"
                  className="co-mobile-summary-body"
                  hidden={!mobileSummaryOpen}
                >
                  {mobileSummaryOpen && <OrderSummaryContent checkout={checkout} {...summaryProps} />}
                </div>
              </section>

              <div className="co-grid">
                <div className="co-form-col">
                  <form className="co-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
                    {checkout.hasPriceChanges && !banner && (
                      <div className="co-banner co-banner--notice" role="status">
                        <p className="co-banner-title">Updated product pricing</p>
                        <p style={{ margin: 0 }}>
                          One or more item prices changed since being added. The order summary reflects current validated pricing.
                        </p>
                      </div>
                    )}

                    {banner && (
                      <div
                        ref={bannerRef}
                        className={`co-banner co-banner--${banner.kind}`}
                        role={banner.kind === "error" ? "alert" : "status"}
                      >
                        <p className="co-banner-title">{banner.title}</p>
                        <p style={{ margin: 0 }}>{banner.message}</p>
                      </div>
                    )}

                    {/* 1. Contact information */}
                    <section className="co-section" aria-labelledby="co-sec-contact">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <User size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-contact">Contact information</h2>
                            <p className="co-section-desc">For order updates and delivery communication.</p>
                          </div>
                        </div>
                        <span className="co-guest-badge">No account creation required</span>
                      </div>

                      <div className="co-fields">
                        <div className="co-field">
                          <label className="co-label" htmlFor="co-contact-name">Full name</label>
                          <input
                            id="co-contact-name"
                            name="fullName"
                            type="text"
                            autoComplete="name"
                            maxLength={checkoutLimits.fullName}
                            className="co-input"
                            value={form.contact.fullName}
                            aria-invalid={Boolean(visibleErrors["contact.fullName"]) || undefined}
                            aria-describedby={visibleErrors["contact.fullName"] ? "co-err-contact-name" : undefined}
                            onBlur={() => markTouched("contact.fullName")}
                            onChange={(e) => {
                              markEdited("contact.fullName");
                              setForm((prev) => ({
                                ...prev,
                                contact: { ...prev.contact, fullName: e.target.value },
                              }));
                            }}
                          />
                          {visibleErrors["contact.fullName"] && (
                            <p className="co-error" id="co-err-contact-name">{visibleErrors["contact.fullName"]}</p>
                          )}
                        </div>

                        <div className="co-row-2">
                          <div className="co-field">
                            <label className="co-label" htmlFor="co-contact-email">Email address</label>
                            <input
                              id="co-contact-email"
                              name="email"
                              type="email"
                              inputMode="email"
                              autoComplete="email"
                              maxLength={checkoutLimits.email}
                              className="co-input"
                              value={form.contact.email}
                              aria-invalid={Boolean(visibleErrors["contact.email"]) || undefined}
                              aria-describedby={visibleErrors["contact.email"] ? "co-err-contact-email" : undefined}
                              onBlur={() => markTouched("contact.email")}
                              onChange={(e) => {
                                markEdited("contact.email");
                                setForm((prev) => ({
                                  ...prev,
                                  contact: { ...prev.contact, email: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["contact.email"] && (
                              <p className="co-error" id="co-err-contact-email">{visibleErrors["contact.email"]}</p>
                            )}
                          </div>

                          <div className="co-field">
                            <label className="co-label" htmlFor="co-contact-mobile">Mobile number</label>
                            <input
                              id="co-contact-mobile"
                              name="mobile"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              maxLength={checkoutLimits.mobileRaw}
                              placeholder="+91 98765 43210"
                              className="co-input"
                              value={form.contact.mobile}
                              aria-invalid={Boolean(visibleErrors["contact.mobile"]) || undefined}
                              aria-describedby={visibleErrors["contact.mobile"] ? "co-err-contact-mobile" : "co-hint-mobile"}
                              onBlur={(e) => {
                                markTouched("contact.mobile");
                                const normalized = normalizeIndianMobile(e.currentTarget.value);
                                if (normalized) {
                                  setForm((prev) => ({
                                    ...prev,
                                    contact: { ...prev.contact, mobile: normalized },
                                  }));
                                }
                              }}
                              onChange={(e) => {
                                markEdited("contact.mobile");
                                setForm((prev) => ({
                                  ...prev,
                                  contact: { ...prev.contact, mobile: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["contact.mobile"] ? (
                              <p className="co-error" id="co-err-contact-mobile">{visibleErrors["contact.mobile"]}</p>
                            ) : (
                              <p className="co-hint" id="co-hint-mobile">10-digit Indian mobile number (+91 supported).</p>
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 2. Delivery address */}
                    <section className="co-section" aria-labelledby="co-sec-delivery">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <MapPin size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-delivery">Delivery address</h2>
                            <p className="co-section-desc">Where should we deliver your order?</p>
                          </div>
                        </div>
                      </div>

                      <div className="co-fields">
                        <div className="co-field">
                          <label className="co-label" htmlFor="co-delivery-country">Country / Region</label>
                          <input
                            id="co-delivery-country"
                            type="text"
                            readOnly
                            value="India"
                            autoComplete="shipping country-name"
                            className="co-input"
                          />
                        </div>

                        <div className="co-field">
                          <label className="co-label" htmlFor="co-delivery-line1">
                            House, flat or building and street address
                          </label>
                          <input
                            id="co-delivery-line1"
                            name="deliveryAddressLine1"
                            type="text"
                            autoComplete="shipping address-line1"
                            maxLength={checkoutLimits.addressLine1}
                            className="co-input"
                            value={form.delivery.addressLine1}
                            aria-invalid={Boolean(visibleErrors["delivery.addressLine1"]) || undefined}
                            aria-describedby={visibleErrors["delivery.addressLine1"] ? "co-err-del-line1" : undefined}
                            onBlur={() => markTouched("delivery.addressLine1")}
                            onChange={(e) => {
                              markEdited("delivery.addressLine1");
                              setForm((prev) => ({
                                ...prev,
                                delivery: { ...prev.delivery, addressLine1: e.target.value },
                              }));
                            }}
                          />
                          {visibleErrors["delivery.addressLine1"] && (
                            <p className="co-error" id="co-err-del-line1">{visibleErrors["delivery.addressLine1"]}</p>
                          )}
                        </div>

                        <div className="co-row-2">
                          <div className="co-field">
                            <label className="co-label" htmlFor="co-delivery-locality">
                              <span>Locality / area</span>
                              <span className="co-optional">Optional</span>
                            </label>
                            <input
                              id="co-delivery-locality"
                              name="deliveryLocality"
                              type="text"
                              autoComplete="shipping address-line2"
                              maxLength={checkoutLimits.locality}
                              className="co-input"
                              value={form.delivery.locality}
                              aria-invalid={Boolean(visibleErrors["delivery.locality"]) || undefined}
                              onBlur={() => markTouched("delivery.locality")}
                              onChange={(e) => {
                                markEdited("delivery.locality");
                                setForm((prev) => ({
                                  ...prev,
                                  delivery: { ...prev.delivery, locality: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["delivery.locality"] && (
                              <p className="co-error">{visibleErrors["delivery.locality"]}</p>
                            )}
                          </div>

                          <div className="co-field">
                            <label className="co-label" htmlFor="co-delivery-landmark">
                              <span>Landmark</span>
                              <span className="co-optional">Optional</span>
                            </label>
                            <input
                              id="co-delivery-landmark"
                              name="deliveryLandmark"
                              type="text"
                              maxLength={checkoutLimits.landmark}
                              className="co-input"
                              value={form.delivery.landmark}
                              aria-invalid={Boolean(visibleErrors["delivery.landmark"]) || undefined}
                              onBlur={() => markTouched("delivery.landmark")}
                              onChange={(e) => {
                                markEdited("delivery.landmark");
                                setForm((prev) => ({
                                  ...prev,
                                  delivery: { ...prev.delivery, landmark: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["delivery.landmark"] && (
                              <p className="co-error">{visibleErrors["delivery.landmark"]}</p>
                            )}
                          </div>
                        </div>

                        <div className="co-row-pin-city">
                          <div className="co-field">
                            <label className="co-label" htmlFor="co-delivery-pin">PIN code</label>
                            <input
                              id="co-delivery-pin"
                              name="deliveryPostalCode"
                              type="text"
                              inputMode="numeric"
                              autoComplete="shipping postal-code"
                              maxLength={7}
                              placeholder="695002"
                              className="co-input"
                              value={form.delivery.postalCode}
                              aria-invalid={Boolean(visibleErrors["delivery.postalCode"]) || undefined}
                              aria-describedby={visibleErrors["delivery.postalCode"] ? "co-err-del-pin" : "co-hint-del-pin"}
                              onBlur={(e) => {
                                markTouched("delivery.postalCode");
                                const normalized = normalizeIndianPinCode(e.currentTarget.value);
                                if (normalized) {
                                  setForm((prev) => ({
                                    ...prev,
                                    delivery: { ...prev.delivery, postalCode: normalized },
                                  }));
                                }
                              }}
                              onChange={(e) => {
                                markEdited("delivery.postalCode");
                                setForm((prev) => ({
                                  ...prev,
                                  delivery: { ...prev.delivery, postalCode: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["delivery.postalCode"] ? (
                              <p className="co-error" id="co-err-del-pin">{visibleErrors["delivery.postalCode"]}</p>
                            ) : (
                              <p className="co-hint" id="co-hint-del-pin">
                                Format check only; delivery coverage is confirmed before dispatch.
                              </p>
                            )}
                          </div>

                          <div className="co-field">
                            <label className="co-label" htmlFor="co-delivery-city">City or town</label>
                            <input
                              id="co-delivery-city"
                              name="deliveryCity"
                              type="text"
                              autoComplete="shipping address-level2"
                              maxLength={checkoutLimits.city}
                              className="co-input"
                              value={form.delivery.city}
                              aria-invalid={Boolean(visibleErrors["delivery.city"]) || undefined}
                              aria-describedby={visibleErrors["delivery.city"] ? "co-err-del-city" : undefined}
                              onBlur={() => markTouched("delivery.city")}
                              onChange={(e) => {
                                markEdited("delivery.city");
                                setForm((prev) => ({
                                  ...prev,
                                  delivery: { ...prev.delivery, city: e.target.value },
                                }));
                              }}
                            />
                            {visibleErrors["delivery.city"] && (
                              <p className="co-error" id="co-err-del-city">{visibleErrors["delivery.city"]}</p>
                            )}
                          </div>
                        </div>

                        <div className="co-field">
                          <label className="co-label" htmlFor="co-delivery-state">State or Union Territory</label>
                          <select
                            id="co-delivery-state"
                            name="deliveryStateCode"
                            autoComplete="shipping address-level1"
                            className="co-select"
                            value={form.delivery.stateCode}
                            aria-invalid={Boolean(visibleErrors["delivery.stateCode"]) || undefined}
                            aria-describedby={visibleErrors["delivery.stateCode"] ? "co-err-del-state" : undefined}
                            onBlur={() => markTouched("delivery.stateCode")}
                            onChange={(e) => {
                              markEdited("delivery.stateCode");
                              setForm((prev) => ({
                                ...prev,
                                delivery: { ...prev.delivery, stateCode: e.target.value },
                              }));
                            }}
                          >
                            <option value="">Select state or Union Territory</option>
                            {indianStatesAndUts.map((region) => (
                              <option key={region.code} value={region.code}>
                                {region.name}
                              </option>
                            ))}
                          </select>
                          {visibleErrors["delivery.stateCode"] && (
                            <p className="co-error" id="co-err-del-state">{visibleErrors["delivery.stateCode"]}</p>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* 3. Billing information & Optional Business GST Invoice */}
                    <section className="co-section" aria-labelledby="co-sec-billing">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <Building2 size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-billing">Billing information</h2>
                            <p className="co-section-desc">Details for your purchase invoice.</p>
                          </div>
                        </div>
                      </div>

                      <label className="co-check-card" htmlFor="co-billing-same">
                        <input
                          id="co-billing-same"
                          type="checkbox"
                          className="co-checkbox"
                          checked={form.billing.sameAsDelivery}
                          aria-expanded={!form.billing.sameAsDelivery}
                          aria-controls="checkout-separate-billing"
                          onChange={(e) => {
                            markEdited();
                            const checked = e.target.checked;
                            setForm((prev) => ({
                              ...prev,
                              billing: {
                                ...prev.billing,
                                sameAsDelivery: checked,
                              },
                            }));
                          }}
                        />
                        <span className="co-check-copy">
                          <span className="co-check-title">Billing address is the same as delivery address</span>
                          <span className="co-check-sub">
                            Uncheck if your invoice requires a separate billing recipient or address.
                          </span>
                        </span>
                      </label>

                      <div
                        id="checkout-separate-billing"
                        className="co-expand-panel"
                        hidden={form.billing.sameAsDelivery}
                      >
                        {!form.billing.sameAsDelivery && (
                          <div className="co-fields">
                            <div className="co-field">
                              <label className="co-label" htmlFor="co-billing-name">Billing name</label>
                              <input
                                id="co-billing-name"
                                name="billingFullName"
                                type="text"
                                autoComplete="billing name"
                                maxLength={checkoutLimits.fullName}
                                className="co-input"
                                value={separateBilling.fullName}
                                aria-invalid={Boolean(visibleErrors["billing.fullName"]) || undefined}
                                aria-describedby={visibleErrors["billing.fullName"] ? "co-err-bill-name" : undefined}
                                onBlur={() => markTouched("billing.fullName")}
                                onChange={(e) => {
                                  markEdited("billing.fullName");
                                  setSeparateBilling((prev) => ({ ...prev, fullName: e.target.value }));
                                }}
                              />
                              {visibleErrors["billing.fullName"] && (
                                <p className="co-error" id="co-err-bill-name">{visibleErrors["billing.fullName"]}</p>
                              )}
                            </div>

                            <div className="co-field">
                              <label className="co-label" htmlFor="co-billing-country">Country / Region</label>
                              <input
                                id="co-billing-country"
                                type="text"
                                readOnly
                                value="India"
                                autoComplete="billing country-name"
                                className="co-input"
                              />
                            </div>

                            <div className="co-field">
                              <label className="co-label" htmlFor="co-billing-line1">
                                Billing house, building and street address
                              </label>
                              <input
                                id="co-billing-line1"
                                name="billingAddressLine1"
                                type="text"
                                autoComplete="billing address-line1"
                                maxLength={checkoutLimits.addressLine1}
                                className="co-input"
                                value={separateBilling.addressLine1}
                                aria-invalid={Boolean(visibleErrors["billing.addressLine1"]) || undefined}
                                aria-describedby={visibleErrors["billing.addressLine1"] ? "co-err-bill-line1" : undefined}
                                onBlur={() => markTouched("billing.addressLine1")}
                                onChange={(e) => {
                                  markEdited("billing.addressLine1");
                                  setSeparateBilling((prev) => ({ ...prev, addressLine1: e.target.value }));
                                }}
                              />
                              {visibleErrors["billing.addressLine1"] && (
                                <p className="co-error" id="co-err-bill-line1">{visibleErrors["billing.addressLine1"]}</p>
                              )}
                            </div>

                            <div className="co-row-2">
                              <div className="co-field">
                                <label className="co-label" htmlFor="co-billing-locality">
                                  <span>Locality / area</span>
                                  <span className="co-optional">Optional</span>
                                </label>
                                <input
                                  id="co-billing-locality"
                                  name="billingLocality"
                                  type="text"
                                  autoComplete="billing address-line2"
                                  maxLength={checkoutLimits.locality}
                                  className="co-input"
                                  value={separateBilling.locality}
                                  onBlur={() => markTouched("billing.locality")}
                                  onChange={(e) => {
                                    markEdited("billing.locality");
                                    setSeparateBilling((prev) => ({ ...prev, locality: e.target.value }));
                                  }}
                                />
                              </div>

                              <div className="co-field">
                                <label className="co-label" htmlFor="co-billing-landmark">
                                  <span>Landmark</span>
                                  <span className="co-optional">Optional</span>
                                </label>
                                <input
                                  id="co-billing-landmark"
                                  name="billingLandmark"
                                  type="text"
                                  maxLength={checkoutLimits.landmark}
                                  className="co-input"
                                  value={separateBilling.landmark}
                                  onBlur={() => markTouched("billing.landmark")}
                                  onChange={(e) => {
                                    markEdited("billing.landmark");
                                    setSeparateBilling((prev) => ({ ...prev, landmark: e.target.value }));
                                  }}
                                />
                              </div>
                            </div>

                            <div className="co-row-pin-city">
                              <div className="co-field">
                                <label className="co-label" htmlFor="co-billing-pin">PIN code</label>
                                <input
                                  id="co-billing-pin"
                                  name="billingPostalCode"
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="billing postal-code"
                                  maxLength={7}
                                  className="co-input"
                                  value={separateBilling.postalCode}
                                  aria-invalid={Boolean(visibleErrors["billing.postalCode"]) || undefined}
                                  aria-describedby={visibleErrors["billing.postalCode"] ? "co-err-bill-pin" : undefined}
                                  onBlur={(e) => {
                                    markTouched("billing.postalCode");
                                    const normalized = normalizeIndianPinCode(e.currentTarget.value);
                                    if (normalized) {
                                      setSeparateBilling((prev) => ({ ...prev, postalCode: normalized }));
                                    }
                                  }}
                                  onChange={(e) => {
                                    markEdited("billing.postalCode");
                                    setSeparateBilling((prev) => ({ ...prev, postalCode: e.target.value }));
                                  }}
                                />
                                {visibleErrors["billing.postalCode"] && (
                                  <p className="co-error" id="co-err-bill-pin">{visibleErrors["billing.postalCode"]}</p>
                                )}
                              </div>

                              <div className="co-field">
                                <label className="co-label" htmlFor="co-billing-city">City or town</label>
                                <input
                                  id="co-billing-city"
                                  name="billingCity"
                                  type="text"
                                  autoComplete="billing address-level2"
                                  maxLength={checkoutLimits.city}
                                  className="co-input"
                                  value={separateBilling.city}
                                  aria-invalid={Boolean(visibleErrors["billing.city"]) || undefined}
                                  aria-describedby={visibleErrors["billing.city"] ? "co-err-bill-city" : undefined}
                                  onBlur={() => markTouched("billing.city")}
                                  onChange={(e) => {
                                    markEdited("billing.city");
                                    setSeparateBilling((prev) => ({ ...prev, city: e.target.value }));
                                  }}
                                />
                                {visibleErrors["billing.city"] && (
                                  <p className="co-error" id="co-err-bill-city">{visibleErrors["billing.city"]}</p>
                                )}
                              </div>
                            </div>

                            <div className="co-field">
                              <label className="co-label" htmlFor="co-billing-state">State or Union Territory</label>
                              <select
                                id="co-billing-state"
                                name="billingStateCode"
                                autoComplete="billing address-level1"
                                className="co-select"
                                value={separateBilling.stateCode}
                                aria-invalid={Boolean(visibleErrors["billing.stateCode"]) || undefined}
                                aria-describedby={visibleErrors["billing.stateCode"] ? "co-err-bill-state" : undefined}
                                onBlur={() => markTouched("billing.stateCode")}
                                onChange={(e) => {
                                  markEdited("billing.stateCode");
                                  setSeparateBilling((prev) => ({ ...prev, stateCode: e.target.value }));
                                }}
                              >
                                <option value="">Select state or Union Territory</option>
                                {indianStatesAndUts.map((region) => (
                                  <option key={region.code} value={region.code}>
                                    {region.name}
                                  </option>
                                ))}
                              </select>
                              {visibleErrors["billing.stateCode"] && (
                                <p className="co-error" id="co-err-bill-state">{visibleErrors["billing.stateCode"]}</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="co-gst-block">
                        <label className="co-check-card" htmlFor="co-gst-toggle">
                          <input
                            id="co-gst-toggle"
                            type="checkbox"
                            className="co-checkbox"
                            checked={form.gst.requested}
                            aria-expanded={form.gst.requested}
                            aria-controls="checkout-gst-fields"
                            onChange={(e) => {
                              markEdited();
                              const requested = e.target.checked;
                              setForm((prev) => ({
                                ...prev,
                                gst: { ...prev.gst, requested },
                              }));
                            }}
                          />
                          <span className="co-check-copy">
                            <span className="co-check-title">I require a business GST invoice</span>
                            <span className="co-check-sub">
                              Optional — add your registered business name and 15-character GSTIN for future tax invoicing.
                            </span>
                          </span>
                        </label>

                        <div id="checkout-gst-fields" className="co-expand-panel" hidden={!form.gst.requested}>
                          {form.gst.requested && (
                            <div className="co-row-2">
                              <div className="co-field">
                                <label className="co-label" htmlFor="co-gst-business">Registered business name</label>
                                <input
                                  id="co-gst-business"
                                  name="businessLegalName"
                                  type="text"
                                  autoComplete="organization"
                                  maxLength={checkoutLimits.businessLegalName}
                                  className="co-input"
                                  value={form.gst.businessLegalName}
                                  aria-invalid={Boolean(visibleErrors["gst.businessLegalName"]) || undefined}
                                  aria-describedby={visibleErrors["gst.businessLegalName"] ? "co-err-gst-biz" : undefined}
                                  onBlur={() => markTouched("gst.businessLegalName")}
                                  onChange={(e) => {
                                    markEdited("gst.businessLegalName");
                                    setForm((prev) => ({
                                      ...prev,
                                      gst: { ...prev.gst, businessLegalName: e.target.value },
                                    }));
                                  }}
                                />
                                {visibleErrors["gst.businessLegalName"] && (
                                  <p className="co-error" id="co-err-gst-biz">{visibleErrors["gst.businessLegalName"]}</p>
                                )}
                              </div>

                              <div className="co-field">
                                <label className="co-label" htmlFor="co-gst-gstin">GSTIN</label>
                                <input
                                  id="co-gst-gstin"
                                  name="gstin"
                                  type="text"
                                  maxLength={checkoutLimits.gstin}
                                  placeholder="32AAAAA0000A1Z5"
                                  className="co-input co-input--uppercase"
                                  value={form.gst.gstin}
                                  aria-invalid={Boolean(visibleErrors["gst.gstin"]) || undefined}
                                  aria-describedby={visibleErrors["gst.gstin"] ? "co-err-gst-gstin" : "co-hint-gst"}
                                  onBlur={(e) => {
                                    markTouched("gst.gstin");
                                    const normalized = normalizeGstin(e.currentTarget.value);
                                    setForm((prev) => ({
                                      ...prev,
                                      gst: { ...prev.gst, gstin: normalized },
                                    }));
                                  }}
                                  onChange={(e) => {
                                    markEdited("gst.gstin");
                                    setForm((prev) => ({
                                      ...prev,
                                      gst: { ...prev.gst, gstin: e.target.value.toUpperCase() },
                                    }));
                                  }}
                                />
                                {visibleErrors["gst.gstin"] ? (
                                  <p className="co-error" id="co-err-gst-gstin">{visibleErrors["gst.gstin"]}</p>
                                ) : (
                                  <p className="co-hint" id="co-hint-gst">
                                    Structure and check digit are validated locally; live GST portal verification is not performed here.
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* 4. Delivery method */}
                    <section className="co-section" aria-labelledby="co-sec-shipping">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <Truck size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-shipping">Delivery &amp; weight-based shipping</h2>
                            <p className="co-section-desc">
                              Calculated exclusively from combined SKU shipment weights across active slabs.
                            </p>
                          </div>
                        </div>
                      </div>

                      {checkout.commercial?.shipping && (
                        <div
                          className={`co-shipping-calc${checkout.commercial.shipping.ok ? "" : " co-shipping-calc--error"}`}
                        >
                          <div className="co-shipping-calc-row">
                            <span className="co-shipping-calc-title">
                              <Scale size={15} aria-hidden="true" />
                              Total shipment weight: {checkout.commercial.shipping.totalWeightGrams} g
                            </span>
                            <span className="co-shipping-calc-price">
                              {checkout.commercial.shipping.ok && checkout.commercial.shipping.chargeInr
                                ? money(checkout.commercial.shipping.chargeInr)
                                : "Blocked"}
                            </span>
                          </div>
                          {checkout.commercial.shipping.ok && checkout.commercial.shipping.matchedSlab ? (
                            <p className="co-shipping-calc-meta">
                              Matched weight slab: {checkout.commercial.shipping.matchedSlab.minWeightGrams}–
                              {checkout.commercial.shipping.matchedSlab.maxWeightGrams} g. Shipping does not vary by city, state, PIN code, distance, or courier zone; PIN-code serviceability remains an independent check.
                            </p>
                          ) : (
                            <p className="co-shipping-calc-meta" role="alert">
                              {checkout.commercial.shipping.errorMessage}
                            </p>
                          )}
                        </div>
                      )}

                      {checkout.deliveryMethods.map((method) => (
                        <div key={method.key} className="co-method-box">
                          <div className="co-method-top">
                            <span className="co-method-name">{method.label}</span>
                            <span className="co-pending-pill">Pending configuration</span>
                          </div>
                          <p className="co-method-desc">{method.description}</p>
                        </div>
                      ))}
                    </section>

                    {/* 5. Payment */}
                    <section className="co-section" aria-labelledby="co-sec-payment">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <CreditCard size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-payment">Payment</h2>
                            <p className="co-section-desc">Payment gateway integration status.</p>
                          </div>
                        </div>
                      </div>

                      <div className="co-method-box">
                        <div className="co-method-top">
                          <span className="co-method-name">{checkout.payment.heading}</span>
                          <span className="co-pending-pill">
                            {checkout.payment.status === "configured" ? "Configured" : "Planned integration"}
                          </span>
                        </div>
                        <p className="co-method-desc">{checkout.payment.description}</p>
                      </div>

                      {paymentTrust.enabled && (
                        <div className="co-payment-trust-wrap">
                          <PaymentTrustStrip config={paymentTrust} />
                        </div>
                      )}
                    </section>

                    {/* 6. Policy acknowledgement & Primary Validation Action */}
                    <section className="co-section" aria-labelledby="co-sec-confirm">
                      <div className="co-section-head">
                        <div className="co-section-title-wrap">
                          <span className="co-section-icon" aria-hidden="true">
                            <ShieldCheck size={17} strokeWidth={1.75} />
                          </span>
                          <div>
                            <h2 className="co-section-title" id="co-sec-confirm">Review &amp; acknowledgement</h2>
                            <p className="co-section-desc">Confirm your details and policy acknowledgement.</p>
                          </div>
                        </div>
                      </div>

                      <div className="co-policy-box">
                        <label className="co-policy-label" htmlFor="co-policy-ack">
                          <input
                            id="co-policy-ack"
                            name="policyAcknowledged"
                            type="checkbox"
                            className="co-checkbox"
                            checked={form.policyAcknowledged}
                            aria-invalid={Boolean(visibleErrors.policyAcknowledged) || undefined}
                            aria-describedby={visibleErrors.policyAcknowledged ? "co-err-policy" : undefined}
                            onBlur={() => markTouched("policyAcknowledged")}
                            onChange={(e) => {
                              markEdited("policyAcknowledged");
                              setForm((prev) => ({ ...prev, policyAcknowledged: e.target.checked }));
                            }}
                          />
                          <span>
                            I agree to the{" "}
                            <Link href={checkout.policies.termsHref}>Terms and Conditions</Link>, acknowledge the{" "}
                            <Link href={checkout.policies.privacyHref}>Privacy Policy</Link>, and accept the{" "}
                            <Link href={checkout.policies.shippingHref}>Shipping Policy</Link> and{" "}
                            <Link href={checkout.policies.refundHref}>Cancellation, Returns &amp; Refund Policy</Link>.
                          </span>
                        </label>

                        {visibleErrors.policyAcknowledged && (
                          <p className="co-error" id="co-err-policy">{visibleErrors.policyAcknowledged}</p>
                        )}

                        <label
                          className="co-policy-label"
                          htmlFor="co-marketing-optin"
                          style={{ marginTop: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--rv-border)" }}
                        >
                          <input
                            id="co-marketing-optin"
                            name="marketingConsentOptIn"
                            type="checkbox"
                            className="co-checkbox"
                            checked={Boolean(form.marketingConsentOptIn)}
                            onChange={(e) => {
                              markEdited("policyAcknowledged");
                              setForm((prev) => ({ ...prev, marketingConsentOptIn: e.target.checked }));
                            }}
                          />
                          <span>
                            {checkout.marketingConsent?.wordingText
                              ?? "I would like to receive optional updates about new products and consortium announcements from RV Brothers. (Optional — not required to place an order)"}
                          </span>
                        </label>

                        {checkout.policies.policiesPendingFinalApproval && (
                          <p className="co-policy-preview-note">
                            Draft policy notice: Website Terms, Privacy, Shipping, and Return policies are currently draft previews pending final owner and legal review.
                          </p>
                        )}

                        <div className="co-actions-block">
                          {checkout.orderPreparationEnabled ? (
                            <>
                              <button
                                type="button"
                                className="co-primary-btn"
                                disabled={submitting || creatingOrder || !checkout.commercial?.commercialReady}
                                onClick={() => void handlePrepareOrder()}
                              >
                                <ShieldCheck size={18} aria-hidden="true" />
                                <span>
                                  {creatingOrder
                                    ? "Preparing unpaid test order…"
                                    : "Prepare unpaid test order"}
                                </span>
                              </button>
                              {!checkout.commercial?.commercialReady && checkout.commercial && (
                                <p className="co-draft-status" role="status">
                                  Order preparation is blocked until shipping and tax configuration are complete.
                                </p>
                              )}
                            </>
                          ) : (
                            <button type="submit" className="co-primary-btn" disabled={submitting}>
                              <ShieldCheck size={18} aria-hidden="true" />
                              <span>{submitting ? "Validating checkout details…" : "Validate checkout details"}</span>
                            </button>
                          )}

                          <div className="co-draft-row">
                            <p className="co-draft-status" aria-live="polite">
                              {draftState === "saving" && "Saving draft in this session…"}
                              {draftState === "saved" && "Draft saved server-side for 24 hours in this guest session."}
                              {draftState === "failed" && "Draft auto-save paused — your entered fields remain on screen."}
                              {draftState === "idle" && "Entered details are kept privately in your guest session (24-hour retention)."}
                            </p>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                              {checkout.orderPreparationEnabled && (
                                <button
                                  type="submit"
                                  className="co-secondary-btn"
                                  disabled={submitting || creatingOrder}
                                >
                                  {submitting ? "Validating…" : "Validate details"}
                                </button>
                              )}
                              <button
                                type="button"
                                className="co-secondary-btn"
                                disabled={submitting || creatingOrder || draftState === "saving"}
                                onClick={() => void handleSaveDraftManual()}
                              >
                                Save draft
                              </button>
                            </div>
                          </div>
                        </div>

                        {validationResult && (
                          <div
                            ref={validatedRef}
                            className="co-validated-card"
                            role="status"
                            tabIndex={-1}
                            aria-labelledby="co-validated-heading"
                          >
                            <div className="co-validated-head">
                              <span className="co-validated-icon" aria-hidden="true">
                                <Check size={15} strokeWidth={2.75} />
                              </span>
                              <h3 className="co-validated-title" id="co-validated-heading">
                                Checkout details validated and ready
                              </h3>
                            </div>
                            <p className="co-validated-copy">{validationResult.notice}</p>
                            <ul className="co-validated-points">
                              <li><strong>No order created:</strong> No order record, order reference, or tax invoice has been generated.</li>
                              <li><strong>No payment collected:</strong> No charge has been initiated and no stock has been reserved or deducted.</li>
                              <li><strong>Next phases:</strong> Order creation (Phase 5D) and live Razorpay payment &amp; shipping integration (Phase 10) will consume this validated checkout state once commercial policies are finalised.</li>
                            </ul>
                          </div>
                        )}
                      </div>
                    </section>
                  </form>
                </div>

                {/* Desktop Sticky Muted Sage Order Summary */}
                <aside className="co-side-col" aria-labelledby="co-desktop-summary-title">
                  <section className="co-summary">
                    <div className="co-summary-head">
                      <div>
                        <p className="co-eyebrow">Your purchase</p>
                        <h2 className="co-summary-title" id="co-desktop-summary-title">Order summary</h2>
                      </div>
                      <span className="co-summary-qty">{itemsCountLabel(checkout.totalQuantity)}</span>
                    </div>
                    <OrderSummaryContent checkout={checkout} {...summaryProps} />
                  </section>

                  <div className="co-assist">
                    <span className="co-assist-icon" aria-hidden="true">
                      <Headset size={19} strokeWidth={1.55} />
                    </span>
                    <div>
                      <h2 className="co-assist-title">Need assistance?</h2>
                      <p className="co-assist-copy">We’re here to help with product or order queries.</p>
                      <Link href="/contact" className="co-assist-link">
                        Contact us <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          )}
        </Container>
      </main>

      <footer className="co-footer">
        <Container className="co-footer-row">
          <span>© 2026 RV Brothers Business Consortium</span>
          <ul className="co-footer-links" role="list">
            <li><Link href="/terms-and-conditions">Terms &amp; Conditions</Link></li>
            <li><Link href="/privacy-policy">Privacy Policy</Link></li>
            <li><Link href="/shipping-policy">Shipping Policy</Link></li>
            <li><Link href="/return-refund-policy">Return &amp; Refund Policy</Link></li>
            <li><Link href="/contact">Contact Support</Link></li>
          </ul>
        </Container>
      </footer>
    </div>
  );
}
