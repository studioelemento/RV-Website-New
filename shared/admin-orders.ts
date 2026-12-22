import type {
  CancellationRequestStatus,
  OrderStatus,
  PaymentStatus,
  TaxSupplyType,
} from "./orders";

export type ReturnIssueCategory =
  | "DAMAGED"
  | "INCORRECT"
  | "MISSING"
  | "DEFECTIVE"
  | "LEGAL_OTHER"
  | "CHANGE_OF_MIND";

export type ReturnCaseStatus =
  | "RECEIVED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RESOLUTION_IN_PROGRESS"
  | "RESOLVED";

export type ReturnResolutionType =
  | "REPLACEMENT"
  | "FULL_REFUND"
  | "PARTIAL_REFUND"
  | "OTHER_LAWFUL";

export type ReturnItemDisposition =
  | "PENDING_INSPECTION"
  | "RESTOCKED_SELLABLE"
  | "QUARANTINED_DAMAGED"
  | "EXPIRED_WRITEOFF"
  | "NOT_RETURNED";

export type RefundType = "FULL" | "PARTIAL";

export type RefundStatus =
  | "REQUESTED"
  | "APPROVED"
  | "AWAITING_INITIATION"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "REJECTED";

export type OrderLifecycleAction =
  | "BEGIN_PROCESSING"
  | "MARK_PACKED"
  | "MARK_SHIPPED"
  | "CONFIRM_DELIVERY";

export const adminOrderLimits = {
  reasonMax: 500,
  returnReasonMax: 1000,
  noteMax: 2000,
  trackingNumberMax: 120,
  courierNameMax: 120,
  trackingUrlMax: 512,
  maxRefundAmountInr: 1000000,
} as const;

export const ORDER_LIFECYCLE_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting Payment",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
  EXPIRED: "Expired",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  PAID: "Paid",
  FAILED: "Failed",
  PARTIALLY_REFUNDED: "Partially Refunded",
  REFUNDED: "Refunded",
  EXPIRED: "Expired",
};

export const RETURN_ISSUE_LABELS: Record<ReturnIssueCategory, string> = {
  DAMAGED: "Damaged Product",
  INCORRECT: "Incorrect Product",
  MISSING: "Missing Product",
  DEFECTIVE: "Defective Product",
  LEGAL_OTHER: "Other Eligible Issue",
  CHANGE_OF_MIND: "Change of Mind",
};

export const RETURN_STATUS_LABELS: Record<ReturnCaseStatus, string> = {
  RECEIVED: "Received",
  UNDER_REVIEW: "Under Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  RESOLUTION_IN_PROGRESS: "Resolution in Progress",
  RESOLVED: "Resolved",
};

export const RETURN_RESOLUTION_LABELS: Record<ReturnResolutionType, string> = {
  REPLACEMENT: "Replacement",
  FULL_REFUND: "Full Refund",
  PARTIAL_REFUND: "Partial Refund",
  OTHER_LAWFUL: "Other Lawful Resolution",
};

export const RETURN_DISPOSITION_LABELS: Record<ReturnItemDisposition, string> = {
  PENDING_INSPECTION: "Pending Inspection",
  RESTOCKED_SELLABLE: "Restocked (Sellable)",
  QUARANTINED_DAMAGED: "Quarantined (Damaged)",
  EXPIRED_WRITEOFF: "Expired / Write-off",
  NOT_RETURNED: "Not Returned",
};

export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  REQUESTED: "Requested",
  APPROVED: "Approved",
  AWAITING_INITIATION: "Awaiting Initiation",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
};

export const ORDER_ACTION_TARGET: Record<OrderLifecycleAction, OrderStatus> = {
  BEGIN_PROCESSING: "PROCESSING",
  MARK_PACKED: "PACKED",
  MARK_SHIPPED: "SHIPPED",
  CONFIRM_DELIVERY: "DELIVERED",
};

export const PAID_ELIGIBLE_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "PAID",
  "PARTIALLY_REFUNDED",
];

