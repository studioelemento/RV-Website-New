import "server-only";
import { createHash } from "node:crypto";
import type { PublicCart, PublicCartItem } from "@shared/cart";
import type { PublicCommercialQuote } from "@shared/orders";
import {
  marketingConsentWordingText,
  marketingConsentWordingVersion,
  type CheckoutMarketingConsentState,
  type CheckoutPolicyVersions,
} from "@shared/policies";
import {
  checkoutPrivacyPolicyVersion,
  checkoutTermsVersion,
  emptyCheckoutDraft,
  type CheckoutBlockingReason,
  type CheckoutDeliveryMethodOption,
  type CheckoutPaymentSectionConfig,
  type CheckoutPolicyConfig,
  type CheckoutSourceMode,
  type PublicCheckoutDraft,
  type PublicCheckoutState,
} from "@shared/checkout";
import { Prisma } from "@/generated/prisma/client";
import { type LoadedCartVariant } from "@/db/cart";
import type { LoadedCheckoutDraft, LoadedCheckoutIntent } from "@/db/checkout";
import { withAvailableStock } from "@/db/inventory";
import { orderBackendEnabled } from "@/http/orders";
import { catalogueAvailability, isPurchasable, maxOrderQuantity } from "@/services/catalogue/inventory";
import { catalogueMedia } from "@/services/catalogue/media";
import { cataloguePrice, priceText } from "@/services/catalogue/pricing";
import type { QuoteLineSource } from "@/services/commercial/quote";

export function isPreviewFixtureVariant(variant: { product: { slug: string; brand: { slug: string } } }): boolean {
  return (
    variant.product.brand.slug === "preview-fixture-catalogue"
    || variant.product.slug.startsWith("preview-fixture-")
  );
}

export function variantAndQtyToQuoteLine(
  variant: LoadedCartVariant,
  quantity: number,
  itemDto: PublicCartItem,
): QuoteLineSource {
  const variationSummary = variant.selections
    .map(({ value }) => `${value.attribute.name}: ${value.label}`)
    .join(" · ") || null;
  return {
    variantId: variant.id,
    productId: variant.product.id,
    categoryIds: variant.product.categories.map((c) => c.categoryId),
    sku: variant.sku,
    productSlug: variant.product.slug,
    productName: variant.product.name,
    brandName: variant.product.brand.isActive ? variant.product.brand.name : null,
    variationSummary,
    packageInformation: variant.product.packageInformation,
    quantity,
    hsnCode: variant.product.hsnCode,
    gstRate: variant.product.gstRate,
    regularPrice: variant.regularPrice,
    salePrice: variant.salePrice,
    saleStartsAt: variant.saleStartsAt,
    saleEndsAt: variant.saleEndsAt,
    weightGrams: variant.weightGrams,
    isPreviewFixture: isPreviewFixtureVariant(variant),
    purchasable: itemDto.purchasable,
    requiresAttention: itemDto.requiresAttention,
  };
}

function computeSummaryRevision(source: CheckoutSourceMode, items: PublicCartItem[]): string {
  const canonical = [
    source,
    ...items.map((item) =>
      [
        item.sku,
        String(item.quantity),
        item.unitPrice ?? "null",
        item.regularPrice ?? "null",
        item.purchasable ? "1" : "0",
        item.requiresAttention ? "1" : "0",
      ].join(":"),
    ),
  ].join("|");
  return createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}

function calculateIncludedSavings(items: PublicCartItem[]): string | null {
  let totalSavings = new Prisma.Decimal(0);
  for (const item of items) {
    if (item.requiresAttention || !item.purchasable || !item.onSale || !item.regularPrice || !item.unitPrice) {
      continue;
    }
    const regular = new Prisma.Decimal(item.regularPrice);
    const effective = new Prisma.Decimal(item.unitPrice);
    if (regular.comparedTo(effective) > 0) {
      totalSavings = totalSavings.add(regular.sub(effective).mul(item.quantity));
    }
  }
  return totalSavings.comparedTo(0) > 0 ? totalSavings.toFixed(2) : null;
}

