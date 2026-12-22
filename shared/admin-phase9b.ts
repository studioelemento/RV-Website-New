import type {
  OrderStatus,
  PaymentStatus,
  TaxSupplyType,
} from "./orders";
import type { CancellationRequestStatus } from "./orders";
import type { ReturnCaseStatus, ReturnIssueCategory, RefundStatus } from "./admin-orders";

export const BUSINESS_TIMEZONE = "Asia/Kolkata";
export const IST_OFFSET_MS = 330 * 60_000;
export const DEFAULT_WORKDAYS_MASK = 31; // Mon(1) + Tue(2) + Wed(4) + Thu(8) + Fri(16)

export type BusinessRegistrationCategory =
  | "UNSPECIFIED"
  | "REGULAR"
  | "COMPOSITION"
  | "UNREGISTERED";

export type InvoiceDocumentStatus = "DRAFT" | "ISSUED" | "CANCELLED";
export type CreditNoteKind = "GST_CREDIT_NOTE" | "COMMERCIAL_ADJUSTMENT";
export type CreditNoteStatus = "DRAFT" | "ISSUED" | "CANCELLED";

export type ReportType =
  | "sales"
  | "orders"
  | "products"
  | "customers"
  | "taxes"
  | "inventory";

export type ReportDatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "this_month"
  | "custom";

export type ReportExportFormat = "csv" | "xlsx" | "pdf";

/** Convert a UTC Date into YYYY-MM-DD in Asia/Kolkata. */
export function toIstDateKey(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Resolve Indian Financial Year (April 1 – March 31) in Asia/Kolkata.
 * Returns e.g. "2026-27" and short code "2627".
 */
export function resolveIndianFinancialYear(date: Date): {
  label: string;
  shortCode: string;
  startDate: string;
  endDate: string;
} {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1; // 1..12
  const fyStartYear = month >= 4 ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  const endTwo = String(fyEndYear).slice(-2);
  const startTwo = String(fyStartYear).slice(-2);
  return {
    label: `${fyStartYear}-${endTwo}`,
    shortCode: `${startTwo}${endTwo}`,
    startDate: `${fyStartYear}-04-01`,
    endDate: `${fyEndYear}-03-31`,
  };
}

/**
 * Statutory credit note tax-reduction deadline per CGST Section 34(2):
 * 30th November following the end of the financial year in which the original supply was made
 * (or date of filing Annual Return GSTR-9, whichever is earlier — not tracked inside this app).
 */
export function resolveCreditNoteStatutoryDeadline(originalInvoiceDate: Date): Date {
  const fy = resolveIndianFinancialYear(originalInvoiceDate);
  const fyStartYear = Number(fy.label.slice(0, 4));
  // 30 Nov of (fyStartYear + 1) at 23:59:59 IST = 18:29:59 UTC
  return new Date(Date.UTC(fyStartYear + 1, 10, 30, 18, 29, 59, 999));
}

/**
 * Formats a Rule 46(b) CGST compliant serial number (<= 16 chars, [A-Za-z0-9-/] only).
 * Example: prefix "RVB/I", shortCode "2627", seq 1 -> "RVB/I/2627/0001" (15 chars).
 */
export function formatRule46DocumentNumber(
  seriesPrefix: string,
  fyShortCode: string,
  sequenceNumber: number,
): { ok: true; documentNumber: string } | { ok: false; message: string } {
  const cleanPrefix = seriesPrefix.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9/-]{0,5}$/.test(cleanPrefix)) {
    return {
      ok: false,
      message: "Series prefix must be 1–6 characters using only A-Z, 0-9, hyphen (-), or slash (/).",
    };
  }
  const padded = String(Math.floor(sequenceNumber)).padStart(4, "0");
  const candidate = `${cleanPrefix}/${fyShortCode}/${padded}`;
  if (candidate.length > 16) {
    return {
      ok: false,
      message: `Generated document number "${candidate}" exceeds the 16-character CGST Rule 46(b) limit.`,
    };
  }
  if (!/^[A-Z0-9/-]{1,16}$/.test(candidate)) {
    return { ok: false, message: "Document number contains disallowed characters." };
  }
  return { ok: true, documentNumber: candidate };
}

/**
 * Reusable configurable business-day addition in Asia/Kolkata.
 * workdaysMask: bit 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun.
 */
