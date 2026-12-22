import "server-only";
import { randomBytes } from "node:crypto";
import { findIndianRegion, normalizeIndianMobile } from "@shared/checkout";
import {
  marketingConsentWordingText,
  marketingConsentWordingVersion,
} from "@shared/policies";
import {
  defaultReservationLifetimeMinutes,
  type PublicOrderAddressSnapshot,
  type PublicOrderDetail,
} from "@shared/orders";
import { Prisma } from "@/generated/prisma/client";
import { lockCartRow, withCartTx, type CartDb } from "@/db/cart";
import {
  findCheckoutCartById,
  findCheckoutCartByTokenHash,
  findCheckoutIntentById,
  findCheckoutIntentByTokenHash,
  lockDirectPurchaseRow,
  scrubExpiredCheckoutDraftData,
} from "@/db/checkout";
import { getPrisma } from "@/db/client";
import { getActiveReservedQuantityMap, withAvailableStock } from "@/db/inventory";
import {
  findOrderByIdempotencyKey,
  findOrderByReference,
  lockOrderRow,
  lockVariantRowsInOrder,
  type LoadedOrder,
} from "@/db/orders";
import { generateSessionToken, hashSessionToken } from "@/security/cart-session";
import { catalogueAvailability, isPurchasable } from "@/services/catalogue/inventory";
import { cataloguePrice } from "@/services/catalogue/pricing";
import { mapPublicCart } from "@/services/cart/cart-response";
import {
  isPreviewFixtureVariant,
  mapDirectPurchaseToCartItem,
  variantAndQtyToQuoteLine,
} from "@/services/checkout/checkout-response";
import type { CheckoutSessionTokens } from "@/services/checkout/checkout";
import { buildCommercialQuote } from "@/services/commercial/quote";
import { enqueueOrderNotificationEvent } from "@/services/notifications/order-events";
import { resolveCheckoutPolicyVersions } from "@/services/policies/policies";
import { paiseToDecimal } from "@/services/commercial/tax";
import type { ValidCreateOrderInput } from "@/validation/orders";

export function reservationLifetimeMs(): number {
  const raw = process.env.INVENTORY_RESERVATION_TTL_MINUTES?.trim();
  if (!raw) return defaultReservationLifetimeMinutes * 60 * 1000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 120) {
    return defaultReservationLifetimeMinutes * 60 * 1000;
  }
  return parsed * 60 * 1000;
}

const refAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function generateOrderReference(now: Date): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += refAlphabet[bytes[i] % refAlphabet.length];
  }
  return `RVB-ORD-${y}${m}${d}-${suffix}`;
}

function formatAddressDto(addr: LoadedOrder["addresses"][number]): PublicOrderAddressSnapshot {
  return {
    recipientName: addr.recipientName,
    country: "IN",
    addressLine1: addr.addressLine1,
    locality: addr.locality,
    landmark: addr.landmark,
    postalCode: addr.postalCode,
    city: addr.city,
    stateCode: addr.stateCode,
    stateName: addr.stateName,
  };
}