function buildDeliveryMethods(): CheckoutDeliveryMethodOption[] {
  return [
    {
      key: "standard_pending",
      label: "Standard delivery",
      status: "pending_configuration",
      description: "Shipping options and charges will be confirmed once delivery configuration is available.",
    },
  ];
}

function buildPaymentSectionConfig(): CheckoutPaymentSectionConfig {
  const verified = process.env.RAZORPAY_INTEGRATION_VERIFIED === "true";
  return {
    status: verified ? "configured" : "pending_integration",
    gateway: "razorpay",
    heading: "Online payment (Razorpay)",
    description: verified
      ? "Secure online payment via Razorpay will be processed at order confirmation."
      : "Planned online payment gateway (Razorpay). Live payment collection and order creation remain disabled during checkout preview.",
    cashOnDeliveryAvailable: false,
  };
}

function buildPolicyConfig(versions?: CheckoutPolicyVersions): CheckoutPolicyConfig {
  return {
    termsHref: "/terms-and-conditions",
    privacyHref: "/privacy-policy",
    shippingHref: "/shipping-policy",
    refundHref: "/return-refund-policy",
    termsVersion: versions?.termsVersion ?? checkoutTermsVersion,
    privacyPolicyVersion: versions?.privacyPolicyVersion ?? checkoutPrivacyPolicyVersion,
    shippingPolicyVersion: versions?.shippingPolicyVersion ?? "preview-draft-v1",
    returnRefundPolicyVersion: versions?.returnRefundPolicyVersion ?? "preview-draft-v1",
    policiesPendingFinalApproval: process.env.POLICIES_OWNER_APPROVED !== "true",
  };
}

function buildMarketingConsentState(record: LoadedCheckoutDraft | null): CheckoutMarketingConsentState {
  return {
    optIn: Boolean(record?.marketingConsentOptIn),
    wordingVersion: record?.marketingConsentVersion ?? marketingConsentWordingVersion,
    wordingText: marketingConsentWordingText,
    consentedAt: record?.marketingConsentAt ? record.marketingConsentAt.toISOString() : null,
  };
}

export function mapCheckoutDraftDto(record: LoadedCheckoutDraft | null, now: Date): PublicCheckoutDraft {
  if (!record || record.status === "EXPIRED" || record.status === "CONVERTED" || record.expiresAt <= now) {
    return emptyCheckoutDraft();
  }

  const sameAsDelivery = record.billingSameAsDelivery;
  return {
    contact: {
      fullName: record.fullName ?? "",
      email: record.email ?? "",
      mobile: record.mobile ?? "",
    },
    delivery: {
      country: "IN",
      addressLine1: record.deliveryAddressLine1 ?? "",
      locality: record.deliveryLocality ?? "",
      landmark: record.deliveryLandmark ?? "",
      postalCode: record.deliveryPostalCode ?? "",
      city: record.deliveryCity ?? "",
      stateCode: record.deliveryStateCode ?? "",
    },
    billing: sameAsDelivery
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
          fullName: record.billingFullName ?? "",
          country: "IN",
          addressLine1: record.billingAddressLine1 ?? "",
          locality: record.billingLocality ?? "",
          landmark: record.billingLandmark ?? "",
          postalCode: record.billingPostalCode ?? "",
          city: record.billingCity ?? "",
          stateCode: record.billingStateCode ?? "",
        },
    gst: record.gstInvoiceRequested
      ? {
          requested: true,
          businessLegalName: record.businessLegalName ?? "",
          gstin: record.gstin ?? "",
        }
      : {
          requested: false,
          businessLegalName: "",
          gstin: "",
        },
    policyAcknowledged: Boolean(record.termsAndPrivacyAcknowledgedAt),
    marketingConsentOptIn: Boolean(record.marketingConsentOptIn),
    appliedCouponCode: record.appliedCouponCode ?? null,
    updatedAt: record.updatedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    validatedAt: record.validatedAt ? record.validatedAt.toISOString() : null,
  };
}

