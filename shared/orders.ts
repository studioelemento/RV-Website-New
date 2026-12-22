import type { CheckoutSourceMode } from "./checkout";

export const orderCookieName = "rvb_order_session";
export const orderSessionHeader = "x-order-session";
export const defaultReservationLifetimeMinutes = 15;
export const maxOrderBodyBytes = 16 * 1024;

export const couponLimits = {
  codeMax: 40,
} as const;

export const cancellationLimits = {
  reasonMin: 10,
  reasonMax: 500,
} as const;

/**
 * Indian Union Territories without an independent GST legislature collect CGST + UTGST
 * on intra-territory supplies; States plus Delhi, Puducherry, and Jammu & Kashmir collect CGST + SGST.
 */
export const utWithoutLegislatureCodes = new Set(["AN", "CH", "DD", "LA", "LD"]);

export type TaxSupplyType = "INTRA_STATE" | "INTER_STATE" | "UNCONFIGURED";
export type TaxComponentMode =
  | "INTRA_STATE_SGST"
  | "INTRA_STATE_UTGST"
  | "INTER_STATE_IGST"
  | "UNCONFIGURED";

export function resolveTaxSupplyComponents(
  supplierStateCode: string | null | undefined,
  placeOfSupplyStateCode: string | null | undefined,
): { supplyType: TaxSupplyType; componentMode: TaxComponentMode } {
  const supplier = supplierStateCode?.trim().toUpperCase() || null;
  const pos = placeOfSupplyStateCode?.trim().toUpperCase() || null;
  if (!supplier || !pos) {
    return { supplyType: "UNCONFIGURED", componentMode: "UNCONFIGURED" };
  }
  if (supplier === pos) {
    return {
      supplyType: "INTRA_STATE",
      componentMode: utWithoutLegislatureCodes.has(pos) ? "INTRA_STATE_UTGST" : "INTRA_STATE_SGST",
    };
  }
  return { supplyType: "INTER_STATE", componentMode: "INTER_STATE_IGST" };
}

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PROCESSING"
  | "PACKED"
  | "SHIPPED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED"
  | "EXPIRED";

export type PaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "PAID"
  | "FAILED"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "EXPIRED";

export type CancellationRequestStatus =
  | "PENDING_REVIEW"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export type PublicOrderShipmentSummary = {
  courierName: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  dispatchDate: string | null;
  estimatedDeliveryDate: string | null;
  deliveredAt: string | null;
  isManualEntry: boolean;
  isReplacementShipment: boolean;
};

export type PublicOrderTimelineEntry = {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  reason: string | null;
  createdAt: string;
};

export type PublicShippingCalculation = {
  ok: boolean;
  calculationMethod: "WEIGHT_SLAB_ONLY";
  totalWeightGrams: string;
  matchedSlab: {
    minWeightGrams: number;
    maxWeightGrams: number;
    chargeInr: string;
    label: string | null;
    isPreviewFixture: boolean;
  } | null;
  chargeInr: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

export type PublicCouponSummary = {
  applied: boolean;
  code: string | null;
  discountType: "FIXED" | "PERCENTAGE" | null;
  discountAmount: string;
  description: string | null;
  message: string | null;
  error: string | null;
};

export type PublicTaxBreakdown = {
  inclusive: true;
  supplyType: TaxSupplyType;
  componentMode: TaxComponentMode;
  taxableAmount: string;
  totalGstAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  utgstAmount: string;
  igstAmount: string;
  supplierStateCode: string | null;
  placeOfSupplyStateCode: string | null;
  configComplete: boolean;
  note: string | null;
};

export type PublicCommercialQuote = {
  currency: "INR";
  productSubtotal: string;
  includedSaleSavings: string | null;
  coupon: PublicCouponSummary;
  discountedProductTotal: string;
  tax: PublicTaxBreakdown;
  shipping: PublicShippingCalculation;
  finalPayableAmount: string | null;
  commercialReady: boolean;
  isPreviewFixtureQuote: boolean;
  quoteRevision: string;
};

export type PublicOrderAddressSnapshot = {
  recipientName: string;
  country: "IN";
  addressLine1: string;
  locality: string | null;
  landmark: string | null;
  postalCode: string;
  city: string;
  stateCode: string;
  stateName: string;
};

export type PublicOrderItemSnapshot = {
  id: string;
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  variationSummary: string | null;
  packageInformation: string | null;
  quantity: number;
  hsnCode: string;
  gstRate: string;
  unitRegularPrice: string;
  unitEffectivePrice: string;
  lineGrossAmount: string;
  couponDiscountAllocated: string;
  lineDiscountedGross: string;
  taxableAmount: string;
  gstAmount: string;
  unitShippingWeightGrams: string;
  lineShippingWeightGrams: string;
};

export type PublicCancellationRequest = {
  id: string;
  status: CancellationRequestStatus;
  reason: string;
  adminDecisionNote: string | null;
  requestedAt: string;
  reviewedAt: string | null;
};

export type PublicOrderDetail = {
  orderReference: string;
  source: CheckoutSourceMode;
  isPreviewFixtureOrder: boolean;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentGateway: "RAZORPAY";
  paymentLiveEnabled: boolean;
  paymentIntegrationMode?: "TEST" | "LIVE" | null;
  paymentReadinessReason?: string | null;
  currency: "INR";
  reservationExpiresAt: string;
  confirmedAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  createdAt: string;
  customer: {
    fullName: string;
    email: string;
    mobile: string;
  };
  deliveryAddress: PublicOrderAddressSnapshot;
  billingAddress: PublicOrderAddressSnapshot;
  billingSameAsDelivery: boolean;
  gst: {
    requested: boolean;
    businessLegalName: string | null;
    gstin: string | null;
  };
  pricing: {
    productSubtotal: string;
    includedSaleSavings: string | null;
    couponCode: string | null;
    couponDiscount: string;
    discountedProductTotal: string;
    taxableAmount: string;
    totalGstAmount: string;
    taxSupplyType: TaxSupplyType;
    cgstAmount: string;
    sgstAmount: string;
    utgstAmount: string;
    igstAmount: string;
    totalShippingWeightGrams: string;
    shippingSlabMinGrams: number;
    shippingSlabMaxGrams: number;
    shippingCharge: string;
    finalPayableAmount: string;
  };
  items: PublicOrderItemSnapshot[];
  cancellationRequests: PublicCancellationRequest[];
  canRequestCancellation: boolean;
  shipments?: PublicOrderShipmentSummary[];
  timeline?: PublicOrderTimelineEntry[];
};

export function normalizeCouponCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function isValidCouponCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{3,40}$/.test(code);
}