export function mapPublicOrderDetail(order: LoadedOrder): PublicOrderDetail {
  const deliveryAddr = order.addresses.find((a) => a.type === "DELIVERY")!;
  const billingAddr = order.addresses.find((a) => a.type === "BILLING") ?? deliveryAddr;
  const sameAsDelivery =
    deliveryAddr.recipientName === billingAddr.recipientName
    && deliveryAddr.addressLine1 === billingAddr.addressLine1
    && deliveryAddr.postalCode === billingAddr.postalCode
    && deliveryAddr.city === billingAddr.city
    && deliveryAddr.stateCode === billingAddr.stateCode;

  const hasPendingCancel = order.cancellationRequests.some((r) => r.status === "PENDING_REVIEW");
  const cancellableStates = new Set(["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"]);
  const canRequestCancellation = cancellableStates.has(order.orderStatus) && !hasPendingCancel;

  return {
    orderReference: order.orderReference,
    source: order.source === "BUY_NOW" ? "buy-now" : "cart",
    isPreviewFixtureOrder: order.isPreviewFixtureOrder,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentGateway: "RAZORPAY",
    paymentLiveEnabled: process.env.RAZORPAY_INTEGRATION_VERIFIED === "true",
    currency: "INR",
    reservationExpiresAt: order.reservationExpiresAt.toISOString(),
    confirmedAt: order.confirmedAt ? order.confirmedAt.toISOString() : null,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    expiredAt: order.expiredAt ? order.expiredAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    customer: {
      fullName: order.customerName,
      email: order.customerEmail,
      mobile: order.customerMobile,
    },
    deliveryAddress: formatAddressDto(deliveryAddr),
    billingAddress: formatAddressDto(billingAddr),
    billingSameAsDelivery: sameAsDelivery,
    gst: {
      requested: order.gstInvoiceRequested,
      businessLegalName: order.businessLegalName,
      gstin: order.gstin,
    },
    pricing: {
      productSubtotal: order.productSubtotalInr.toFixed(2),
      includedSaleSavings: order.includedSaleSavingsInr.greaterThan(0)
        ? order.includedSaleSavingsInr.toFixed(2)
        : null,
      couponCode: order.couponCode,
      couponDiscount: order.couponDiscountInr.toFixed(2),
      discountedProductTotal: order.discountedProductTotalInr.toFixed(2),
      taxableAmount: order.productTaxableAmountInr.toFixed(2),
      totalGstAmount: order.productTaxAmountInr.toFixed(2),
      taxSupplyType: order.taxSupplyType,
      cgstAmount: order.cgstAmountInr.toFixed(2),
      sgstAmount: order.sgstAmountInr.toFixed(2),
      utgstAmount: order.utgstAmountInr.toFixed(2),
      igstAmount: order.igstAmountInr.toFixed(2),
      totalShippingWeightGrams: order.totalShippingWeightGrams.toFixed(2),
      shippingSlabMinGrams: order.shippingSlabMinGrams,
      shippingSlabMaxGrams: order.shippingSlabMaxGrams,
      shippingCharge: order.shippingChargeInr.toFixed(2),
      finalPayableAmount: order.finalPayableAmountInr.toFixed(2),
    },
    items: order.items.map((item) => ({
      id: item.id,
      sku: item.sku,
      productSlug: item.productSlug,
      productName: item.productName,
      brandName: item.brandName,
      variationSummary: item.variationSummary,
      packageInformation: item.packageInformation,
      quantity: item.quantity,
      hsnCode: item.hsnCode,
      gstRate: item.gstRate.toFixed(2),
      unitRegularPrice: item.unitRegularPriceInr.toFixed(2),
      unitEffectivePrice: item.unitEffectivePriceInr.toFixed(2),
      lineGrossAmount: item.lineGrossAmountInr.toFixed(2),
      couponDiscountAllocated: item.couponDiscountAllocatedInr.toFixed(2),
      lineDiscountedGross: item.lineDiscountedGrossInr.toFixed(2),
      taxableAmount: item.taxableAmountInr.toFixed(2),
      gstAmount: item.gstAmountInr.toFixed(2),
      unitShippingWeightGrams: item.unitShippingWeightGrams.toFixed(2),
      lineShippingWeightGrams: item.lineShippingWeightGrams.toFixed(2),
    })),
    cancellationRequests: order.cancellationRequests.map((req) => ({
      id: req.id,
      status: req.status,
      reason: req.reason,
      adminDecisionNote: req.adminDecisionNote,
      requestedAt: req.requestedAt.toISOString(),
      reviewedAt: req.reviewedAt ? req.reviewedAt.toISOString() : null,
    })),
    canRequestCancellation,
    shipments: order.shipments.map((s) => ({
      courierName: s.courierName,
      trackingNumber: s.trackingNumber,
      trackingUrl: s.trackingUrl,
      dispatchDate: s.dispatchDate ? s.dispatchDate.toISOString() : null,
      estimatedDeliveryDate: s.estimatedDeliveryDate ? s.estimatedDeliveryDate.toISOString() : null,
      deliveredAt: s.deliveredAt ? s.deliveredAt.toISOString() : null,
      isManualEntry: s.isManualEntry,
      isReplacementShipment: s.isReplacementShipment,
    })),
    timeline: order.statusHistory
      .filter((h) => h.customerFacing || h.actorType === "GUEST" || h.actorType === "SYSTEM")
      .map((h) => ({
        orderStatus: h.orderStatus,
        paymentStatus: h.paymentStatus,
        reason: h.reason,
        createdAt: h.createdAt.toISOString(),
      })),
  };
}

export type CreateOrderOutcome =
  | {
      kind: "created" | "idempotent";
      order: PublicOrderDetail;
      issuedOrderToken: string | null;
      clearCartSession: boolean;
      clearBuyNowSession: boolean;
    }
  | {
      kind:
        | "session_expired"
        | "items_unavailable"
        | "insufficient_stock"
        | "quote_changed"
        | "policy_changed"
        | "commercial_config_error"
        | "invalid_coupon"
        | "conflict";
      message: string;
      clearCartSession?: boolean;
      clearBuyNowSession?: boolean;
    };