export function resolveOrderNextActions(input: {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  hasPendingCancellation: boolean;
  hasShipmentRecorded: boolean;
}): {
  action: OrderLifecycleAction;
  label: string;
  targetStatus: OrderStatus;
  blockedReason: string | null;
}[] {
  const isPaid = PAID_ELIGIBLE_PAYMENT_STATUSES.includes(input.paymentStatus);
  const actions: {
    action: OrderLifecycleAction;
    label: string;
    targetStatus: OrderStatus;
    blockedReason: string | null;
  }[] = [];

  if (!isPaid) return actions;

  const cancelHoldReason = input.hasPendingCancellation
    ? "A cancellation request is pending manual review. Resolve it or record an authorised exception before progressing fulfilment."
    : null;

  switch (input.orderStatus) {
    case "CONFIRMED":
      actions.push({
        action: "BEGIN_PROCESSING",
        label: "Begin Processing",
        targetStatus: "PROCESSING",
        blockedReason: cancelHoldReason,
      });
      break;
    case "PROCESSING":
      actions.push({
        action: "MARK_PACKED",
        label: "Mark as Packed",
        targetStatus: "PACKED",
        blockedReason: cancelHoldReason,
      });
      break;
    case "PACKED":
      actions.push({
        action: "MARK_SHIPPED",
        label: "Mark as Shipped",
        targetStatus: "SHIPPED",
        blockedReason:
          cancelHoldReason ??
          (!input.hasShipmentRecorded
            ? "Record courier and tracking/dispatch details before marking this order as shipped."
            : null),
      });
      break;
    case "SHIPPED":
    case "OUT_FOR_DELIVERY":
      actions.push({
        action: "CONFIRM_DELIVERY",
        label: "Confirm Delivery",
        targetStatus: "DELIVERED",
        blockedReason: null,
      });
      break;
    default:
      break;
  }

  return actions;
}

export const RETURN_CASE_ALLOWED_TRANSITIONS: Record<ReturnCaseStatus, readonly ReturnCaseStatus[]> = {
  RECEIVED: ["UNDER_REVIEW", "APPROVED", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["RESOLUTION_IN_PROGRESS", "RESOLVED"],
  RESOLUTION_IN_PROGRESS: ["RESOLVED"],
  REJECTED: [],
  RESOLVED: [],
};

export const REFUND_STATUS_ALLOWED_TRANSITIONS: Record<RefundStatus, readonly RefundStatus[]> = {
  REQUESTED: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["AWAITING_INITIATION", "CANCELLED"],
  AWAITING_INITIATION: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["COMPLETED", "FAILED"],
  FAILED: ["AWAITING_INITIATION", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};

/**
 * Validates customer-facing shipment tracking URLs.
 * Allows strictly http: or https: URLs with no embedded credentials or script schemes.
 */
export function validateSafeTrackingUrl(raw: string | null | undefined): {
  ok: true;
  url: string | null;
} | { ok: false; message: string } {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return { ok: true, url: null };
  if (trimmed.length > adminOrderLimits.trackingUrlMax) {
    return { ok: false, message: `Tracking URL must not exceed ${adminOrderLimits.trackingUrlMax} characters.` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, message: "Tracking URL must use http:// or https://." };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, message: "Tracking URL must not include credentials." };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, message: "Enter a valid http:// or https:// tracking URL." };
  }
}

/**
 * Standard Mon-Fri business-day addition in UTC for the approved 5-business-day
 * refund initiation policy deadline. Public bank/gazetted holidays are tracked operationally.
 */
export function addBusinessDays(start: Date, businessDays: number): Date {
  const result = new Date(start.getTime());
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    const day = result.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return result;
}

export function sanitizeOrderPlainText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

export type AdminOrderAddressDto = {
  recipientName: string;
  country: string;
  addressLine1: string;
  locality: string | null;
  landmark: string | null;
  postalCode: string;
  city: string;
  stateCode: string;
  stateName: string;
};

export type AdminOrderListItemDto = {
  id: string;
  orderReference: string;
  isPreviewFixtureOrder: boolean;
  customerDisplayName: string;
  customerEmail: string | null;
  customerMobile: string | null;
  createdAt: string;
  itemCount: number;
  finalPayableAmountInr: string;
  confirmedRefundedAmountInr: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  refundSummaryStatus: RefundStatus | "NONE" | "PARTIAL" | "FULL";
  hasPendingCancellation: boolean;
  hasOpenReturnCase: boolean;
};

export type AdminOrderListSummaryDto = {
  totalOrders: number;
  requiringProcessing: number;
  packedReadyToShip: number;
  pendingCancellations: number;
  openReturns: number;
  refundsRequiringAttention: number;
};