export function mapDirectPurchaseToCartItem(
  intent: LoadedCheckoutIntent,
  now: Date,
  reservedMap: Map<string, number> = new Map(),
): PublicCartItem {
  const variant = withAvailableStock(intent.variant, reservedMap);
  const { product } = intent.variant;
  const media = catalogueMedia(variant.image) ?? catalogueMedia(product.images[0]);
  const attributes = variant.selections.map(({ value }) => ({
    key: value.attribute.key,
    name: value.attribute.name,
    value: value.key,
    label: value.label,
  }));

  const publicProductOk = product.publication === "PUBLISHED" && product.visibility === "VISIBLE" && variant.isActive;
  const offer = cataloguePrice(variant, now);
  const availability = catalogueAvailability(variant);
  const variantPurchasable = publicProductOk && isPurchasable(product, variant, offer.effective);
  const allowedMax = publicProductOk ? maxOrderQuantity(product, variant, offer.effective) : 0;

  const unitDecimal = publicProductOk ? offer.effective : null;
  const lineDecimal = unitDecimal ? unitDecimal.mul(intent.quantity) : null;

  const priceChanged = Boolean(
    unitDecimal
    && intent.observedUnitPrice
    && unitDecimal.comparedTo(intent.observedUnitPrice) !== 0,
  );

  let requiresAttention = false;
  let notice: string | null = null;

  if (!publicProductOk || !variantPurchasable) {
    requiresAttention = true;
    notice = availability === "OUT_OF_STOCK"
      ? "This item is currently out of stock."
      : "This item is currently unavailable for online purchase.";
  } else if (intent.quantity > allowedMax) {
    requiresAttention = true;
    notice = allowedMax === 0
      ? "This item is currently unavailable."
      : `Only ${allowedMax} available right now. Return to the product page to adjust quantity.`;
  } else if (priceChanged && intent.observedUnitPrice && unitDecimal) {
    notice = `Unit price updated from ₹${intent.observedUnitPrice.toFixed(2)} to ₹${unitDecimal.toFixed(2)}.`;
  }

  return {
    itemId: intent.id,
    sku: variant.sku,
    productSlug: product.slug,
    productName: product.name,
    brandName: product.brand.isActive ? product.brand.name : null,
    packageInformation: product.packageInformation,
    image: media,
    attributes,
    quantity: intent.quantity,
    maxOrderQuantity: allowedMax,
    availability,
    purchasable: variantPurchasable && intent.quantity <= allowedMax,
    unitPrice: priceText(unitDecimal),
    regularPrice: offer.onSale ? priceText(offer.regular) : null,
    onSale: Boolean(publicProductOk && offer.onSale),
    lineSubtotal: priceText(lineDecimal),
    observedUnitPrice: priceText(intent.observedUnitPrice),
    priceChanged,
    requiresAttention,
    notice,
  };
}

export function buildBlockedCheckoutState(params: {
  source: CheckoutSourceMode;
  reason: CheckoutBlockingReason;
  message: string;
  returnHref: string;
  returnLabel: string;
  items?: PublicCartItem[];
  productSubtotal?: string;
  commercial?: PublicCommercialQuote | null;
}): PublicCheckoutState {
  const items = params.items ?? [];
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const includedQuantity = items.reduce(
    (sum, item) => (item.purchasable && !item.requiresAttention ? sum + item.quantity : sum),
    0,
  );
  return {
    source: params.source,
    readyForDetails: false,
    blockingReason: params.reason,
    blockingMessage: params.message,
    returnHref: params.returnHref,
    returnLabel: params.returnLabel,
    items,
    totalQuantity,
    includedQuantity,
    lineCount: items.length,
    productSubtotal: params.productSubtotal ?? "0.00",
    includedSavings: calculateIncludedSavings(items),
    currency: "INR",
    hasUnavailableItems: items.some((item) => item.requiresAttention || !item.purchasable),
    hasPriceChanges: items.some((item) => item.priceChanged),
    summaryRevision: computeSummaryRevision(params.source, items),
    commercial: params.commercial ?? null,
    orderPreparationEnabled: orderBackendEnabled(),
    draft: emptyCheckoutDraft(),
    deliveryMethods: buildDeliveryMethods(),
    payment: buildPaymentSectionConfig(),
    policies: buildPolicyConfig(),
    validationReady: false,
    validatedAt: null,
  };
}