export function addBusinessDaysWithCalendar(
  start: Date,
  businessDays: number,
  config: {
    workdaysMask: number;
    holidayDates: ReadonlySet<string>;
  },
): Date {
  const mask = config.workdaysMask >= 1 && config.workdaysMask <= 127 ? config.workdaysMask : DEFAULT_WORKDAYS_MASK;
  let remaining = Math.max(0, Math.floor(businessDays));
  let cursor = new Date(start.getTime());
  let guard = 0;
  while (remaining > 0 && guard < 3660) {
    guard += 1;
    cursor = new Date(cursor.getTime() + 24 * 60 * 60_000);
    const ist = new Date(cursor.getTime() + IST_OFFSET_MS);
    const jsDay = ist.getUTCDay(); // 0=Sun..6=Sat
    const maskBit = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
    const dateKey = toIstDateKey(cursor);
    if ((mask & (1 << maskBit)) !== 0 && !config.holidayDates.has(dateKey)) {
      remaining -= 1;
    }
  }
  return cursor;
}

/** Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR). */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function normalizeGuestCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeGuestCustomerPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return phone.trim();
}

// ───────── DTOs ─────────

export type BusinessHolidayDto = {
  id: string;
  holidayDate: string;
  name: string;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
};

export type BusinessCalendarSettingsDto = {
  timezone: string;
  workdaysMask: number;
  dispatchMinBusinessDays: number;
  dispatchMaxBusinessDays: number;
  refundInitiationBusinessDays: number;
  updatedByEmail: string | null;
  updatedAt: string;
  holidays: BusinessHolidayDto[];
};

export type SupplierInvoiceSettingsDto = {
  legalBusinessName: string | null;
  tradingName: string | null;
  registeredAddressLine1: string | null;
  registeredAddressLine2: string | null;
  city: string | null;
  stateCode: string | null;
  stateName: string | null;
  postalCode: string | null;
  gstin: string | null;
  pan: string | null;
  registrationCategory: BusinessRegistrationCategory;
  contactEmail: string | null;
  contactPhone: string | null;
  websiteUrl: string | null;
  invoiceSeriesPrefix: string;
  creditNoteSeriesPrefix: string;
  eInvoicingApplicable: boolean;
  hsnMinDigits: number;
  footerNote: string | null;
  issuanceEnabled: boolean;
  verifiedByOwnerAt: string | null;
  logoPath: string | null;
  updatedByEmail: string | null;
  updatedAt: string;
  missingRequiredForIssuance: string[];
  readyForGenuineIssuance: boolean;
};

export type CustomerListItemDto = {
  identityKey: string;
  customerKeyEncoded: string;
  displayName: string;
  email: string | null;
  mobile: string | null;
  customerType: "PURCHASING" | "UNPAID_ONLY";
  totalOrders: number;
  verifiedPurchaseCount: number;
  unpaidOrderCount: number;
  grossPaidInr: string;
  confirmedRefundsInr: string;
  netSpendingInr: string | null;
  netSpendingCalculable: boolean;
  firstPurchaseAt: string | null;
  lastPurchaseAt: string | null;
  lastOrderAt: string;
  marketingConsentStatus: "CONSENTED" | "WITHDRAWN" | "NO_CONSENT" | "NOT_RECORDED";
  hasPotentialDuplicatePhone: boolean;
  piiRedacted: boolean;
};

export type CustomerListResponseDto = {
  summary: {
    totalContacts: number;
    purchasingCustomers: number;
    unpaidOnlyContacts: number;
    consentedContacts: number;
    returningCustomers: number;
  };
  items: CustomerListItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
  canViewPii: boolean;
};

export type CustomerAddressDto = {
  type: "DELIVERY" | "BILLING";
  recipientName: string;
  addressLine1: string;
  locality: string | null;
  landmark: string | null;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
  lastUsedAt: string;
  orderReference: string;
};

export type CustomerConsentRecordDto = {
  id: string;
  consented: boolean;
  source: string;
  wordingVersion: string;
  wordingText: string;
  orderReference: string | null;
  consentedAt: string | null;
  withdrawnAt: string | null;
  createdAt: string;
};

