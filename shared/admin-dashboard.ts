export const DASHBOARD_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
export const MAX_CUSTOM_DASHBOARD_RANGE_DAYS = 366;

export type DashboardDatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "this_month"
  | "custom";

export const dashboardPresetLabels: Record<DashboardDatePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  this_month: "This month",
  custom: "Custom range",
};

export type DashboardGranularity = "daily" | "weekly" | "monthly";

export type ResolvedDashboardRange = {
  preset: DashboardDatePreset;
  timezone: typeof DASHBOARD_TIMEZONE;
  fromDate: string; // YYYY-MM-DD in Asia/Kolkata
  toDate: string; // YYYY-MM-DD in Asia/Kolkata
  startUtc: Date;
  endUtc: Date;
  previousFromDate: string;
  previousToDate: string;
  previousStartUtc: Date;
  previousEndUtc: Date;
  dayCount: number;
  granularity: DashboardGranularity;
};

function toIstCalendarParts(utcDate: Date): { year: number; month: number; day: number } {
  const shifted = new Date(utcDate.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function formatIsoDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseStrictCalendarDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() + 1 !== month
    || check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function istDayStartUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function istDayEndUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

function shiftCalendarDate(
  parts: { year: number; month: number; day: number },
  deltaDays: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day) + deltaDays * DAY_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function resolveDashboardDateRange(
  input: {
    preset?: string | null;
    from?: string | null;
    to?: string | null;
  },
  now = new Date(),
):
  | { ok: true; range: ResolvedDashboardRange }
  | { ok: false; message: string } {
  const rawPreset = (input.preset?.trim() || "30d") as DashboardDatePreset;
  if (!(rawPreset in dashboardPresetLabels)) {
    return { ok: false, message: "Unsupported reporting date preset." };
  }

  const todayIst = toIstCalendarParts(now);
  let fromParts: { year: number; month: number; day: number };
  let toParts: { year: number; month: number; day: number };

  switch (rawPreset) {
    case "today":
      fromParts = todayIst;
      toParts = todayIst;
      break;
    case "yesterday": {
      const y = shiftCalendarDate(todayIst, -1);
      fromParts = y;
      toParts = y;
      break;
    }
    case "7d":
      fromParts = shiftCalendarDate(todayIst, -6);
      toParts = todayIst;
      break;
    case "30d":
      fromParts = shiftCalendarDate(todayIst, -29);
      toParts = todayIst;
      break;
    case "90d":
      fromParts = shiftCalendarDate(todayIst, -89);
      toParts = todayIst;
      break;
    case "this_month":
      fromParts = { year: todayIst.year, month: todayIst.month, day: 1 };
      toParts = todayIst;
      break;
    case "custom": {
      const parsedFrom = input.from ? parseStrictCalendarDate(input.from) : null;
      const parsedTo = input.to ? parseStrictCalendarDate(input.to) : null;
      if (!parsedFrom || !parsedTo) {
        return { ok: false, message: "Custom date range requires valid YYYY-MM-DD start and end dates." };
      }
      fromParts = parsedFrom;
      toParts = parsedTo;
      break;
    }
  }

  const startUtc = istDayStartUtc(fromParts.year, fromParts.month, fromParts.day);
  const endUtc = istDayEndUtc(toParts.year, toParts.month, toParts.day);

  if (startUtc > endUtc) {
    return { ok: false, message: "Start date must be on or before end date." };
  }

  const dayCount =
    Math.round(
      (Date.UTC(toParts.year, toParts.month - 1, toParts.day) -
        Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day)) /
        DAY_MS,
    ) + 1;

  if (dayCount > MAX_CUSTOM_DASHBOARD_RANGE_DAYS) {
    return {
      ok: false,
      message: `Reporting date range cannot exceed ${MAX_CUSTOM_DASHBOARD_RANGE_DAYS} days.`,
    };
  }

  const prevToParts = shiftCalendarDate(fromParts, -1);
  const prevFromParts = shiftCalendarDate(fromParts, -dayCount);

  const granularity: DashboardGranularity =
    dayCount <= 31 ? "daily" : dayCount <= 95 ? "weekly" : "monthly";

  return {
    ok: true,
    range: {
      preset: rawPreset,
      timezone: DASHBOARD_TIMEZONE,
      fromDate: formatIsoDateParts(fromParts.year, fromParts.month, fromParts.day),
      toDate: formatIsoDateParts(toParts.year, toParts.month, toParts.day),
      startUtc,
      endUtc,
      previousFromDate: formatIsoDateParts(prevFromParts.year, prevFromParts.month, prevFromParts.day),
      previousToDate: formatIsoDateParts(prevToParts.year, prevToParts.month, prevToParts.day),
      previousStartUtc: istDayStartUtc(prevFromParts.year, prevFromParts.month, prevFromParts.day),
      previousEndUtc: istDayEndUtc(prevToParts.year, prevToParts.month, prevToParts.day),
      dayCount,
      granularity,
    },
  };
}

export function computeGrowthPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function istDateKey(utcDate: Date): string {
  const parts = toIstCalendarParts(utcDate);
  return formatIsoDateParts(parts.year, parts.month, parts.day);
}

export type DashboardNetSalesKpiDto = {
  netSalesInr: number | null;
  previousNetSalesInr: number | null;
  netSalesCalculable: boolean;
  growthPercent: number | null;
  merchandiseGrossInr: number | null;
  merchandiseExGstInr: number | null;
  gstIncludedInr: number | null;
  shippingCollectedInr: number | null;
  couponDiscountsInr: number | null;
  refundedTotalInr: number;
  totalCustomerPaymentsInr: number;
  netCollectedPaymentsInr: number | null;
  paidOrderCount: number;
  refundedOrderCount: number;
  partialRefundOrderCount: number;
  hasPartialRefundLimitation: boolean;
  reportingSemanticsNote: string;
};

export type DashboardOrdersKpiDto = {
  totalPlacedOrders: number;
  previousTotalPlacedOrders: number;
  growthPercent: number | null;
  paidOrders: number;
  awaitingPaymentOrders: number;
  cancelledOrExpiredOrders: number;
};

export type DashboardCustomersKpiDto = {
  uniqueCustomers: number;
  previousUniqueCustomers: number;
  growthPercent: number | null;
  paidCustomers: number;
  excludedRefundedCustomers: number;
  deduplicationRule: string;
};

export type DashboardEnquiriesKpiDto = {
  totalEnquiries: number;
  previousTotalEnquiries: number;
  growthPercent: number | null;
  newEnquiriesInPeriod: number;
};

export type DashboardSalesBucketDto = {
  key: string;
  label: string;
  revenueInr: number | null;
  orderCount: number;
};

export type DashboardOrderStatusSliceDto = {
  key: string;
  label: string;
  count: number;
  tone: "neutral" | "success" | "warning" | "danger" | "info";
};

export type DashboardPendingActionDto = {
  id: string;
  label: string;
  count: number;
  href: string;
  moduleAvailable: boolean;
  plannedPhase: string;
  tone: "neutral" | "warning" | "info";
};

export type DashboardTopProductDto = {
  productId: string;
  productName: string;
  productSlug: string;
  thumbnailUrl: string | null;
  unitsSold: number;
  merchandiseRevenueInr: number;
};

export type DashboardInventorySummaryDto = {
  lowStockCount: number;
  outOfStockCount: number;
  stockNotConfiguredCount: number;
  purchaseDisabledCount: number;
  notManagedCount: number;
  items: {
    variantId: string;
    productName: string;
    sku: string;
    availableStock: number | null;
    lowStockThreshold: number | null;
    status: "LOW_STOCK" | "OUT_OF_STOCK" | "STOCK_NOT_CONFIGURED" | "PURCHASE_DISABLED" | "NOT_MANAGED";
  }[];
};

export type DashboardRecentOrderDto = {
  orderReference: string;
  customerName: string;
  createdAt: string;
  finalPayableAmountInr: number;
  paymentStatus: string;
  orderStatus: string;
};

export type DashboardEnquiryOverviewDto = {
  actionableNewCount: number;
  divisionBreakdown: {
    key: string;
    label: string;
    count: number;
  }[];
  recent: {
    reference: string;
    displayName: string;
    categoryLabel: string;
    createdAt: string;
    status: string;
  }[];
};

export type DashboardQuickActionDto = {
  id: string;
  label: string;
  href: string;
  moduleAvailable: boolean;
  plannedPhase: string;
};

export type AdminDashboardPayloadDto = {
  fixtureMode: boolean;
  range: {
    preset: DashboardDatePreset;
    timezone: string;
    fromDate: string;
    toDate: string;
    previousFromDate: string;
    previousToDate: string;
    dayCount: number;
    granularity: DashboardGranularity;
  };
  kpis: {
    netSales: DashboardNetSalesKpiDto | null;
    orders: DashboardOrdersKpiDto | null;
    customers: DashboardCustomersKpiDto | null;
    enquiries: DashboardEnquiriesKpiDto | null;
  };
  salesSeries: {
    granularity: DashboardGranularity;
    canViewRevenue: boolean;
    canViewVolume: boolean;
    netRevenueCalculable: boolean;
    partialRefundOrderCount: number;
    buckets: DashboardSalesBucketDto[];
  } | null;
  orderStatusBreakdown: {
    totalOrders: number;
    slices: DashboardOrderStatusSliceDto[];
  } | null;
  pendingActions: DashboardPendingActionDto[];
  topProducts: {
    byUnits: DashboardTopProductDto[];
    byRevenue: DashboardTopProductDto[];
  } | null;
  inventoryAlerts: DashboardInventorySummaryDto | null;
  recentOrders: DashboardRecentOrderDto[] | null;
  enquiryOverview: DashboardEnquiryOverviewDto | null;
  quickActions: DashboardQuickActionDto[];
};