export function buildActiveCheckoutState(params: {
  source: CheckoutSourceMode;
  items: PublicCartItem[];
  productSubtotal: string;
  returnHref: string;
  returnLabel: string;
  draftRecord: LoadedCheckoutDraft | null;
  commercial: PublicCommercialQuote | null;
  policyVersions?: CheckoutPolicyVersions;
  now: Date;
}): PublicCheckoutState {
  const { source, items, productSubtotal, returnHref, returnLabel, draftRecord, commercial, policyVersions, now } = params;
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const includedQuantity = items.reduce(
    (sum, item) => (item.purchasable && !item.requiresAttention ? sum + item.quantity : sum),
    0,
  );
  const hasUnavailableItems = items.some((item) => item.requiresAttention || !item.purchasable);
  const hasPriceChanges = items.some((item) => item.priceChanged);

  if (items.length === 0) {
    return buildBlockedCheckoutState({
      source,
      reason: source === "cart" ? "EMPTY_CART" : "BUY_NOW_MISSING",
      message: source === "cart"
        ? "Your shopping cart is currently empty. Add products before proceeding to checkout."
        : "No direct-purchase product is currently selected.",
      returnHref,
      returnLabel,
    });
  }

  if (hasUnavailableItems || includedQuantity === 0) {
    return {
      ...buildBlockedCheckoutState({
        source,
        reason: "ITEMS_REQUIRE_ATTENTION",
        message: source === "cart"
          ? "One or more items in your shopping cart are currently unavailable or exceed available stock. Please update your cart before continuing."
          : "This selected item is no longer available in the requested quantity. Return to the product page to review availability.",
        returnHref,
        returnLabel,
        items,
        productSubtotal,
        commercial,
      }),
      draft: mapCheckoutDraftDto(draftRecord, now),
    };
  }

  const draft = mapCheckoutDraftDto(draftRecord, now);
  const subtotalMatchesValidated = Boolean(
    draftRecord
    && draftRecord.status === "VALIDATED"
    && draftRecord.expiresAt > now
    && draftRecord.validatedSubtotal
    && draftRecord.validatedSubtotal.toFixed(2) === productSubtotal,
  );

  return {
    source,
    readyForDetails: true,
    blockingReason: null,
    blockingMessage: null,
    returnHref,
    returnLabel,
    items,
    totalQuantity,
    includedQuantity,
    lineCount: items.length,
    productSubtotal,
    includedSavings: calculateIncludedSavings(items),
    currency: "INR",
    hasUnavailableItems: false,
    hasPriceChanges,
    summaryRevision: computeSummaryRevision(source, items),
    commercial,
    orderPreparationEnabled: orderBackendEnabled(),
    draft,
    marketingConsent: buildMarketingConsentState(draftRecord),
    deliveryMethods: buildDeliveryMethods(),
    payment: buildPaymentSectionConfig(),
    policies: buildPolicyConfig(policyVersions),
    validationReady: subtotalMatchesValidated,
    validatedAt: subtotalMatchesValidated && draftRecord?.validatedAt ? draftRecord.validatedAt.toISOString() : null,
  };
}

export function buildCartCheckoutState(
  mappedCart: PublicCart,
  draftRecord: LoadedCheckoutDraft | null,
  commercial: PublicCommercialQuote | null,
  now: Date,
  policyVersions?: CheckoutPolicyVersions,
): PublicCheckoutState {
  return buildActiveCheckoutState({
    source: "cart",
    items: mappedCart.items,
    productSubtotal: mappedCart.productSubtotal,
    returnHref: "/cart",
    returnLabel: "Return to shopping cart",
    draftRecord,
    commercial,
    policyVersions,
    now,
  });
}
