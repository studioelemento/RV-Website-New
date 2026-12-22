import "server-only";
import {
  type CheckoutFieldErrors,
  type CheckoutSourceMode,
  type PublicCheckoutState,
} from "@shared/checkout";
import {
  marketingConsentWordingVersion,
  type CheckoutPolicyVersions,
} from "@shared/policies";
import { isValidCouponCodeFormat, normalizeCouponCode } from "@shared/orders";
import { Prisma } from "@/generated/prisma/client";
import { lockCartRow, withCartTx, type CartDb } from "@/db/cart";
import {
  findCheckoutCartById,
  findCheckoutCartByTokenHash,
  findCheckoutIntentById,
  findCheckoutIntentByTokenHash,
  lockDirectPurchaseRow,
  scrubExpiredCheckoutDraftData,
  type LoadedCheckoutCart,
  type LoadedCheckoutDraft,
  type LoadedCheckoutIntent,
} from "@/db/checkout";
import { getPrisma } from "@/db/client";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { checkoutDraftLifetimeMs, hashSessionToken } from "@/security/cart-session";
import { mapPublicCart } from "@/services/cart/cart-response";
import { buildCommercialQuote } from "@/services/commercial/quote";
import { resolveCheckoutPolicyVersions } from "@/services/policies/policies";
import type { ValidCheckoutDraftInput, ValidCheckoutSubmissionInput } from "@/validation/checkout";
import {
  buildActiveCheckoutState,
  buildBlockedCheckoutState,
  buildCartCheckoutState,
  mapDirectPurchaseToCartItem,
  variantAndQtyToQuoteLine,
} from "./checkout-response";

export type CheckoutSessionTokens = {
  cartSessionToken: string | null;
  buyNowSessionToken: string | null;
};

async function scrubIfDraftExpired(
  draft: LoadedCheckoutDraft | null,
  db: CartDb,
  now: Date,
): Promise<LoadedCheckoutDraft | null> {
  if (!draft) return null;
  if ((draft.status === "ACTIVE" || draft.status === "VALIDATED") && draft.expiresAt <= now) {
    await db.checkoutDraft.update({
      where: { id: draft.id },
      data: scrubExpiredCheckoutDraftData(),
    });
    return null;
  }
  if (draft.status === "EXPIRED" || draft.status === "CONVERTED") {
    return null;
  }
  return draft;
}

async function assembleCartCheckout(
  cart: LoadedCheckoutCart,
  activeDraft: LoadedCheckoutDraft | null,
  db: CartDb,
  now: Date,
  options?: {
    overrideCouponCode?: string | null;
    lockCoupon?: boolean;
    customerIdentity?: { email?: string | null; mobile?: string | null };
  },
) {
  const reservedMap = await getActiveReservedQuantityMap(
    cart.items.map((item) => item.variantId),
    db,
    now,
  );
  const mappedCart = mapPublicCart(cart, now, reservedMap);
  const couponCode = options?.overrideCouponCode !== undefined
    ? options.overrideCouponCode
    : activeDraft?.appliedCouponCode ?? null;
  const customerIdentity = options?.customerIdentity ?? {
    email: activeDraft?.email ?? null,
    mobile: activeDraft?.mobile ?? null,
  };

  const computedQuote = cart.items.length > 0
    ? await buildCommercialQuote({
        lines: cart.items.map((item, idx) =>
          variantAndQtyToQuoteLine(item.variant, item.quantity, mappedCart.items[idx]),
        ),
        couponCode,
        customerIdentity,
        placeOfSupplyStateCode: activeDraft?.deliveryStateCode ?? null,
        lockCoupon: options?.lockCoupon ?? false,
        db,
        now,
      })
    : null;

  const policyVersions = await resolveCheckoutPolicyVersions(db, now);
  return {
    state: buildCartCheckoutState(mappedCart, activeDraft, computedQuote?.quote ?? null, now, policyVersions),
    computedQuote,
  };
}