export type CustomerProfileDetailDto = {
  identityKey: string;
  customerKeyEncoded: string;
  displayName: string;
  snapshotDisplayName: string;
  email: string | null;
  mobile: string | null;
  phoneOverride: string | null;
  internalNote: string | null;
  businessLegalName: string | null;
  gstin: string | null;
  customerType: "PURCHASING" | "UNPAID_ONLY";
  piiRedacted: boolean;
  fixtureMode: boolean;
  hasPotentialDuplicatePhone: boolean;
  metrics: {
    totalOrders: number;
    verifiedPurchaseCount: number;
    unpaidOrderCount: number;
    firstPurchaseAt: string | null;
    lastPurchaseAt: string | null;
    verifiedPurchaseTotalInr: string;
    confirmedRefundsTotalInr: string;
    netSpendingInr: string | null;
    netSpendingCalculable: boolean;
    averageOrderValueInr: string | null;
    hasUnknownLegacyPartialRefund: boolean;
  };
  orders: {
    id: string;
    orderReference: string;
    createdAt: string;
    paidAt: string | null;
    orderStatus: OrderStatus;
    paymentStatus: PaymentStatus;
    finalPayableAmountInr: string;
    confirmedRefundedAmountInr: string;
    itemCount: number;
  }[];
  addresses: CustomerAddressDto[];
  cancellations: {
    id: string;
    orderId: string;
    orderReference: string;
    status: CancellationRequestStatus;
    reason: string;
    requestedAt: string;
  }[];
  returns: {
    id: string;
    caseReference: string;
    orderId: string;
    orderReference: string;
    issueCategory: ReturnIssueCategory;
    status: ReturnCaseStatus;
    createdAt: string;
  }[];
  refunds: {
    id: string;
    refundReference: string;
    orderId: string;
    orderReference: string;
    status: RefundStatus;
    requestedAmountInr: string;
    confirmedRefundedAmountInr: string | null;
    requestedAt: string;
  }[];
  consentStatus: "CONSENTED" | "WITHDRAWN" | "NO_CONSENT" | "NOT_RECORDED";
  consentHistory: CustomerConsentRecordDto[];
  activity: {
    at: string;
    label: string;
    detail: string;
  }[];
};

export type TaxInvoiceItemDto = {
  id: string;
  orderItemId: string;
  productName: string;
  sku: string;
  hsnCode: string;
  unitLabel: string;
  quantity: number;
  unitPriceInr: string;
  discountAllocatedInr: string;
  taxableAmountInr: string;
  gstRate: string;
  cgstAmountInr: string;
  sgstAmountInr: string;
  utgstAmountInr: string;
  igstAmountInr: string;
  gstAmountInr: string;
  lineTotalInr: string;
  alreadyCreditedQty: number;
  alreadyCreditedAmountInr: string;
};

export type CreditNoteDto = {
  id: string;
  documentNumber: string;
  financialYear: string;
  invoiceId: string;
  invoiceDocumentNumber: string;
  orderId: string;
  orderReference: string;
  returnCaseId: string | null;
  refundId: string | null;
  kind: CreditNoteKind;
  status: CreditNoteStatus;
  isPreviewFixture: boolean;
  issueDate: string;
  originalInvoiceDate: string;
  statutoryDeadlineDate: string | null;
  taxReductionEligible: boolean;
  reason: string;
  currency: string;
  taxableAdjustmentInr: string;
  cgstAdjustmentInr: string;
  sgstAdjustmentInr: string;
  utgstAdjustmentInr: string;
  igstAdjustmentInr: string;
  totalTaxAdjustmentInr: string;
  creditNoteTotalInr: string;
  issuedByEmail: string | null;
  items: {
    id: string;
    invoiceItemId: string;
    productName: string;
    sku: string;
    hsnCode: string;
    quantity: number;
    taxableAdjustmentInr: string;
    cgstAdjustmentInr: string;
    sgstAdjustmentInr: string;
    utgstAdjustmentInr: string;
    igstAdjustmentInr: string;
    gstAdjustmentInr: string;
    lineTotalAdjustmentInr: string;
  }[];
  history: { id: string; action: string; note: string | null; actorEmail: string | null; createdAt: string }[];
};

export type TaxInvoiceDto = {
  id: string;
  documentNumber: string;
  financialYear: string;
  seriesPrefix: string;
  sequenceNumber: number;
  orderId: string;
  orderReference: string;
  status: InvoiceDocumentStatus;
  isPreviewFixture: boolean;
  issueDate: string;
  currency: string;
  placeOfSupplyStateCode: string;
  placeOfSupplyStateName: string;
  taxSupplyType: TaxSupplyType;
  supplier: Record<string, unknown>;
  recipient: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
  deliveryAddress: Record<string, unknown>;
  productSubtotalInr: string;
  couponDiscountInr: string;
  productTaxableAmountInr: string;
  cgstAmountInr: string;
  sgstAmountInr: string;
  utgstAmountInr: string;
  igstAmountInr: string;
  productTaxAmountInr: string;
  shippingChargeInr: string;
  invoiceTotalInr: string;
  shippingTaxTreatmentNote: string;
  issuedByEmail: string | null;
  notes: string | null;
  items: TaxInvoiceItemDto[];
  creditNotes: CreditNoteDto[];
  history: { id: string; action: string; note: string | null; actorEmail: string | null; createdAt: string }[];
};

export type ReportRangeInfo = {
  preset: ReportDatePreset;
  fromDate: string;
  toDate: string;
  timezone: string;
  fixtureMode: boolean;
};