export type AdminOrderListResponseDto = {
  summary: AdminOrderListSummaryDto;
  items: AdminOrderListItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
  canViewCustomerPii: boolean;
};

export type AdminOrderItemDto = {
  id: string;
  variantId: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  sku: string;
  variationSummary: string | null;
  packageInformation: string | null;
  thumbnailUrl: string | null;
  quantity: number;
  hsnCode: string;
  gstRate: string;
  unitRegularPriceInr: string;
  unitEffectivePriceInr: string;
  lineGrossAmountInr: string;
  couponDiscountAllocatedInr: string;
  lineDiscountedGrossInr: string;
  taxableAmountInr: string;
  gstAmountInr: string;
  cgstAmountInr: string;
  sgstAmountInr: string;
  utgstAmountInr: string;
  igstAmountInr: string;
  unitShippingWeightGrams: string;
  lineShippingWeightGrams: string;
  alreadyClaimedReturnQty: number;
  alreadyRefundedQty: number;
  currentStockQuantity: number | null;
  manageStock: boolean;
};

export type AdminOrderShipmentDto = {
  id: string;
  courierName: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  dispatchDate: string | null;
  estimatedDeliveryDate: string | null;
  deliveredAt: string | null;
  notes: string | null;
  isManualEntry: boolean;
  isReplacementShipment: boolean;
  returnCaseId: string | null;
  recordedByEmail: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminOrderPaymentAttemptDto = {
  id: string;
  gateway: string;
  status: PaymentStatus;
  amountInr: string;
  currency: string;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  failureReason: string | null;
  stockDeductedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminOrderHistoryDto = {
  id: string;
  previousOrderStatus: OrderStatus | null;
  orderStatus: OrderStatus;
  previousPaymentStatus: PaymentStatus | null;
  paymentStatus: PaymentStatus;
  actorType: string;
  actorEmail: string | null;
  customerFacing: boolean;
  reason: string | null;
  createdAt: string;
};

export type AdminOrderNoteDto = {
  id: string;
  content: string;
  actorEmail: string | null;
  createdAt: string;
};

export type AdminOrderAddressCorrectionDto = {
  id: string;
  addressType: "DELIVERY" | "BILLING";
  originalSnapshot: AdminOrderAddressDto;
  correctedSnapshot: AdminOrderAddressDto;
  reason: string;
  actorEmail: string | null;
  createdAt: string;
};

export type AdminCancellationItemDto = {
  id: string;
  orderId: string;
  orderReference: string;
  isPreviewFixtureOrder: boolean;
  customerDisplayName: string;
  customerEmail: string | null;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  finalPayableAmountInr: string;
  scope: string;
  status: CancellationRequestStatus;
  reason: string;
  policyVersion: string | null;
  adminDecisionNote: string | null;
  reviewedByEmail: string | null;
  refundId: string | null;
  refundReference: string | null;
  requestedAt: string;
  reviewedAt: string | null;
};

export type AdminReturnCaseItemLineDto = {
  id: string;
  orderItemId: string;
  productName: string;
  sku: string;
  orderedQuantity: number;
  quantity: number;
  restockedQuantity: number;
  disposition: ReturnItemDisposition;
  notes: string | null;
};

export type AdminReturnCaseEventDto = {
  id: string;
  fromStatus: ReturnCaseStatus | null;
  toStatus: ReturnCaseStatus;
  note: string | null;
  actorEmail: string | null;
  createdAt: string;
};

export type AdminReturnCaseEvidenceDto = {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByType: string;
  createdAt: string;
};

export type AdminReturnCaseDto = {
  id: string;
  caseReference: string;
  orderId: string;
  orderReference: string;
  isPreviewFixture: boolean;
  customerDisplayName: string;
  customerEmail: string | null;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  issueCategory: ReturnIssueCategory;
  status: ReturnCaseStatus;
  resolutionType: ReturnResolutionType | null;
  customerReason: string;
  customerResolutionSummary: string | null;
  internalNotes: string | null;
  returnShippingPaidByRv: boolean;
  policyVersion: string | null;
  assignedAdminEmail: string | null;
  decidedByEmail: string | null;
  decidedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: AdminReturnCaseItemLineDto[];
  events: AdminReturnCaseEventDto[];
  evidence: AdminReturnCaseEvidenceDto[];
  replacementShipments: AdminOrderShipmentDto[];
  refunds: { id: string; refundReference: string; status: RefundStatus; requestedAmountInr: string }[];
};

export type AdminRefundHistoryDto = {
  id: string;
  fromStatus: RefundStatus | null;
  toStatus: RefundStatus;
  note: string | null;
  actorType: string;
  actorEmail: string | null;
  providerRef: string | null;
  createdAt: string;
};

export type AdminRefundDto = {
  id: string;
  refundReference: string;
  orderId: string;
  orderReference: string;
  isPreviewFixture: boolean;
  customerDisplayName: string;
  customerEmail: string | null;
  originalPaymentAmountInr: string;
  remainingRefundableAmountInr: string;
  refundType: RefundType;
  status: RefundStatus;
  requestedAmountInr: string;
  approvedAmountInr: string | null;
  confirmedRefundedAmountInr: string | null;
  currency: string;
  reason: string;
  providerRefundReference: string | null;
  failureReason: string | null;
  cancellationRequestId: string | null;
  returnCaseId: string | null;
  returnCaseReference: string | null;
  requestedAt: string;
  approvedAt: string | null;
  initiatedAt: string | null;
  initiationDeadlineAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  requestedByEmail: string | null;
  approvedByEmail: string | null;
  items: {
    id: string;
    orderItemId: string;
    productName: string;
    sku: string;
    quantity: number;
    allocatedAmountInr: string;
  }[];
  history: AdminRefundHistoryDto[];
};

export type AdminOrderDetailDto = {
  id: string;
  orderReference: string;
  source: "CART" | "BUY_NOW";
  isPreviewFixtureOrder: boolean;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: string;
  createdAt: string;
  updatedAt: string;
  reservationExpiresAt: string;
  confirmedAt: string | null;
  paidAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  acceptedPolicies: {
    termsVersion: string;
    privacyPolicyVersion: string;
    shippingPolicyVersion: string | null;
    returnRefundPolicyVersion: string | null;
    acknowledgedAt: string;
  };
  customer: {
    fullName: string;
    email: string | null;
    mobile: string | null;
    piiRedacted: boolean;
  };
  deliveryAddress: AdminOrderAddressDto | null;
  billingAddress: AdminOrderAddressDto | null;
  addressCorrections: AdminOrderAddressCorrectionDto[];
  gst: {
    requested: boolean;
    businessLegalName: string | null;
    gstin: string | null;
  };
  pricing: {
    productSubtotalInr: string;
    includedSaleSavingsInr: string;
    couponCode: string | null;
    couponDiscountInr: string;
    discountedProductTotalInr: string;
    productTaxableAmountInr: string;
    productTaxAmountInr: string;
    taxSupplyType: TaxSupplyType;
    cgstAmountInr: string;
    sgstAmountInr: string;
    utgstAmountInr: string;
    igstAmountInr: string;
    supplierStateCode: string | null;
    placeOfSupplyStateCode: string;
    totalShippingWeightGrams: string;
    shippingSlabMinGrams: number;
    shippingSlabMaxGrams: number;
    shippingChargeInr: string;
    finalPayableAmountInr: string;
    confirmedRefundedTotalInr: string;
    approvedUncompletedRefundTotalInr: string;
    remainingRefundableInr: string;
    netCollectedCalculable: boolean;
    netCollectedAmountInr: string | null;
    hasUnknownLegacyPartialRefund: boolean;
  };
  couponRedemption: {
    code: string | null;
    status: "APPLIED" | "REDEEMED" | "RELEASED";
    discountAmountInr: string;
  } | null;
  items: AdminOrderItemDto[];
  paymentAttempts: AdminOrderPaymentAttemptDto[];
  shipments: AdminOrderShipmentDto[];
  statusHistory: AdminOrderHistoryDto[];
  notes: AdminOrderNoteDto[];
  cancellationRequests: AdminCancellationItemDto[];
  returnCases: AdminReturnCaseDto[];
  refunds: AdminRefundDto[];
  nextActions: ReturnType<typeof resolveOrderNextActions>;
  notificationEvents: {
    id: string;
    eventType: string;
    status: string;
    createdAt: string;
  }[];
};