async function assembleIntentCheckout(
  intent: LoadedCheckoutIntent,
  activeDraft: LoadedCheckoutDraft | null,
  db: CartDb,
  now: Date,
  options?: {
    overrideCouponCode?: string | null;
    lockCoupon?: boolean;
    customerIdentity?: { email?: string | null; mobile?: string | null };
  },
) {
  const reservedMap = await getActiveReservedQuantityMap([intent.variantId], db, now);
  const item = mapDirectPurchaseToCartItem(intent, now, reservedMap);
  const subtotal = item.purchasable && !item.requiresAttention && item.lineSubtotal ? item.lineSubtotal : "0.00";
  const productHref = `/shop/${encodeURIComponent(intent.variant.product.slug)}`;
  const productReturnLabel = `Return to ${intent.variant.product.name}`;
  const couponCode = options?.overrideCouponCode !== undefined
    ? options.overrideCouponCode
    : activeDraft?.appliedCouponCode ?? null;
  const customerIdentity = options?.customerIdentity ?? {
    email: activeDraft?.email ?? null,
    mobile: activeDraft?.mobile ?? null,
  };

  const computedQuote = await buildCommercialQuote({
    lines: [variantAndQtyToQuoteLine(intent.variant, intent.quantity, item)],
    couponCode,
    customerIdentity,
    placeOfSupplyStateCode: activeDraft?.deliveryStateCode ?? null,
    lockCoupon: options?.lockCoupon ?? false,
    db,
    now,
  });

  const policyVersions = await resolveCheckoutPolicyVersions(db, now);
  return {
    state: buildActiveCheckoutState({
      source: "buy-now",
      items: [item],
      productSubtotal: subtotal,
      returnHref: productHref,
      returnLabel: productReturnLabel,
      draftRecord: activeDraft,
      commercial: computedQuote.quote,
      policyVersions,
      now,
    }),
    computedQuote,
  };
}