export async function createOrderFromCheckout(
  tokens: CheckoutSessionTokens & { orderSessionToken?: string | null },
  input: ValidCreateOrderInput,
  options: {
    supplierStateCodeOverride?: string | null;
    allowGenuineInTest?: boolean;
  } = {},
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<CreateOrderOutcome> {
  return withCartTx(db, async (tx) => {
    // 1. Resolve session source and lock cart / direct purchase intent
    let sourceCartId: string | null = null;
    let sourceIntentId: string | null = null;
    let sourceDraftId: string | null = null;
    let sourceDraftRecord: {
      termsVersion: string | null;
      privacyPolicyVersion: string | null;
      shippingPolicyVersion: string | null;
      returnRefundPolicyVersion: string | null;
      marketingConsentOptIn: boolean;
    } | null = null;
    let appliedCouponCode: string | null = input.couponCode;
    let variantEntries: {
      variant: NonNullable<Awaited<ReturnType<typeof findCheckoutIntentByTokenHash>>>["variant"];
      quantity: number;
    }[] = [];

    if (input.source === "cart") {
      if (!tokens.cartSessionToken) {
        return { kind: "session_expired", message: "Your shopping cart session is missing or expired." };
      }
      const cart = await findCheckoutCartByTokenHash(hashSessionToken(tokens.cartSessionToken), tx);
      if (!cart || cart.status !== "ACTIVE" || cart.expiresAt <= now) {
        if (cart && cart.status === "ACTIVE" && cart.expiresAt <= now) {
          await tx.cart.update({ where: { id: cart.id }, data: { status: "EXPIRED" } });
        }
        return {
          kind: "session_expired",
          message: "Your shopping cart session has expired.",
          clearCartSession: true,
        };
      }
      await lockCartRow(cart.id, tx);
      const lockedCart = await findCheckoutCartById(cart.id, tx);
      sourceCartId = lockedCart.id;
      sourceDraftId = lockedCart.checkoutDraft?.id ?? null;
      sourceDraftRecord = lockedCart.checkoutDraft ?? null;
      if (!appliedCouponCode && lockedCart.checkoutDraft?.appliedCouponCode) {
        appliedCouponCode = lockedCart.checkoutDraft.appliedCouponCode;
      }
      variantEntries = lockedCart.items.map((item) => ({ variant: item.variant, quantity: item.quantity }));

      // Idempotent duplicate click check verified against session ownership
      if (input.idempotencyKey) {
        const priorOrder = await findOrderByIdempotencyKey(input.idempotencyKey, tx);
        if (priorOrder) {
          if (priorOrder.cartId !== lockedCart.id) {
            return { kind: "conflict", message: "A different order request already used this identifier." };
          }
          return {
            kind: "idempotent",
            order: mapPublicOrderDetail(priorOrder),
            issuedOrderToken: null,
            clearCartSession: false,
            clearBuyNowSession: false,
          };
        }
      }

      if (lockedCart.items.length === 0) {
        return { kind: "items_unavailable", message: "Your shopping cart is currently empty." };
      }
    } else {
      if (!tokens.buyNowSessionToken) {
        return { kind: "session_expired", message: "Your Buy Now session is missing or expired." };
      }
      const intent = await findCheckoutIntentByTokenHash(hashSessionToken(tokens.buyNowSessionToken), tx);
      if (!intent || intent.status !== "ACTIVE" || intent.expiresAt <= now) {
        if (intent && intent.status === "ACTIVE" && intent.expiresAt <= now) {
          await tx.directPurchaseIntent.update({ where: { id: intent.id }, data: { status: "EXPIRED" } });
        }
        return {
          kind: "session_expired",
          message: "Your Buy Now session has expired.",
          clearBuyNowSession: true,
        };
      }
      await lockDirectPurchaseRow(intent.id, tx);
      const lockedIntent = await findCheckoutIntentById(intent.id, tx);
      sourceIntentId = lockedIntent.id;
      sourceDraftId = lockedIntent.checkoutDraft?.id ?? null;
      sourceDraftRecord = lockedIntent.checkoutDraft ?? null;
      if (!appliedCouponCode && lockedIntent.checkoutDraft?.appliedCouponCode) {
        appliedCouponCode = lockedIntent.checkoutDraft.appliedCouponCode;
      }
      variantEntries = [{ variant: lockedIntent.variant, quantity: lockedIntent.quantity }];

      if (input.idempotencyKey) {
        const priorOrder = await findOrderByIdempotencyKey(input.idempotencyKey, tx);
        if (priorOrder) {
          if (priorOrder.directPurchaseIntentId !== lockedIntent.id) {
            return { kind: "conflict", message: "A different order request already used this identifier." };
          }
          return {
            kind: "idempotent",
            order: mapPublicOrderDetail(priorOrder),
            issuedOrderToken: null,
            clearCartSession: false,
            clearBuyNowSession: false,
          };
        }
      }
    }

    // 2. Lock variant rows in deterministic sorted order to serialize concurrent reservations & prevent overselling
    await lockVariantRowsInOrder(
      variantEntries.map((entry) => entry.variant.id),
      tx,
    );

    const reservedMap = await getActiveReservedQuantityMap(
      variantEntries.map((entry) => entry.variant.id),
      tx,
      now,
    );

    // 3. Verify SKU activity, stock availability (physical - active reservations), and fixture isolation
    const allFixtureItems = variantEntries.every((entry) => isPreviewFixtureVariant(entry.variant));
    if (!allFixtureItems && !options.allowGenuineInTest && process.env.RAZORPAY_INTEGRATION_VERIFIED !== "true") {
      return {
        kind: "commercial_config_error",
        message: "Live customer order placement is not active until commercial and Razorpay setup are verified.",
      };
    }

    for (const entry of variantEntries) {
      const freshVariant = await tx.productVariant.findUniqueOrThrow({
        where: { id: entry.variant.id },
        select: { id: true, sku: true, isActive: true, manageStock: true, allowBackorders: true, stockQuantity: true, regularPrice: true, salePrice: true, saleStartsAt: true, saleEndsAt: true, weightGrams: true, lengthMm: true, widthMm: true, heightMm: true },
      });
      const effectiveVariant = withAvailableStock(freshVariant, reservedMap);
      const availability = catalogueAvailability(effectiveVariant);
      const offer = cataloguePrice(effectiveVariant, now);
      const configuredPurchasable = isPurchasable(entry.variant.product, freshVariant, offer.effective);

      if (
        entry.variant.product.publication !== "PUBLISHED"
        || entry.variant.product.visibility !== "VISIBLE"
        || !freshVariant.isActive
        || (!configuredPurchasable && availability !== "OUT_OF_STOCK")
      ) {
        return {
          kind: "items_unavailable",
          message: `Item "${entry.variant.product.name}" (${entry.variant.sku}) is no longer available for purchase.`,
        };
      }

      if (
        freshVariant.manageStock
        && !freshVariant.allowBackorders
        && (effectiveVariant.stockQuantity === null || entry.quantity > effectiveVariant.stockQuantity)
      ) {
        return {
          kind: "insufficient_stock",
          message: `Insufficient available stock for "${entry.variant.product.name}" (${availability === "OUT_OF_STOCK" ? "currently reserved or out of stock" : `only ${effectiveVariant.stockQuantity ?? 0} available`}).`,
        };
      }

      if (!isPurchasable(entry.variant.product, effectiveVariant, offer.effective)) {
        return {
          kind: "items_unavailable",
          message: `Item "${entry.variant.product.name}" (${entry.variant.sku}) is no longer available for purchase.`,
        };
      }
    }

    // 4. Recompute authoritative items, shipping slab, coupon discount, and GST-inclusive tax quote
    let quoteLines;
    if (input.source === "cart") {
      const refreshedCart = await findCheckoutCartById(sourceCartId!, tx);
      const mappedCart = mapPublicCart(refreshedCart, now, reservedMap);
      if (mappedCart.hasUnavailableItems) {
        return {
          kind: "items_unavailable",
          message: "One or more items in your cart require attention or exceed available stock.",
        };
      }
      quoteLines = refreshedCart.items.map((item, i) =>
        variantAndQtyToQuoteLine(item.variant, item.quantity, mappedCart.items[i]),
      );
    } else {
      const refreshedIntent = await findCheckoutIntentById(sourceIntentId!, tx);
      const mappedItem = mapDirectPurchaseToCartItem(refreshedIntent, now, reservedMap);
      if (mappedItem.requiresAttention || !mappedItem.purchasable) {
        return {
          kind: "items_unavailable",
          message: mappedItem.notice ?? "Selected item is currently unavailable.",
        };
      }
      quoteLines = [variantAndQtyToQuoteLine(refreshedIntent.variant, refreshedIntent.quantity, mappedItem)];
    }

    const normalizedCustomerEmail = input.contact.email.trim().toLowerCase();
    const normalizedCustomerMobile =
      normalizeIndianMobile(input.contact.mobile) ?? input.contact.mobile.trim();

    const computed = await buildCommercialQuote({
      lines: quoteLines,
      couponCode: appliedCouponCode,
      customerIdentity: {
        email: normalizedCustomerEmail,
        mobile: normalizedCustomerMobile,
      },
      placeOfSupplyStateCode: input.delivery.stateCode,
      supplierStateCodeOverride: options.supplierStateCodeOverride,
      lockCoupon: true,
      db: tx,
      now,
    });

    if (appliedCouponCode && computed.quote.coupon.error) {
      return {
        kind: "invalid_coupon",
        message: computed.quote.coupon.error,
      };
    }

    if (!computed.quote.shipping.ok || !computed.matchedSlab || computed.shippingChargePaise === null) {
      return {
        kind: "commercial_config_error",
        message:
          computed.quote.shipping.errorMessage
          ?? "Shipping charge could not be determined for this shipment weight.",
      };
    }

    if (!computed.quote.tax.configComplete || computed.finalPayablePaise === null) {
      return {
        kind: "commercial_config_error",
        message:
          computed.quote.tax.note
          ?? "Commercial tax configuration is incomplete. Order placement is blocked.",
      };
    }

    if (computed.quote.quoteRevision !== input.quoteRevision) {
      return {
        kind: "quote_changed",
        message:
          "Prices, coupon discount, or shipping rate changed since your summary loaded. Please review the updated order summary and try again.",
      };
    }

    const policyVersions = await resolveCheckoutPolicyVersions(tx, now);
    const ackVersions = input.acknowledgedPolicyVersions;
    const policyMismatch = Boolean(
      (ackVersions?.termsVersion && ackVersions.termsVersion !== policyVersions.termsVersion)
      || (ackVersions?.privacyPolicyVersion && ackVersions.privacyPolicyVersion !== policyVersions.privacyPolicyVersion)
      || (ackVersions?.shippingPolicyVersion && ackVersions.shippingPolicyVersion !== policyVersions.shippingPolicyVersion)
      || (ackVersions?.returnRefundPolicyVersion && ackVersions.returnRefundPolicyVersion !== policyVersions.returnRefundPolicyVersion)
      || (sourceDraftRecord?.termsVersion && sourceDraftRecord.termsVersion !== policyVersions.termsVersion)
      || (sourceDraftRecord?.privacyPolicyVersion && sourceDraftRecord.privacyPolicyVersion !== policyVersions.privacyPolicyVersion)
      || (sourceDraftRecord?.shippingPolicyVersion && sourceDraftRecord.shippingPolicyVersion !== policyVersions.shippingPolicyVersion)
      || (sourceDraftRecord?.returnRefundPolicyVersion && sourceDraftRecord.returnRefundPolicyVersion !== policyVersions.returnRefundPolicyVersion),
    );
    if (policyMismatch) {
      return {
        kind: "policy_changed",
        message: "One or more website policies were updated. Please review and re-acknowledge the updated policies before placing your order.",
      };
    }

    // 5. Generate unique readable order reference and opaque CSPRNG guest access token
    let orderReference = generateOrderReference(now);
    for (let attempt = 0; attempt < 5; attempt++) {
      const collision = await tx.order.findUnique({ where: { orderReference }, select: { id: true } });
      if (!collision) break;
      orderReference = generateOrderReference(now);
    }

    const issuedOrderToken = generateSessionToken();
    const guestAccessTokenHash = hashSessionToken(issuedOrderToken);
    const reservationExpiresAt = new Date(now.getTime() + reservationLifetimeMs());

    const deliveryRegion = findIndianRegion(input.delivery.stateCode);
    const billingSame = input.billing.sameAsDelivery;
    const billingRegion = billingSame ? deliveryRegion : findIndianRegion(input.billing.stateCode);
    if (!deliveryRegion || !billingRegion) {
      return { kind: "commercial_config_error", message: "Invalid delivery or billing state selection." };
    }

    // 6. Persist Order, OrderAddresses, OrderItems, InventoryReservations, CouponRedemption, PaymentAttempt, StatusHistory
    const createdOrder = await tx.order.create({
      data: {
        orderReference,
        guestAccessTokenHash,
        idempotencyKey: input.idempotencyKey,
        source: input.source === "buy-now" ? "BUY_NOW" : "CART",
        cartId: sourceCartId,
        directPurchaseIntentId: sourceIntentId,
        checkoutDraftId: sourceDraftId,
        isPreviewFixtureOrder: allFixtureItems,
        customerName: input.contact.fullName,
        customerEmail: input.contact.email,
        customerMobile: input.contact.mobile,
        gstInvoiceRequested: input.gst.requested,
        businessLegalName: input.gst.requested ? input.gst.businessLegalName : null,
        gstin: input.gst.requested ? input.gst.gstin : null,
        termsAndPrivacyAcknowledgedAt: now,
        termsVersion: policyVersions.termsVersion,
        privacyPolicyVersion: policyVersions.privacyPolicyVersion,
        shippingPolicyVersion: policyVersions.shippingPolicyVersion,
        returnRefundPolicyVersion: policyVersions.returnRefundPolicyVersion,
        currency: "INR",
        productSubtotalInr: paiseToDecimal(computed.productSubtotalPaise),
        includedSaleSavingsInr: paiseToDecimal(computed.includedSaleSavingsPaise),
        couponCode: computed.quote.coupon.applied ? computed.quote.coupon.code : null,
        couponDiscountInr: paiseToDecimal(computed.couponDiscountPaise),
        discountedProductTotalInr: paiseToDecimal(computed.discountedProductTotalPaise),
        productTaxableAmountInr: paiseToDecimal(computed.taxableTotalPaise),
        productTaxAmountInr: paiseToDecimal(computed.gstTotalPaise),
        taxSupplyType: computed.quote.tax.supplyType,
        cgstAmountInr: paiseToDecimal(computed.cgstTotalPaise),
        sgstAmountInr: paiseToDecimal(computed.sgstTotalPaise),
        utgstAmountInr: paiseToDecimal(computed.utgstTotalPaise),
        igstAmountInr: paiseToDecimal(computed.igstTotalPaise),
        supplierStateCode: computed.quote.tax.supplierStateCode,
        placeOfSupplyStateCode: input.delivery.stateCode,
        totalShippingWeightGrams: computed.totalShippingWeightDecimal,
        shippingSlabId: computed.matchedSlab.id,
        shippingSlabMinGrams: computed.matchedSlab.minWeightGrams,
        shippingSlabMaxGrams: computed.matchedSlab.maxWeightGrams,
        shippingSlabVersion: computed.matchedSlab.version,
        shippingChargeInr: paiseToDecimal(computed.shippingChargePaise),
        finalPayableAmountInr: paiseToDecimal(computed.finalPayablePaise),
        quoteRevision: computed.quote.quoteRevision,
        orderStatus: "PENDING_PAYMENT",
        paymentStatus: "PENDING",
        reservationExpiresAt,
      },
      select: { id: true, orderReference: true },
    });

    const marketingOptIn = Boolean(input.marketingConsentOptIn ?? sourceDraftRecord?.marketingConsentOptIn);
    if (marketingOptIn) {
      await tx.marketingConsentRecord.create({
        data: {
          email: input.contact.email,
          fullName: input.contact.fullName,
          consented: true,
          source: "CHECKOUT",
          wordingVersion: marketingConsentWordingVersion,
          wordingText: marketingConsentWordingText,
          orderId: createdOrder.id,
          checkoutDraftId: sourceDraftId,
          consentedAt: now,
        },
      });
    }

    await tx.orderAddress.createMany({
      data: [
        {
          orderId: createdOrder.id,
          type: "DELIVERY",
          recipientName: input.contact.fullName,
          country: "IN",
          addressLine1: input.delivery.addressLine1,
          locality: input.delivery.locality || null,
          landmark: input.delivery.landmark || null,
          postalCode: input.delivery.postalCode,
          city: input.delivery.city,
          stateCode: deliveryRegion.code,
          stateName: deliveryRegion.name,
        },
        {
          orderId: createdOrder.id,
          type: "BILLING",
          recipientName: billingSame ? input.contact.fullName : input.billing.fullName,
          country: "IN",
          addressLine1: billingSame ? input.delivery.addressLine1 : input.billing.addressLine1,
          locality: billingSame ? input.delivery.locality || null : input.billing.locality || null,
          landmark: billingSame ? input.delivery.landmark || null : input.billing.landmark || null,
          postalCode: billingSame ? input.delivery.postalCode : input.billing.postalCode,
          city: billingSame ? input.delivery.city : input.billing.city,
          stateCode: billingRegion.code,
          stateName: billingRegion.name,
        },
      ],
    });

    for (const lf of computed.lineFinancials) {
      const createdItem = await tx.orderItem.create({
        data: {
          orderId: createdOrder.id,
          variantId: lf.variantId,
          productName: lf.productName,
          brandName: lf.brandName,
          productSlug: lf.productSlug,
          sku: lf.sku,
          variationSummary: lf.variationSummary,
          packageInformation: lf.packageInformation,
          quantity: lf.quantity,
          hsnCode: lf.hsnCode ?? "0000",
          gstRate: lf.gstRate ?? new Prisma.Decimal(0),
          unitRegularPriceInr: paiseToDecimal(lf.unitRegularPricePaise),
          unitEffectivePriceInr: paiseToDecimal(lf.unitEffectivePricePaise),
          lineGrossAmountInr: paiseToDecimal(lf.lineGrossPaise),
          couponDiscountAllocatedInr: paiseToDecimal(lf.couponDiscountAllocatedPaise),
          lineDiscountedGrossInr: paiseToDecimal(lf.lineDiscountedGrossPaise),
          taxableAmountInr: paiseToDecimal(lf.taxablePaise),
          gstAmountInr: paiseToDecimal(lf.gstPaise),
          cgstAmountInr: paiseToDecimal(lf.cgstPaise),
          sgstAmountInr: paiseToDecimal(lf.sgstPaise),
          utgstAmountInr: paiseToDecimal(lf.utgstPaise),
          igstAmountInr: paiseToDecimal(lf.igstPaise),
          unitShippingWeightGrams: lf.unitShippingWeightGrams!,
          lineShippingWeightGrams: lf.lineShippingWeightGrams!,
        },
        select: { id: true },
      });

      await tx.inventoryReservation.create({
        data: {
          orderId: createdOrder.id,
          orderItemId: createdItem.id,
          variantId: lf.variantId,
          quantity: lf.quantity,
          status: "ACTIVE",
          expiresAt: reservationExpiresAt,
        },
      });

      const currentPhysical = variantEntries.find((v) => v.variant.id === lf.variantId)?.variant.stockQuantity;
      if (currentPhysical !== null && currentPhysical !== undefined) {
        const prevReserved = reservedMap.get(lf.variantId) ?? 0;
        const availableAfter = Math.max(0, currentPhysical - prevReserved - lf.quantity);
        await tx.inventoryMovement.create({
          data: {
            variantId: lf.variantId,
            type: "RESERVATION",
            quantityDelta: -lf.quantity,
            quantityAfter: availableAfter,
            reference: createdOrder.orderReference,
          },
        });
      }
    }

    if (computed.couponId && computed.couponDiscountPaise > 0) {
      await tx.couponRedemption.create({
        data: {
          couponId: computed.couponId,
          orderId: createdOrder.id,
          status: "APPLIED",
          discountAmountInr: paiseToDecimal(computed.couponDiscountPaise),
          customerEmailNormalized: normalizedCustomerEmail,
          customerMobileNormalized: normalizedCustomerMobile,
        },
      });
      await tx.coupon.update({
        where: { id: computed.couponId },
        data: { usedCount: { increment: 1 } },
      });
    }

    await tx.paymentAttempt.create({
      data: {
        orderId: createdOrder.id,
        gateway: "RAZORPAY",
        status: "PENDING",
        amountInr: paiseToDecimal(computed.finalPayablePaise),
        currency: "INR",
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: createdOrder.id,
        previousOrderStatus: null,
        orderStatus: "PENDING_PAYMENT",
        previousPaymentStatus: null,
        paymentStatus: "PENDING",
        actorType: "GUEST",
        reason: allFixtureItems
          ? "Development preview order prepared with temporary inventory reservation (unpaid)."
          : "Order prepared pending online payment.",
      },
    });

    // 7. Convert source cart / Buy Now intent + CheckoutDraft cleanly
    if (sourceCartId) {
      if (sourceDraftId) {
        await tx.checkoutDraft.update({
          where: { id: sourceDraftId },
          data: { ...scrubExpiredCheckoutDraftData(), status: "CONVERTED", convertedAt: now },
        });
      }
      await tx.cart.update({
        where: { id: sourceCartId },
        data: { status: "CONVERTED", convertedAt: now },
      });
    } else if (sourceIntentId) {
      if (sourceDraftId) {
        await tx.checkoutDraft.update({
          where: { id: sourceDraftId },
          data: { ...scrubExpiredCheckoutDraftData(), status: "CONVERTED", convertedAt: now },
        });
      }
      await tx.directPurchaseIntent.update({
        where: { id: sourceIntentId },
        data: { status: "CONVERTED", convertedAt: now },
      });
    }

    const fullOrder = await findOrderByReference(createdOrder.orderReference, tx);
    return {
      kind: "created",
      order: mapPublicOrderDetail(fullOrder!),
      issuedOrderToken,
      clearCartSession: Boolean(sourceCartId),
      clearBuyNowSession: Boolean(sourceIntentId),
    };
  });
}

export async function getProtectedGuestOrder(
  orderReference: string,
  guestToken: string | null,
  db: CartDb = getPrisma(),
): Promise<{ kind: "found"; order: PublicOrderDetail } | { kind: "unauthorized" | "not_found" }> {
  if (!guestToken) {
    return { kind: "unauthorized" };
  }
  const order = await findOrderByReference(orderReference.trim().toUpperCase(), db);
  if (!order) {
    return { kind: "not_found" };
  }
  if (order.guestAccessTokenHash !== hashSessionToken(guestToken)) {
    return { kind: "unauthorized" };
  }
  return { kind: "found", order: mapPublicOrderDetail(order) };
}

export async function submitGuestCancellationRequest(
  orderReference: string,
  guestToken: string | null,
  reason: string,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<
  | { kind: "created"; order: PublicOrderDetail }
  | { kind: "unauthorized" | "not_found" | "not_eligible"; message: string }
> {
  if (!guestToken) {
    return { kind: "unauthorized", message: "Order access token missing." };
  }

  return withCartTx(db, async (tx) => {
    const order = await findOrderByReference(orderReference.trim().toUpperCase(), tx);
    if (!order) {
      return { kind: "not_found", message: "Order not found." };
    }
    if (order.guestAccessTokenHash !== hashSessionToken(guestToken)) {
      return { kind: "unauthorized", message: "You are not authorised to modify this order." };
    }
    await lockOrderRow(order.id, tx);

    const locked = await findOrderByReference(order.orderReference, tx);
    if (!locked) return { kind: "not_found", message: "Order not found." };

    const cancellable = new Set(["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"]);
    if (!cancellable.has(locked.orderStatus)) {
      return {
        kind: "not_eligible",
        message: "Cancellation requests cannot be submitted in the current order stage.",
      };
    }

    if (locked.cancellationRequests.some((r) => r.status === "PENDING_REVIEW")) {
      return {
        kind: "not_eligible",
        message: "A cancellation request is already pending administrative review for this order.",
      };
    }

    await tx.cancellationRequest.create({
      data: {
        orderId: locked.id,
        status: "PENDING_REVIEW",
        reason,
        requestedAt: now,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: locked.id,
        previousOrderStatus: locked.orderStatus,
        orderStatus: locked.orderStatus,
        previousPaymentStatus: locked.paymentStatus,
        paymentStatus: locked.paymentStatus,
        actorType: "GUEST",
        reason: `Cancellation requested by guest (pending administrative approval): ${reason.slice(0, 200)}`,
      },
    });

    const refreshed = await findOrderByReference(locked.orderReference, tx);
    return { kind: "created", order: mapPublicOrderDetail(refreshed!) };
  });
}

/**
 * Transitions an expired PENDING_PAYMENT order to EXPIRED, releasing its active inventory reservations
 * and coupon redemption without altering physical stockQuantity.
 */
export async function expirePendingOrderReservation(
  orderId: string,
  db: CartDb = getPrisma(),
  now = new Date(),
  reason = "Payment reservation window expired without payment completion.",
): Promise<{ kind: "expired" | "noop"; releasedCount: number }> {
  return withCartTx(db, async (tx) => {
    await lockOrderRow(orderId, tx);
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        reservations: true,
        couponRedemption: true,
      },
    });
    if (!order || order.orderStatus !== "PENDING_PAYMENT" || order.paymentStatus !== "PAID" && order.paymentStatus !== "PENDING") {
      if (!order || order.orderStatus !== "PENDING_PAYMENT" || order.paymentStatus !== "PENDING") {
        return { kind: "noop", releasedCount: 0 };
      }
    }

    await lockVariantRowsInOrder(
      order.reservations.map((r) => r.variantId),
      tx,
    );

    const activeReservations = order.reservations.filter((r) => r.status === "ACTIVE");
    if (activeReservations.length > 0) {
      await tx.inventoryReservation.updateMany({
        where: { id: { in: activeReservations.map((r) => r.id) } },
        data: { status: "EXPIRED", releasedAt: now },
      });

      const reservedMap = await getActiveReservedQuantityMap(
        activeReservations.map((r) => r.variantId),
        tx,
        now,
      );

      for (const resRow of activeReservations) {
        const variant = await tx.productVariant.findUnique({
          where: { id: resRow.variantId },
          select: { stockQuantity: true },
        });
        if (variant?.stockQuantity !== null && variant?.stockQuantity !== undefined) {
          const remainingReserved = reservedMap.get(resRow.variantId) ?? 0;
          await tx.inventoryMovement.create({
            data: {
              variantId: resRow.variantId,
              type: "RELEASE",
              quantityDelta: resRow.quantity,
              quantityAfter: Math.max(0, variant.stockQuantity - remainingReserved),
              reference: order.orderReference,
            },
          });
        }
      }
    }

    if (order.couponRedemption && order.couponRedemption.status === "APPLIED") {
      await tx.couponRedemption.update({
        where: { id: order.couponRedemption.id },
        data: { status: "RELEASED" },
      });
      await tx.coupon.updateMany({
        where: { id: order.couponRedemption.couponId, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }

    await tx.paymentAttempt.updateMany({
      where: { orderId: order.id, status: { in: ["PENDING", "PROCESSING"] } },
      data: { status: "EXPIRED" },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { orderStatus: "EXPIRED", paymentStatus: "EXPIRED", expiredAt: now },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousOrderStatus: order.orderStatus,
        orderStatus: "EXPIRED",
        previousPaymentStatus: order.paymentStatus,
        paymentStatus: "EXPIRED",
        actorType: "SYSTEM",
        reason,
      },
    });

    return { kind: "expired", releasedCount: activeReservations.length };
  });
}

/**
 * Internal verified-payment transition used by Phase 10 Razorpay webhooks and isolated tests.
 * Never exposed to public endpoints; enforces duplicate-payment idempotency and rejects late payments
 * after reservation expiry without deductively overselling stock.
 */
export async function recordVerifiedOrderPayment(
  params: {
    orderId: string;
    paymentAttemptId: string;
    gatewayOrderId: string;
    gatewayPaymentId: string;
    paidAmountInr: Prisma.Decimal;
    currency?: string;
  },
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{
  kind:
    | "confirmed_paid"
    | "already_processed"
    | "late_payment_expired_reservation"
    | "amount_mismatch"
    | "currency_mismatch"
    | "not_found";
}> {
  return withCartTx(db, async (tx) => {
    await lockOrderRow(params.orderId, tx);
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: {
        reservations: true,
        paymentAttempts: true,
        couponRedemption: true,
      },
    });
    if (!order) return { kind: "not_found" };

    const attempt = order.paymentAttempts.find((p) => p.id === params.paymentAttemptId);
    if (!attempt) return { kind: "not_found" };

    // Duplicate webhook / payment confirmation protection
    const alreadyPaidAttempt = order.paymentAttempts.find(
      (p) => p.stockDeductedAt !== null || p.gatewayPaymentId === params.gatewayPaymentId,
    );
    if (alreadyPaidAttempt) {
      return { kind: "already_processed" };
    }

    if (params.currency && params.currency.trim().toUpperCase() !== order.currency) {
      return { kind: "currency_mismatch" };
    }

    if (params.paidAmountInr.comparedTo(order.finalPayableAmountInr) !== 0) {
      return { kind: "amount_mismatch" };
    }

    const validActiveReservations =
      order.orderStatus === "PENDING_PAYMENT"
      && order.reservations.length > 0
      && order.reservations.every((r) => r.status === "ACTIVE" && r.expiresAt > now);

    if (!validActiveReservations) {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "PAID",
          gatewayOrderId: params.gatewayOrderId,
          gatewayPaymentId: params.gatewayPaymentId,
          failureReason: "Late payment received after stock reservation expired; requires manual review/refund.",
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousOrderStatus: order.orderStatus,
          orderStatus: order.orderStatus,
          previousPaymentStatus: order.paymentStatus,
          paymentStatus: "PAID",
          actorType: "PAYMENT_WEBHOOK",
          reason: "Late payment received after reservation expiry; order NOT auto-confirmed and stock NOT deducted.",
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: "PAID", paidAt: now },
      });
      return { kind: "late_payment_expired_reservation" };
    }

    await lockVariantRowsInOrder(
      order.reservations.map((r) => r.variantId),
      tx,
    );

    for (const resRow of order.reservations) {
      const variant = await tx.productVariant.findUniqueOrThrow({
        where: { id: resRow.variantId },
        select: { id: true, manageStock: true, allowBackorders: true, stockQuantity: true },
      });

      if (variant.manageStock && variant.stockQuantity !== null) {
        const nextStock = variant.stockQuantity - resRow.quantity;
        if (!variant.allowBackorders && nextStock < 0) {
          throw new Error(`Physical stock invariant violation for variant ${variant.id}`);
        }
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { stockQuantity: nextStock },
        });
        await tx.inventoryMovement.create({
          data: {
            variantId: variant.id,
            type: "SALE",
            quantityDelta: -resRow.quantity,
            quantityAfter: nextStock,
            reference: order.orderReference,
          },
        });
      }

      await tx.inventoryReservation.update({
        where: { id: resRow.id },
        data: { status: "CONSUMED", consumedAt: now },
      });
    }

    if (order.couponRedemption && order.couponRedemption.status === "APPLIED") {
      await tx.couponRedemption.update({
        where: { id: order.couponRedemption.id },
        data: { status: "REDEEMED" },
      });
    }

    await tx.paymentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "PAID",
        gatewayOrderId: params.gatewayOrderId,
        gatewayPaymentId: params.gatewayPaymentId,
        stockDeductedAt: now,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: "CONFIRMED",
        paymentStatus: "PAID",
        confirmedAt: now,
        paidAt: now,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousOrderStatus: order.orderStatus,
        orderStatus: "CONFIRMED",
        previousPaymentStatus: order.paymentStatus,
        paymentStatus: "PAID",
        actorType: "PAYMENT_WEBHOOK",
        reason: "Verified payment converted active stock reservations into confirmed stock deduction.",
      },
    });

    await enqueueOrderNotificationEvent(
      {
        eventKey: `order:${order.id}:confirmed`,
        eventType: "ORDER_CONFIRMED",
        orderId: order.id,
        targetEmail: order.customerEmail,
        targetMobile: order.customerMobile,
        payload: {
          customerName: order.customerName,
          orderReference: order.orderReference,
          orderTotal: order.finalPayableAmountInr.toFixed(2),
          paymentStatus: "PAID",
        },
      },
      tx,
    );

    return { kind: "confirmed_paid" };
  });
}
