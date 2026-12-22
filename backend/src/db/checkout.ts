import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { cartInclude, cartVariantSelect, type CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";

export const checkoutCartInclude = {
  ...cartInclude,
  checkoutDraft: true,
} satisfies Prisma.CartInclude;

export const checkoutIntentInclude = {
  variant: { select: cartVariantSelect },
  checkoutDraft: true,
} satisfies Prisma.DirectPurchaseIntentInclude;

export type LoadedCheckoutCart = Prisma.CartGetPayload<{ include: typeof checkoutCartInclude }>;
export type LoadedCheckoutIntent = Prisma.DirectPurchaseIntentGetPayload<{ include: typeof checkoutIntentInclude }>;
export type LoadedCheckoutDraft = NonNullable<LoadedCheckoutCart["checkoutDraft"]>;

export function findCheckoutCartByTokenHash(sessionTokenHash: string, db: CartDb = getPrisma()) {
  return db.cart.findUnique({
    where: { sessionTokenHash },
    include: checkoutCartInclude,
  });
}

export function findCheckoutCartById(cartId: string, db: CartDb = getPrisma()) {
  return db.cart.findUniqueOrThrow({
    where: { id: cartId },
    include: checkoutCartInclude,
  });
}

export function findCheckoutIntentByTokenHash(tokenHash: string, db: CartDb = getPrisma()) {
  return db.directPurchaseIntent.findUnique({
    where: { tokenHash },
    include: checkoutIntentInclude,
  });
}

export function findCheckoutIntentById(intentId: string, db: CartDb = getPrisma()) {
  return db.directPurchaseIntent.findUniqueOrThrow({
    where: { id: intentId },
    include: checkoutIntentInclude,
  });
}

export async function lockDirectPurchaseRow(intentId: string, tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM DirectPurchaseIntent WHERE id = ${intentId} FOR UPDATE`;
}

export function scrubExpiredCheckoutDraftData(): Prisma.CheckoutDraftUpdateManyMutationInput {
  return {
    status: "EXPIRED",
    fullName: null,
    email: null,
    mobile: null,
    deliveryAddressLine1: null,
    deliveryLocality: null,
    deliveryLandmark: null,
    deliveryPostalCode: null,
    deliveryCity: null,
    deliveryStateCode: null,
    billingSameAsDelivery: true,
    billingFullName: null,
    billingAddressLine1: null,
    billingLocality: null,
    billingLandmark: null,
    billingPostalCode: null,
    billingCity: null,
    billingStateCode: null,
    gstInvoiceRequested: false,
    businessLegalName: null,
    gstin: null,
    termsAndPrivacyAcknowledgedAt: null,
    termsVersion: null,
    privacyPolicyVersion: null,
    shippingPolicyVersion: null,
    returnRefundPolicyVersion: null,
    marketingConsentOptIn: false,
    marketingConsentVersion: null,
    marketingConsentAt: null,
    validatedSubtotal: null,
    validatedAt: null,
    validationKey: null,
    appliedCouponCode: null,
  };
}