export async function getPublicCheckout(
  source: CheckoutSourceMode,
  tokens: CheckoutSessionTokens,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{
  checkout: PublicCheckoutState;
  clearCartSession: boolean;
  clearBuyNowSession: boolean;
}> {
  if (source === "cart") {
    if (!tokens.cartSessionToken) {
      return {
        checkout: buildBlockedCheckoutState({
          source: "cart",
          reason: "EMPTY_CART",
          message: "Your shopping cart is currently empty. Add products before proceeding to checkout.",
          returnHref: "/cart",
          returnLabel: "Return to shopping cart",
        }),
        clearCartSession: false,
        clearBuyNowSession: false,
      };
    }

    const cart = await findCheckoutCartByTokenHash(hashSessionToken(tokens.cartSessionToken), db);
    if (!cart) {
      return {
        checkout: buildBlockedCheckoutState({
          source: "cart",
          reason: "CART_SESSION_EXPIRED",
          message: "Your shopping cart session is no longer active. Please review your selection and add items again.",
          returnHref: "/cart",
          returnLabel: "Return to shopping cart",
        }),
        clearCartSession: true,
        clearBuyNowSession: false,
      };
    }

    if (cart.status !== "ACTIVE" || cart.expiresAt <= now) {
      if (cart.status === "ACTIVE" && cart.expiresAt <= now) {
        await db.cart.update({ where: { id: cart.id }, data: { status: "EXPIRED" } });
      }
      if (cart.checkoutDraft && cart.checkoutDraft.status !== "EXPIRED") {
        await db.checkoutDraft.update({
          where: { id: cart.checkoutDraft.id },
          data: scrubExpiredCheckoutDraftData(),
        });
      }
      return {
        checkout: buildBlockedCheckoutState({
          source: "cart",
          reason: "CART_SESSION_EXPIRED",
          message: "Your shopping cart session has expired. Please start a fresh cart selection.",
          returnHref: "/cart",
          returnLabel: "Return to shopping cart",
        }),
        clearCartSession: true,
        clearBuyNowSession: false,
      };
    }

    const activeDraft = await scrubIfDraftExpired(cart.checkoutDraft, db, now);
    const assembled = await assembleCartCheckout(cart, activeDraft, db, now);
    return {
      checkout: assembled.state,
      clearCartSession: false,
      clearBuyNowSession: false,
    };
  }

  // Buy Now direct checkout
  if (!tokens.buyNowSessionToken) {
    return {
      checkout: buildBlockedCheckoutState({
        source: "buy-now",
        reason: "BUY_NOW_MISSING",
        message: "No direct-purchase selection was found. Select Buy Now from a product page or review your shopping cart.",
        returnHref: "/#products",
        returnLabel: "Explore products",
      }),
      clearCartSession: false,
      clearBuyNowSession: false,
    };
  }

  const intent = await findCheckoutIntentByTokenHash(hashSessionToken(tokens.buyNowSessionToken), db);
  if (!intent) {
    return {
      checkout: buildBlockedCheckoutState({
        source: "buy-now",
        reason: "BUY_NOW_EXPIRED",
        message: "Your direct-purchase session is no longer active. Return to the product page to start Buy Now again.",
        returnHref: "/#products",
        returnLabel: "Explore products",
      }),
      clearCartSession: false,
      clearBuyNowSession: true,
    };
  }

  const productHref = `/shop/${encodeURIComponent(intent.variant.product.slug)}`;
  const productReturnLabel = `Return to ${intent.variant.product.name}`;

  if (intent.status !== "ACTIVE" || intent.expiresAt <= now) {
    if (intent.status === "ACTIVE" && intent.expiresAt <= now) {
      await db.directPurchaseIntent.update({ where: { id: intent.id }, data: { status: "EXPIRED" } });
    }
    if (intent.checkoutDraft && intent.checkoutDraft.status !== "EXPIRED") {
      await db.checkoutDraft.update({
        where: { id: intent.checkoutDraft.id },
        data: scrubExpiredCheckoutDraftData(),
      });
    }
    return {
      checkout: buildBlockedCheckoutState({
        source: "buy-now",
        reason: "BUY_NOW_EXPIRED",
        message: "Your direct-purchase session has expired. Return to the product page to select Buy Now again.",
        returnHref: productHref,
        returnLabel: productReturnLabel,
      }),
      clearCartSession: false,
      clearBuyNowSession: true,
    };
  }

  const activeDraft = await scrubIfDraftExpired(intent.checkoutDraft, db, now);
  const assembled = await assembleIntentCheckout(intent, activeDraft, db, now);
  return {
    checkout: assembled.state,
    clearCartSession: false,
    clearBuyNowSession: false,
  };
}

function hasPolicyVersionMismatch(
  submitted: Partial<CheckoutPolicyVersions> | undefined,
  current: CheckoutPolicyVersions,
): boolean {
  if (!submitted) return false;
  if (submitted.termsVersion && submitted.termsVersion !== current.termsVersion) return true;
  if (submitted.privacyPolicyVersion && submitted.privacyPolicyVersion !== current.privacyPolicyVersion) return true;
  if (submitted.shippingPolicyVersion && submitted.shippingPolicyVersion !== current.shippingPolicyVersion) return true;
  if (submitted.returnRefundPolicyVersion && submitted.returnRefundPolicyVersion !== current.returnRefundPolicyVersion) return true;
  return false;
}

function buildDraftPersistenceColumns(
  input: ValidCheckoutDraftInput,
  now: Date,
  options: {
    validated: boolean;
    validatedSubtotal: Prisma.Decimal | null;
    validationKey: string | null;
    policyVersions?: CheckoutPolicyVersions;
  },
) {
  const expiresAt = new Date(now.getTime() + checkoutDraftLifetimeMs());
  const sameAsDelivery = input.billing.sameAsDelivery;
  const gstRequested = input.gst.requested;
  const marketingOptIn = Boolean(input.marketingConsentOptIn);

  return {
    status: options.validated ? ("VALIDATED" as const) : ("ACTIVE" as const),
    fullName: input.contact.fullName || null,
    email: input.contact.email || null,
    mobile: input.contact.mobile || null,
    deliveryCountry: "IN",
    deliveryAddressLine1: input.delivery.addressLine1 || null,
    deliveryLocality: input.delivery.locality || null,
    deliveryLandmark: input.delivery.landmark || null,
    deliveryPostalCode: input.delivery.postalCode || null,
    deliveryCity: input.delivery.city || null,
    deliveryStateCode: input.delivery.stateCode || null,
    billingSameAsDelivery: sameAsDelivery,
    billingFullName: sameAsDelivery ? null : input.billing.fullName || null,
    billingCountry: "IN",
    billingAddressLine1: sameAsDelivery ? null : input.billing.addressLine1 || null,
    billingLocality: sameAsDelivery ? null : input.billing.locality || null,
    billingLandmark: sameAsDelivery ? null : input.billing.landmark || null,
    billingPostalCode: sameAsDelivery ? null : input.billing.postalCode || null,
    billingCity: sameAsDelivery ? null : input.billing.city || null,
    billingStateCode: sameAsDelivery ? null : input.billing.stateCode || null,
    gstInvoiceRequested: gstRequested,
    businessLegalName: gstRequested ? input.gst.businessLegalName || null : null,
    gstin: gstRequested ? input.gst.gstin || null : null,
    termsAndPrivacyAcknowledgedAt: input.policyAcknowledged ? now : null,
    termsVersion: input.policyAcknowledged ? (options.policyVersions?.termsVersion ?? "preview-draft-v1") : null,
    privacyPolicyVersion: input.policyAcknowledged ? (options.policyVersions?.privacyPolicyVersion ?? "preview-draft-v1") : null,
    shippingPolicyVersion: input.policyAcknowledged ? (options.policyVersions?.shippingPolicyVersion ?? "preview-draft-v1") : null,
    returnRefundPolicyVersion: input.policyAcknowledged ? (options.policyVersions?.returnRefundPolicyVersion ?? "preview-draft-v1") : null,
    marketingConsentOptIn: marketingOptIn,
    marketingConsentVersion: marketingOptIn ? marketingConsentWordingVersion : null,
    marketingConsentAt: marketingOptIn ? now : null,
    validatedSubtotal: options.validated ? options.validatedSubtotal : null,
    validatedAt: options.validated ? now : null,
    validationKey: options.validated ? options.validationKey : null,
    expiresAt,
  };
}

export type SaveCheckoutDraftOutcome =
  | { kind: "saved"; checkout: PublicCheckoutState }
  | {
      kind: "session_expired" | "blocked";
      message: string;
      checkout: PublicCheckoutState;
      clearCartSession?: boolean;
      clearBuyNowSession?: boolean;
    };

export async function saveCheckoutDraftDetails(
  tokens: CheckoutSessionTokens,
  input: ValidCheckoutDraftInput,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<SaveCheckoutDraftOutcome> {
  return withCartTx(db, async (tx) => {
    const current = await getPublicCheckout(input.source, tokens, tx, now);
    if (
      current.clearCartSession
      || current.clearBuyNowSession
      || current.checkout.blockingReason === "CART_SESSION_EXPIRED"
      || current.checkout.blockingReason === "BUY_NOW_EXPIRED"
      || current.checkout.blockingReason === "BUY_NOW_MISSING"
      || current.checkout.blockingReason === "EMPTY_CART"
    ) {
      return {
        kind: "session_expired",
        message: current.checkout.blockingMessage ?? "Your checkout session is no longer active.",
        checkout: current.checkout,
        clearCartSession: current.clearCartSession,
        clearBuyNowSession: current.clearBuyNowSession,
      };
    }

    const columns = buildDraftPersistenceColumns(input, now, {
      validated: false,
      validatedSubtotal: null,
      validationKey: null,
      policyVersions: current.checkout.policies,
    });

    if (input.source === "cart") {
      const cart = await findCheckoutCartByTokenHash(hashSessionToken(tokens.cartSessionToken!), tx);
      if (!cart) {
        return {
          kind: "session_expired",
          message: "Your shopping cart session is no longer active.",
          checkout: current.checkout,
          clearCartSession: true,
        };
      }
      await lockCartRow(cart.id, tx);
      await tx.checkoutDraft.upsert({
        where: { cartId: cart.id },
        create: { source: "CART", cartId: cart.id, ...columns },
        update: { source: "CART", ...columns },
      });
      const refreshed = await findCheckoutCartById(cart.id, tx);
      const assembled = await assembleCartCheckout(refreshed, refreshed.checkoutDraft, tx, now);
      if (!assembled.state.readyForDetails) {
        return {
          kind: "blocked",
          message: assembled.state.blockingMessage ?? "Review item availability before continuing.",
          checkout: assembled.state,
        };
      }
      return { kind: "saved", checkout: assembled.state };
    }

    const intent = await findCheckoutIntentByTokenHash(hashSessionToken(tokens.buyNowSessionToken!), tx);
    if (!intent) {
      return {
        kind: "session_expired",
        message: "Your direct-purchase session is no longer active.",
        checkout: current.checkout,
        clearBuyNowSession: true,
      };
    }
    await lockDirectPurchaseRow(intent.id, tx);
    await tx.checkoutDraft.upsert({
      where: { directPurchaseIntentId: intent.id },
      create: { source: "BUY_NOW", directPurchaseIntentId: intent.id, ...columns },
      update: { source: "BUY_NOW", ...columns },
    });
    const refreshedIntent = await findCheckoutIntentById(intent.id, tx);
    const assembled = await assembleIntentCheckout(refreshedIntent, refreshedIntent.checkoutDraft, tx, now);
    if (!assembled.state.readyForDetails) {
      return {
        kind: "blocked",
        message: assembled.state.blockingMessage ?? "Selected item is no longer available.",
        checkout: assembled.state,
      };
    }
    return { kind: "saved", checkout: assembled.state };
  });
}

export type ApplyCouponOutcome =
  | { kind: "updated"; checkout: PublicCheckoutState; message: string }
  | {
      kind: "invalid_coupon" | "session_expired" | "blocked";
      message: string;
      checkout: PublicCheckoutState;
      clearCartSession?: boolean;
      clearBuyNowSession?: boolean;
    };

export async function applyCheckoutCoupon(
  tokens: CheckoutSessionTokens,
  source: CheckoutSourceMode,
  rawCode: string | null,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<ApplyCouponOutcome> {
  const normalized = rawCode ? normalizeCouponCode(rawCode) : "";
  if (normalized && !isValidCouponCodeFormat(normalized)) {
    const current = await getPublicCheckout(source, tokens, db, now);
    return {
      kind: "invalid_coupon",
      message: "Enter a valid coupon code (letters, numbers, hyphens, or underscores).",
      checkout: current.checkout,
      clearCartSession: current.clearCartSession,
      clearBuyNowSession: current.clearBuyNowSession,
    };
  }

  return withCartTx(db, async (tx) => {
    const initial = await getPublicCheckout(source, tokens, tx, now);
    if (
      initial.clearCartSession
      || initial.clearBuyNowSession
      || initial.checkout.blockingReason === "CART_SESSION_EXPIRED"
      || initial.checkout.blockingReason === "BUY_NOW_EXPIRED"
      || initial.checkout.blockingReason === "BUY_NOW_MISSING"
      || initial.checkout.blockingReason === "EMPTY_CART"
    ) {
      return {
        kind: "session_expired",
        message: initial.checkout.blockingMessage ?? "Your checkout session is no longer active.",
        checkout: initial.checkout,
        clearCartSession: initial.clearCartSession,
        clearBuyNowSession: initial.clearBuyNowSession,
      };
    }

    if (!initial.checkout.readyForDetails) {
      return {
        kind: "blocked",
        message: initial.checkout.blockingMessage ?? "Resolve item availability before applying a coupon.",
        checkout: initial.checkout,
      };
    }

    const nextExpiresAt = new Date(now.getTime() + checkoutDraftLifetimeMs());

    if (source === "cart") {
      const cart = await findCheckoutCartByTokenHash(hashSessionToken(tokens.cartSessionToken!), tx);
      if (!cart) {
        return { kind: "session_expired", message: "Cart session expired.", checkout: initial.checkout, clearCartSession: true };
      }
      await lockCartRow(cart.id, tx);

      const candidate = await assembleCartCheckout(cart, cart.checkoutDraft, tx, now, {
        overrideCouponCode: normalized || null,
      });

      if (normalized && candidate.computedQuote?.quote.coupon.error) {
        return {
          kind: "invalid_coupon",
          message: candidate.computedQuote.quote.coupon.error,
          checkout: initial.checkout,
        };
      }

      await tx.checkoutDraft.upsert({
        where: { cartId: cart.id },
        create: { source: "CART", cartId: cart.id, appliedCouponCode: normalized || null, expiresAt: nextExpiresAt },
        update: { appliedCouponCode: normalized || null, status: "ACTIVE", validatedAt: null, validatedSubtotal: null, validationKey: null, expiresAt: nextExpiresAt },
      });

      const refreshed = await findCheckoutCartById(cart.id, tx);
      const finalAssembled = await assembleCartCheckout(refreshed, refreshed.checkoutDraft, tx, now);
      return {
        kind: "updated",
        checkout: finalAssembled.state,
        message: normalized
          ? finalAssembled.computedQuote?.quote.coupon.message ?? `Coupon "${normalized}" applied.`
          : "Coupon removed.",
      };
    }

    const intent = await findCheckoutIntentByTokenHash(hashSessionToken(tokens.buyNowSessionToken!), tx);
    if (!intent) {
      return { kind: "session_expired", message: "Buy Now session expired.", checkout: initial.checkout, clearBuyNowSession: true };
    }
    await lockDirectPurchaseRow(intent.id, tx);

    const candidate = await assembleIntentCheckout(intent, intent.checkoutDraft, tx, now, {
      overrideCouponCode: normalized || null,
    });

    if (normalized && candidate.computedQuote.quote.coupon.error) {
      return {
        kind: "invalid_coupon",
        message: candidate.computedQuote.quote.coupon.error,
        checkout: initial.checkout,
      };
    }

    await tx.checkoutDraft.upsert({
      where: { directPurchaseIntentId: intent.id },
      create: { source: "BUY_NOW", directPurchaseIntentId: intent.id, appliedCouponCode: normalized || null, expiresAt: nextExpiresAt },
      update: { appliedCouponCode: normalized || null, status: "ACTIVE", validatedAt: null, validatedSubtotal: null, validationKey: null, expiresAt: nextExpiresAt },
    });

    const refreshedIntent = await findCheckoutIntentById(intent.id, tx);
    const finalAssembled = await assembleIntentCheckout(refreshedIntent, refreshedIntent.checkoutDraft, tx, now);
    return {
      kind: "updated",
      checkout: finalAssembled.state,
      message: normalized
        ? finalAssembled.computedQuote.quote.coupon.message ?? `Coupon "${normalized}" applied.`
        : "Coupon removed.",
    };
  });
}

export type ValidateCheckoutOutcome =
  | {
      kind: "validated" | "idempotent";
      checkout: PublicCheckoutState;
      validationNotice: string;
    }
  | {
      kind: "session_expired" | "items_unavailable" | "price_updated" | "policy_changed";
      message: string;
      checkout: PublicCheckoutState;
      fields?: CheckoutFieldErrors;
      clearCartSession?: boolean;
      clearBuyNowSession?: boolean;
    };

const previewValidationNotice =
  "Checkout details are validated and ready. No order has been created yet and no payment has been collected.";

export async function validateCheckoutSubmission(
  tokens: CheckoutSessionTokens,
  input: ValidCheckoutSubmissionInput,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<ValidateCheckoutOutcome> {
  return withCartTx(db, async (tx) => {
    const initial = await getPublicCheckout(input.source, tokens, tx, now);

    if (
      initial.clearCartSession
      || initial.clearBuyNowSession
      || initial.checkout.blockingReason === "CART_SESSION_EXPIRED"
      || initial.checkout.blockingReason === "BUY_NOW_EXPIRED"
      || initial.checkout.blockingReason === "BUY_NOW_MISSING"
      || initial.checkout.blockingReason === "EMPTY_CART"
    ) {
      return {
        kind: "session_expired",
        message: initial.checkout.blockingMessage ?? "Your checkout session has expired.",
        checkout: initial.checkout,
        clearCartSession: initial.clearCartSession,
        clearBuyNowSession: initial.clearBuyNowSession,
      };
    }

    if (input.source === "cart") {
      const cart = await findCheckoutCartByTokenHash(hashSessionToken(tokens.cartSessionToken!), tx);
      if (!cart || cart.status !== "ACTIVE" || cart.expiresAt <= now) {
        return {
          kind: "session_expired",
          message: "Your shopping cart session has expired.",
          checkout: initial.checkout,
          clearCartSession: true,
        };
      }
      await lockCartRow(cart.id, tx);

      const lockedCart = await findCheckoutCartById(cart.id, tx);
      const liveAssembled = await assembleCartCheckout(lockedCart, lockedCart.checkoutDraft, tx, now, {
        customerIdentity: { email: input.contact.email, mobile: input.contact.mobile },
      });
      const liveState = liveAssembled.state;

      if (
        input.idempotencyKey
        && lockedCart.checkoutDraft?.validationKey === input.idempotencyKey
        && lockedCart.checkoutDraft.status === "VALIDATED"
        && liveState.readyForDetails
        && liveState.summaryRevision === input.summaryRevision
      ) {
        return {
          kind: "idempotent",
          checkout: liveState,
          validationNotice: previewValidationNotice,
        };
      }

      if (!liveState.readyForDetails) {
        const draftCols = buildDraftPersistenceColumns(input, now, {
          validated: false,
          validatedSubtotal: null,
          validationKey: null,
        });
        await tx.checkoutDraft.upsert({
          where: { cartId: cart.id },
          create: { source: "CART", cartId: cart.id, ...draftCols },
          update: { source: "CART", ...draftCols },
        });
        const afterSave = await findCheckoutCartById(cart.id, tx);
        const afterAssembled = await assembleCartCheckout(afterSave, afterSave.checkoutDraft, tx, now);
        return {
          kind: "items_unavailable",
          message:
            liveState.blockingMessage
            ?? "One or more items in your cart are no longer available in the requested quantity. Please review your shopping cart.",
          checkout: afterAssembled.state,
        };
      }

      if (liveState.summaryRevision !== input.summaryRevision || (lockedCart.checkoutDraft?.appliedCouponCode && liveAssembled.computedQuote?.quote.coupon.error)) {
        const draftCols = buildDraftPersistenceColumns(input, now, {
          validated: false,
          validatedSubtotal: null,
          validationKey: null,
        });
        await tx.checkoutDraft.upsert({
          where: { cartId: cart.id },
          create: { source: "CART", cartId: cart.id, ...draftCols },
          update: { source: "CART", ...draftCols },
        });
        const afterSave = await findCheckoutCartById(cart.id, tx);
        const afterAssembled = await assembleCartCheckout(afterSave, afterSave.checkoutDraft, tx, now, {
          customerIdentity: { email: input.contact.email, mobile: input.contact.mobile },
        });
        return {
          kind: "price_updated",
          message:
            liveAssembled.computedQuote?.quote.coupon.error
            ?? "Prices or quantities in your order summary were updated. Please review the revised summary and validate again.",
          checkout: afterAssembled.state,
        };
      }

      if (hasPolicyVersionMismatch(input.acknowledgedPolicyVersions, liveState.policies)) {
        return {
          kind: "policy_changed",
          message: "One or more website policies were updated. Please review and re-acknowledge the updated policies.",
          checkout: liveState,
        };
      }

      const validatedSubtotal = new Prisma.Decimal(liveState.productSubtotal);
      const validatedCols = buildDraftPersistenceColumns(input, now, {
        validated: true,
        validatedSubtotal,
        validationKey: input.idempotencyKey,
        policyVersions: liveState.policies,
      });

      await tx.checkoutDraft.upsert({
        where: { cartId: cart.id },
        create: { source: "CART", cartId: cart.id, ...validatedCols },
        update: { source: "CART", ...validatedCols },
      });

      const updatedCart = await findCheckoutCartById(cart.id, tx);
      const finalAssembled = await assembleCartCheckout(updatedCart, updatedCart.checkoutDraft, tx, now);
      return {
        kind: "validated",
        checkout: finalAssembled.state,
        validationNotice: previewValidationNotice,
      };
    }

    // Buy Now validation
    const intent = await findCheckoutIntentByTokenHash(hashSessionToken(tokens.buyNowSessionToken!), tx);
    if (!intent || intent.status !== "ACTIVE" || intent.expiresAt <= now) {
      return {
        kind: "session_expired",
        message: "Your direct-purchase session has expired.",
        checkout: initial.checkout,
        clearBuyNowSession: true,
      };
    }
    await lockDirectPurchaseRow(intent.id, tx);

    const lockedIntent = await findCheckoutIntentById(intent.id, tx);
    const liveAssembled = await assembleIntentCheckout(lockedIntent, lockedIntent.checkoutDraft, tx, now, {
      customerIdentity: { email: input.contact.email, mobile: input.contact.mobile },
    });
    const liveState = liveAssembled.state;

    if (
      input.idempotencyKey
      && lockedIntent.checkoutDraft?.validationKey === input.idempotencyKey
      && lockedIntent.checkoutDraft.status === "VALIDATED"
      && liveState.readyForDetails
      && liveState.summaryRevision === input.summaryRevision
    ) {
      return {
        kind: "idempotent",
        checkout: liveState,
        validationNotice: previewValidationNotice,
      };
    }

    if (!liveState.readyForDetails) {
      const draftCols = buildDraftPersistenceColumns(input, now, {
        validated: false,
        validatedSubtotal: null,
        validationKey: null,
      });
      await tx.checkoutDraft.upsert({
        where: { directPurchaseIntentId: intent.id },
        create: { source: "BUY_NOW", directPurchaseIntentId: intent.id, ...draftCols },
        update: { source: "BUY_NOW", ...draftCols },
      });
      const afterSave = await findCheckoutIntentById(intent.id, tx);
      const afterAssembled = await assembleIntentCheckout(afterSave, afterSave.checkoutDraft, tx, now);
      return {
        kind: "items_unavailable",
        message:
          liveState.blockingMessage
          ?? "This product is no longer available in the requested quantity. Return to the product page to review availability.",
        checkout: afterAssembled.state,
      };
    }

    if (liveState.summaryRevision !== input.summaryRevision || (lockedIntent.checkoutDraft?.appliedCouponCode && liveAssembled.computedQuote.quote.coupon.error)) {
      const draftCols = buildDraftPersistenceColumns(input, now, {
        validated: false,
        validatedSubtotal: null,
        validationKey: null,
      });
      await tx.checkoutDraft.upsert({
        where: { directPurchaseIntentId: intent.id },
        create: { source: "BUY_NOW", directPurchaseIntentId: intent.id, ...draftCols },
        update: { source: "BUY_NOW", ...draftCols },
      });
      const afterSave = await findCheckoutIntentById(intent.id, tx);
      const afterAssembled = await assembleIntentCheckout(afterSave, afterSave.checkoutDraft, tx, now, {
        customerIdentity: { email: input.contact.email, mobile: input.contact.mobile },
      });
      return {
        kind: "price_updated",
        message:
          liveAssembled.computedQuote.quote.coupon.error
          ?? "The product price was updated. Please review the revised order summary and validate again.",
        checkout: afterAssembled.state,
      };
    }

    if (hasPolicyVersionMismatch(input.acknowledgedPolicyVersions, liveState.policies)) {
      return {
        kind: "policy_changed",
        message: "One or more website policies were updated. Please review and re-acknowledge the updated policies.",
        checkout: liveState,
      };
    }

    const validatedSubtotal = new Prisma.Decimal(liveState.productSubtotal);
    const validatedCols = buildDraftPersistenceColumns(input, now, {
      validated: true,
      validatedSubtotal,
      validationKey: input.idempotencyKey,
      policyVersions: liveState.policies,
    });

    await tx.checkoutDraft.upsert({
      where: { directPurchaseIntentId: intent.id },
      create: { source: "BUY_NOW", directPurchaseIntentId: intent.id, ...validatedCols },
      update: { source: "BUY_NOW", ...validatedCols },
    });

    const updatedIntent = await findCheckoutIntentById(intent.id, tx);
    const finalAssembled = await assembleIntentCheckout(updatedIntent, updatedIntent.checkoutDraft, tx, now);
    return {
      kind: "validated",
      checkout: finalAssembled.state,
      validationNotice: previewValidationNotice,
    };
  });
}