export type SalesReportDto = {
  range: ReportRangeInfo;
  originalPurchaseCohort: {
    verifiedPaidOrders: number;
    grossCustomerPaymentsInr: string;
    confirmedRefundsAgainstCohortInr: string;
    netCollectedPaymentsInr: string | null;
    netCalculable: boolean;
    hasUnknownLegacyPartialRefund: boolean;
    merchandiseGrossInr: string;
    couponDiscountsInr: string;
    taxableValueInr: string;
    gstIncludedInr: string;
    shippingChargesInr: string;
    note: string;
  };
  paymentAndRefundActivity: {
    paymentsCount: number;
    verifiedPaymentsInr: string;
    completedRefundsCount: number;
    confirmedRefundsCompletedInr: string;
    netPaymentActivityInr: string;
    merchandiseGrossInr: string;
    couponDiscountsInr: string;
    gstIncludedInr: string;
    shippingChargesInr: string;
    note: string;
  };
  dailySeries: {
    date: string;
    cohortPaymentsInr: string;
    activityPaymentsInr: string;
    activityRefundsInr: string;
    ordersCount: number;
  }[];
};

export type OrderReportDto = {
  range: ReportRangeInfo;
  summary: {
    totalPlaced: number;
    verifiedPaid: number;
    unpaidOrFailed: number;
    cancelled: number;
    expired: number;
    returned: number;
    delivered: number;
    returnCasesOpened: number;
    refundsRequested: number;
    refundsCompleted: number;
    avgHoursToDispatch: number | null;
    avgHoursToDelivery: number | null;
  };
  statusBreakdown: { status: string; label: string; count: number }[];
  rows: {
    orderReference: string;
    createdAt: string;
    orderStatus: string;
    paymentStatus: string;
    finalPayableAmountInr: string;
    confirmedRefundedInr: string;
    hoursToDispatch: number | null;
    hoursToDelivery: number | null;
  }[];
};

export type ProductReportDto = {
  range: ReportRangeInfo;
  totals: {
    unitsSold: number;
    returnedQty: number;
    merchandiseSalesInr: string;
    discountAllocatedInr: string;
    confirmedRefundAllocatedInr: string;
  };
  items: {
    variantId: string;
    sku: string;
    productName: string;
    variationSummary: string | null;
    unitsSold: number;
    returnedQty: number;
    grossSalesInr: string;
    discountAllocatedInr: string;
    discountedSalesInr: string;
    confirmedRefundAllocatedInr: string;
    orderCount: number;
  }[];
};

export type CustomerReportDto = {
  range: ReportRangeInfo;
  summary: {
    uniquePurchasingCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    verifiedSpendingInr: string;
    confirmedRefundsInr: string;
    averageOrderValueInr: string | null;
  };
  items: {
    displayName: string;
    email: string | null;
    segment: "NEW" | "RETURNING";
    orderCount: number;
    verifiedSpendingInr: string;
    confirmedRefundsInr: string;
    lastPurchaseAt: string;
  }[];
};

export type TaxReportDto = {
  range: ReportRangeInfo;
  disclaimer: string;
  summary: {
    invoiceCount: number;
    creditNoteCount: number;
    taxableSalesInr: string;
    discountsInr: string;
    cgstInr: string;
    sgstInr: string;
    utgstInr: string;
    igstInr: string;
    totalTaxInr: string;
    creditNoteTaxAdjustmentInr: string;
  };
  byHsnAndRate: {
    hsnCode: string;
    gstRate: string;
    quantity: number;
    taxableInr: string;
    cgstInr: string;
    sgstInr: string;
    utgstInr: string;
    igstInr: string;
    totalTaxInr: string;
  }[];
  documents: {
    documentType: "TAX_INVOICE" | "CREDIT_NOTE";
    documentNumber: string;
    orderReference: string;
    issueDate: string;
    taxableInr: string;
    taxInr: string;
    totalInr: string;
    taxReductionEligible: boolean;
  }[];
};

export type InventoryReportDto = {
  range: ReportRangeInfo;
  summary: {
    totalSkus: number;
    lowStockCount: number;
    outOfStockCount: number;
    unconfiguredCount: number;
    totalPhysicalUnits: number;
    totalActiveReserved: number;
    totalAvailableUnits: number;
    restockedInPeriod: number;
    damagedOrNonSellableInPeriod: number;
  };
  items: {
    variantId: string;
    sku: string;
    productName: string;
    manageStock: boolean;
    stockQuantity: number | null;
    reservedQuantity: number;
    availableQuantity: number | null;
    lowStockThreshold: number | null;
    status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "UNCONFIGURED";
  }[];
  recentMovements: {
    id: string;
    sku: string;
    productName: string;
    type: string;
    quantityDelta: number;
    reason: string | null;
    createdAt: string;
  }[];
};
