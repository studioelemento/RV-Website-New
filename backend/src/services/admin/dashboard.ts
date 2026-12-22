import "server-only";
import {
  computeGrowthPercent,
  istDateKey,
  type AdminDashboardPayloadDto,
  type DashboardEnquiryOverviewDto,
  type DashboardInventorySummaryDto,
  type DashboardOrderStatusSliceDto,
  type DashboardPendingActionDto,
  type DashboardQuickActionDto,
  type DashboardSalesBucketDto,
  type DashboardTopProductDto,
  type ResolvedDashboardRange,
} from "@shared/admin-dashboard";
import type { AdminProfileDto } from "@shared/admin";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { getPrisma } from "@/db/client";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { catalogueMedia } from "@/services/catalogue/media";

const DAY_MS = 24 * 60 * 60_000;
const IST_OFFSET_MS = 330 * 60_000;
const PREVIEW_BRAND_SLUG = "preview-fixture-catalogue";
const FIXTURE_ENQUIRY_PREFIX = "[PHASE7C-FIXTURE]";

function toPaise(amount: Prisma.Decimal | number | string | null | undefined): number {
  if (amount === null || amount === undefined) return 0;
  return Math.round(Number(amount) * 100);
}

function paiseToInr(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

const ENQUIRY_CATEGORY_LABELS: Record<string, string> = {
  INDUSTRIAL_FASTENERS_BEARINGS: "Industrial Fasteners & Bearings",
  EDUCATIONAL_TOYS: "Educational Toys",
  FMCG_HEALTH_ESSENTIALS: "FMCG & Health Essentials",
  DISTRIBUTION_PARTNERSHIPS: "Distribution & Partnerships",
  PRODUCT_ORDER_SUPPORT: "Product & Order Support",
  GENERAL: "General",
};

const ORDER_STATUS_BUCKETS: readonly {
  key: string;
  label: string;
  statuses: readonly string[];
  tone: DashboardOrderStatusSliceDto["tone"];
}[] = [
  { key: "awaiting_payment", label: "Awaiting payment", statuses: ["PENDING_PAYMENT"], tone: "warning" },
  { key: "confirmed_processing", label: "Confirmed & processing", statuses: ["CONFIRMED", "PROCESSING"], tone: "info" },
  { key: "packed", label: "Packed", statuses: ["PACKED"], tone: "info" },
  { key: "shipped", label: "Shipped", statuses: ["SHIPPED", "OUT_FOR_DELIVERY"], tone: "info" },
  { key: "delivered", label: "Delivered", statuses: ["DELIVERED"], tone: "success" },
  { key: "cancelled", label: "Cancelled & expired", statuses: ["CANCELLED", "EXPIRED"], tone: "danger" },
  { key: "returned", label: "Returned", statuses: ["RETURNED"], tone: "neutral" },
];

type BucketDef = {
  key: string;
  label: string;
  revenuePaise: number;
  orderCount: number;
  hasPartialRefund: boolean;
};

function formatShortIstDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" }).format(dt);
}

function formatShortIstMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(dt);
}

function buildTimeBuckets(range: ResolvedDashboardRange): {
  buckets: BucketDef[];
  resolveKey: (utcDate: Date) => string;
} {
  const map = new Map<string, BucketDef>();

  if (range.granularity === "daily") {
    let cursor = new Date(`${range.fromDate}T00:00:00.000Z`).getTime();
    const end = new Date(`${range.toDate}T00:00:00.000Z`).getTime();
    while (cursor <= end) {
      const iso = new Date(cursor).toISOString().slice(0, 10);
      map.set(iso, { key: iso, label: formatShortIstDay(iso), revenuePaise: 0, orderCount: 0, hasPartialRefund: false });
      cursor += DAY_MS;
    }
    return {
      buckets: Array.from(map.values()),
      resolveKey: (utcDate) => istDateKey(utcDate),
    };
  }

  if (range.granularity === "weekly") {
    const startMs = new Date(`${range.fromDate}T00:00:00.000Z`).getTime();
    const endMs = new Date(`${range.toDate}T00:00:00.000Z`).getTime();
    const weekOfIso = (iso: string): string => {
      const dt = new Date(`${iso}T00:00:00.000Z`);
      const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(dt.getTime() + diffToMonday * DAY_MS);
      return monday.toISOString().slice(0, 10);
    };

    let cursor = startMs;
    while (cursor <= endMs) {
      const iso = new Date(cursor).toISOString().slice(0, 10);
      const wk = weekOfIso(iso);
      if (!map.has(wk)) {
        map.set(wk, { key: wk, label: `Wk ${formatShortIstDay(wk)}`, revenuePaise: 0, orderCount: 0, hasPartialRefund: false });
      }
      cursor += DAY_MS;
    }
    return {
      buckets: Array.from(map.values()),
      resolveKey: (utcDate) => weekOfIso(istDateKey(utcDate)),
    };
  }

  // Monthly
  const [startY, startM] = range.fromDate.split("-").map(Number);
  const [endY, endM] = range.toDate.split("-").map(Number);
  let y = startY;
  let m = startM;
  while (y < endY || (y === endY && m <= endM)) {
    const ym = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
    map.set(ym, { key: ym, label: formatShortIstMonth(ym), revenuePaise: 0, orderCount: 0, hasPartialRefund: false });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return {
    buckets: Array.from(map.values()),
    resolveKey: (utcDate) => {
      const shifted = new Date(utcDate.getTime() + IST_OFFSET_MS);
      return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
    },
  };
}

function summarizePaidOrders(
  rows: readonly {
    paymentStatus: string;
    discountedProductTotalInr: Prisma.Decimal;
    productTaxableAmountInr: Prisma.Decimal;
    productTaxAmountInr: Prisma.Decimal;
    shippingChargeInr: Prisma.Decimal;
    couponDiscountInr: Prisma.Decimal;
    finalPayableAmountInr: Prisma.Decimal;
    refunds?: readonly {
      status: string;
      confirmedRefundedAmountInr: Prisma.Decimal | null;
      approvedAmountInr: Prisma.Decimal | null;
      requestedAmountInr: Prisma.Decimal;
    }[];
  }[],
) {
  let netSalesPaise = 0;
  let merchandiseGrossPaise = 0;
  let merchandiseExGstPaise = 0;
  let gstIncludedPaise = 0;
  let shippingCollectedPaise = 0;
  let couponDiscountsPaise = 0;
  let refundedTotalPaise = 0;
  let totalCustomerPaymentsPaise = 0;
  let paidOrderCount = 0;
  let refundedOrderCount = 0;
  let partialRefundOrderCount = 0;
  let unknownPartialRefundCount = 0;

  for (const row of rows) {
    const payable = toPaise(row.finalPayableAmountInr);
    totalCustomerPaymentsPaise += payable;

    const completedRefunds = (row.refunds ?? []).filter((rf) => rf.status === "COMPLETED");
    const confirmedRefundForOrder = completedRefunds.reduce(
      (sum, rf) => sum + toPaise(rf.confirmedRefundedAmountInr ?? rf.approvedAmountInr ?? rf.requestedAmountInr),
      0,
    );

    if (row.paymentStatus === "REFUNDED") {
      refundedOrderCount += 1;
      refundedTotalPaise += completedRefunds.length > 0 ? confirmedRefundForOrder : payable;
      continue;
    }

    if (row.paymentStatus === "PARTIALLY_REFUNDED") {
      partialRefundOrderCount += 1;
      paidOrderCount += 1;
      if (completedRefunds.length === 0) {
        unknownPartialRefundCount += 1;
        continue;
      }
      const clampedRefund = Math.min(payable, confirmedRefundForOrder);
      refundedTotalPaise += clampedRefund;
      netSalesPaise += Math.max(0, payable - clampedRefund);
      // Do not fabricate tax/shipping refund splits when partial refunds lack item/tax allocation
      merchandiseGrossPaise += toPaise(row.discountedProductTotalInr);
      merchandiseExGstPaise += toPaise(row.productTaxableAmountInr);
      gstIncludedPaise += toPaise(row.productTaxAmountInr);
      shippingCollectedPaise += toPaise(row.shippingChargeInr);
      couponDiscountsPaise += toPaise(row.couponDiscountInr);
      continue;
    }

    paidOrderCount += 1;
    // Only COMPLETED provider-verified refunds reduce net sales; approved-but-uncompleted refunds do NOT.
    const clampedRefund = Math.min(payable, confirmedRefundForOrder);
    refundedTotalPaise += clampedRefund;
    netSalesPaise += Math.max(0, payable - clampedRefund);
    merchandiseGrossPaise += toPaise(row.discountedProductTotalInr);
    merchandiseExGstPaise += toPaise(row.productTaxableAmountInr);
    gstIncludedPaise += toPaise(row.productTaxAmountInr);
    shippingCollectedPaise += toPaise(row.shippingChargeInr);
    couponDiscountsPaise += toPaise(row.couponDiscountInr);
  }

  const netSalesCalculable = unknownPartialRefundCount === 0;

  return {
    netSalesCalculable,
    netSalesPaise: netSalesCalculable ? netSalesPaise : null,
    netSalesInr: netSalesCalculable ? paiseToInr(netSalesPaise) : null,
    merchandiseGrossInr: netSalesCalculable ? paiseToInr(merchandiseGrossPaise) : null,
    merchandiseExGstInr: netSalesCalculable ? paiseToInr(merchandiseExGstPaise) : null,
    gstIncludedInr: netSalesCalculable ? paiseToInr(gstIncludedPaise) : null,
    shippingCollectedInr: netSalesCalculable ? paiseToInr(shippingCollectedPaise) : null,
    couponDiscountsInr: netSalesCalculable ? paiseToInr(couponDiscountsPaise) : null,
    refundedTotalInr: paiseToInr(refundedTotalPaise),
    totalCustomerPaymentsInr: paiseToInr(totalCustomerPaymentsPaise),
    netCollectedPaymentsInr: netSalesCalculable
      ? paiseToInr(totalCustomerPaymentsPaise - refundedTotalPaise)
      : null,
    paidOrderCount,
    refundedOrderCount,
    partialRefundOrderCount,
    hasPartialRefundLimitation: unknownPartialRefundCount > 0,
  };
}

function normalizeCustomerIdentity(email: string, mobile: string): string {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail) return `email:${cleanEmail}`;
  const cleanMobile = mobile.replace(/\D/g, "");
  return `mobile:${cleanMobile}`;
}

export async function getAdminDashboardAnalytics(
  admin: AdminProfileDto,
  range: ResolvedDashboardRange,
  options: { fixtureScope?: "genuine" | "isolated_preview" } = {},
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<AdminDashboardPayloadDto> {
  const fixtureMode =
    options.fixtureScope === "isolated_preview" && process.env.NODE_ENV !== "production";

  const hasPerm = (key: (typeof admin.permissions)[number]) => admin.permissions.includes(key);

  const canReports = hasPerm("reports.read");
  const canOrders = hasPerm("orders.read");
  const canCancel = hasPerm("orders.cancel");
  const canReturns = hasPerm("orders.returns");
  const canRefunds = hasPerm("orders.refund");
  const canCustomers = hasPerm("customers.read");
  const canEnquiries = hasPerm("enquiries.read");
  const canReviews = hasPerm("reviews.read");
  const canInventory = hasPerm("inventory.read");
  const canProducts = hasPerm("products.read");
  const canArticles = hasPerm("articles.read");

  const orderScopeWhere: Prisma.OrderWhereInput = {
    isPreviewFixtureOrder: fixtureMode,
  };

  const productScopeWhere: Prisma.ProductWhereInput = fixtureMode
    ? {
        OR: [
          { brand: { slug: PREVIEW_BRAND_SLUG } },
          { slug: { startsWith: "preview-fixture-" } },
        ],
      }
    : {
        brand: { slug: { not: PREVIEW_BRAND_SLUG } },
        slug: { not: { startsWith: "preview-fixture-" } },
      };

  const enquiryScopeWhere: Prisma.EnquiryWhereInput = fixtureMode
    ? { subject: { startsWith: FIXTURE_ENQUIRY_PREFIX } }
    : { subject: { not: { startsWith: FIXTURE_ENQUIRY_PREFIX } } };

  // 1. Net Sales KPI & Revenue Chart Series (reports.read)
  let netSalesKpi: AdminDashboardPayloadDto["kpis"]["netSales"] = null;
  let currentPaidOrders: {
    id: string;
    paidAt: Date | null;
    createdAt: Date;
    paymentStatus: string;
    finalPayableAmountInr: Prisma.Decimal;
    refunds?: readonly {
      status: string;
      confirmedRefundedAmountInr: Prisma.Decimal | null;
      approvedAmountInr: Prisma.Decimal | null;
      requestedAmountInr: Prisma.Decimal;
    }[];
  }[] = [];

  if (canReports) {
    const [paidCurrent, paidPrevious] = await Promise.all([
      db.order.findMany({
        where: {
          ...orderScopeWhere,
          paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
          paidAt: { gte: range.startUtc, lte: range.endUtc },
        },
        select: {
          id: true,
          paidAt: true,
          createdAt: true,
          paymentStatus: true,
          discountedProductTotalInr: true,
          productTaxableAmountInr: true,
          productTaxAmountInr: true,
          shippingChargeInr: true,
          couponDiscountInr: true,
          finalPayableAmountInr: true,
          refunds: {
            where: { status: "COMPLETED" },
            select: {
              status: true,
              requestedAmountInr: true,
              approvedAmountInr: true,
              confirmedRefundedAmountInr: true,
            },
          },
        },
      }),
      db.order.findMany({
        where: {
          ...orderScopeWhere,
          paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
          paidAt: { gte: range.previousStartUtc, lte: range.previousEndUtc },
        },
        select: {
          paymentStatus: true,
          discountedProductTotalInr: true,
          productTaxableAmountInr: true,
          productTaxAmountInr: true,
          shippingChargeInr: true,
          couponDiscountInr: true,
          finalPayableAmountInr: true,
          refunds: {
            where: { status: "COMPLETED" },
            select: {
              status: true,
              requestedAmountInr: true,
              approvedAmountInr: true,
              confirmedRefundedAmountInr: true,
            },
          },
        },
      }),
    ]);

    currentPaidOrders = paidCurrent;
    const curSum = summarizePaidOrders(paidCurrent);
    const prevSum = summarizePaidOrders(paidPrevious);

    netSalesKpi = {
      netSalesInr: curSum.netSalesInr,
      previousNetSalesInr: prevSum.netSalesInr,
      netSalesCalculable: curSum.netSalesCalculable,
      growthPercent:
        curSum.netSalesInr !== null && prevSum.netSalesInr !== null
          ? computeGrowthPercent(curSum.netSalesInr, prevSum.netSalesInr)
          : null,
      merchandiseGrossInr: curSum.merchandiseGrossInr,
      merchandiseExGstInr: curSum.merchandiseExGstInr,
      gstIncludedInr: curSum.gstIncludedInr,
      shippingCollectedInr: curSum.shippingCollectedInr,
      couponDiscountsInr: curSum.couponDiscountsInr,
      refundedTotalInr: curSum.refundedTotalInr,
      totalCustomerPaymentsInr: curSum.totalCustomerPaymentsInr,
      netCollectedPaymentsInr: curSum.netCollectedPaymentsInr,
      paidOrderCount: curSum.paidOrderCount,
      refundedOrderCount: curSum.refundedOrderCount,
      partialRefundOrderCount: curSum.partialRefundOrderCount,
      hasPartialRefundLimitation: curSum.hasPartialRefundLimitation,
      reportingSemanticsNote:
        "Attributed by payment capture timestamp (paidAt) in Asia/Kolkata. Confirmed COMPLETED OrderRefund records reduce Net Sales and Net Collected Payments inside the order's paidAt cohort; approved-but-uncompleted refunds are excluded until verified complete. Legacy PARTIALLY_REFUNDED orders lacking completed OrderRefund ledger entries remain flagged as unavailable rather than assumed zero.",
    };
  }

  // 2. Orders KPI, Order Status Breakdown, Recent Orders (orders.read)
  let ordersKpi: AdminDashboardPayloadDto["kpis"]["orders"] = null;
  let orderStatusBreakdown: AdminDashboardPayloadDto["orderStatusBreakdown"] = null;
  let recentOrders: AdminDashboardPayloadDto["recentOrders"] = null;
  let placedOrdersForChart: { createdAt: Date }[] = [];

  if (canOrders) {
    const [placedCurrent, previousOrderCount, recentOrderRows] = await Promise.all([
      db.order.findMany({
        where: {
          ...orderScopeWhere,
          createdAt: { gte: range.startUtc, lte: range.endUtc },
        },
        select: {
          createdAt: true,
          orderStatus: true,
          paymentStatus: true,
        },
      }),
      db.order.count({
        where: {
          ...orderScopeWhere,
          createdAt: { gte: range.previousStartUtc, lte: range.previousEndUtc },
        },
      }),
      db.order.findMany({
        where: orderScopeWhere,
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          orderReference: true,
          customerName: true,
          createdAt: true,
          finalPayableAmountInr: true,
          paymentStatus: true,
          orderStatus: true,
        },
      }),
    ]);

    placedOrdersForChart = placedCurrent.map((o) => ({ createdAt: o.createdAt }));
    let paidOrders = 0;
    let awaitingPaymentOrders = 0;
    let cancelledOrExpiredOrders = 0;

    const statusCounts = new Map<string, number>();
    for (const row of placedCurrent) {
      statusCounts.set(row.orderStatus, (statusCounts.get(row.orderStatus) ?? 0) + 1);
      if (row.paymentStatus === "PAID" || row.paymentStatus === "PARTIALLY_REFUNDED") {
        paidOrders += 1;
      } else if (row.orderStatus === "PENDING_PAYMENT") {
        awaitingPaymentOrders += 1;
      }
      if (row.orderStatus === "CANCELLED" || row.orderStatus === "EXPIRED") {
        cancelledOrExpiredOrders += 1;
      }
    }

    ordersKpi = {
      totalPlacedOrders: placedCurrent.length,
      previousTotalPlacedOrders: previousOrderCount,
      growthPercent: computeGrowthPercent(placedCurrent.length, previousOrderCount),
      paidOrders,
      awaitingPaymentOrders,
      cancelledOrExpiredOrders,
    };

    const slices: DashboardOrderStatusSliceDto[] = ORDER_STATUS_BUCKETS.map((bucket) => {
      const count = bucket.statuses.reduce((sum, s) => sum + (statusCounts.get(s) ?? 0), 0);
      return {
        key: bucket.key,
        label: bucket.label,
        count,
        tone: bucket.tone,
      };
    }).filter((slice) => slice.count > 0 || slice.key !== "returned");

    orderStatusBreakdown = {
      totalOrders: placedCurrent.length,
      slices,
    };

    recentOrders = recentOrderRows.map((row) => ({
      orderReference: row.orderReference,
      customerName: row.customerName,
      createdAt: row.createdAt.toISOString(),
      finalPayableAmountInr: Number(row.finalPayableAmountInr),
      paymentStatus: row.paymentStatus,
      orderStatus: row.orderStatus,
    }));
  }

  // 3. Sales Analytics Series (reports.read for revenue, orders.read for order volume)
  let salesSeries: AdminDashboardPayloadDto["salesSeries"] = null;
  if (canReports || canOrders) {
    const { buckets, resolveKey } = buildTimeBuckets(range);
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    let seriesPartialRefundCount = 0;
    if (canReports) {
      for (const paid of currentPaidOrders) {
        if (paid.paymentStatus === "REFUNDED") continue;
        const ts = paid.paidAt ?? paid.createdAt;
        const bucket = bucketMap.get(resolveKey(ts));
        const completedRefunds = (paid.refunds ?? []).filter((rf) => rf.status === "COMPLETED");
        const confirmedRefund = completedRefunds.reduce(
          (sum, rf) => sum + toPaise(rf.confirmedRefundedAmountInr ?? rf.approvedAmountInr ?? rf.requestedAmountInr),
          0,
        );
        if (paid.paymentStatus === "PARTIALLY_REFUNDED" && completedRefunds.length === 0) {
          seriesPartialRefundCount += 1;
          if (bucket) {
            bucket.hasPartialRefund = true;
          }
          continue;
        }
        if (bucket) {
          bucket.revenuePaise += Math.max(0, toPaise(paid.finalPayableAmountInr) - confirmedRefund);
        }
      }
    }

    if (canOrders) {
      for (const placed of placedOrdersForChart) {
        const bucket = bucketMap.get(resolveKey(placed.createdAt));
        if (bucket) {
          bucket.orderCount += 1;
        }
      }
    }

    const dtoBuckets: DashboardSalesBucketDto[] = buckets.map((b) => ({
      key: b.key,
      label: b.label,
      revenueInr: b.hasPartialRefund ? null : paiseToInr(b.revenuePaise),
      orderCount: b.orderCount,
    }));

    salesSeries = {
      granularity: range.granularity,
      canViewRevenue: canReports,
      canViewVolume: canOrders,
      netRevenueCalculable: seriesPartialRefundCount === 0,
      partialRefundOrderCount: seriesPartialRefundCount,
      buckets: dtoBuckets,
    };
  }

  // 4. Unique Purchasing Customers KPI (customers.read)
  let customersKpi: AdminDashboardPayloadDto["kpis"]["customers"] = null;
  if (canCustomers) {
    const [curCustomerRows, prevCustomerRows] = await Promise.all([
      db.order.findMany({
        where: {
          ...orderScopeWhere,
          paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
          paidAt: { gte: range.startUtc, lte: range.endUtc },
        },
        select: { customerEmail: true, customerMobile: true, paymentStatus: true },
      }),
      db.order.findMany({
        where: {
          ...orderScopeWhere,
          paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] },
          paidAt: { gte: range.previousStartUtc, lte: range.previousEndUtc },
        },
        select: { customerEmail: true, customerMobile: true },
      }),
    ]);

    const paidSet = new Set<string>();
    const refundedSet = new Set<string>();
    for (const row of curCustomerRows) {
      const id = normalizeCustomerIdentity(row.customerEmail, row.customerMobile);
      if (row.paymentStatus === "REFUNDED") {
        refundedSet.add(id);
      } else {
        paidSet.add(id);
      }
    }
    let excludedRefundedCustomers = 0;
    for (const id of refundedSet) {
      if (!paidSet.has(id)) excludedRefundedCustomers += 1;
    }
    const prevSet = new Set<string>();
    for (const row of prevCustomerRows) {
      prevSet.add(normalizeCustomerIdentity(row.customerEmail, row.customerMobile));
    }

    customersKpi = {
      uniqueCustomers: paidSet.size,
      previousUniqueCustomers: prevSet.size,
      growthPercent: computeGrowthPercent(paidSet.size, prevSet.size),
      paidCustomers: paidSet.size,
      excludedRefundedCustomers,
      deduplicationRule:
        "Counts distinct normalised guest identities (lowercase email fallback mobile digits) with verified paid purchases (PAID / PARTIALLY_REFUNDED by paidAt); unpaid, failed, expired, cancelled, and fully refunded purchases are excluded.",
    };
  }

  // 5. Business Enquiries KPI & Overview (enquiries.read)
  let enquiriesKpi: AdminDashboardPayloadDto["kpis"]["enquiries"] = null;
  let enquiryOverview: DashboardEnquiryOverviewDto | null = null;
  if (canEnquiries) {
    const [curEnquiries, prevEnquiryCount, recentEnquiryRows, actionableNewCount] = await Promise.all([
      db.enquiry.findMany({
        where: {
          ...enquiryScopeWhere,
          status: { not: "SPAM" },
          createdAt: { gte: range.startUtc, lte: range.endUtc },
        },
        select: { category: true, status: true },
      }),
      db.enquiry.count({
        where: {
          ...enquiryScopeWhere,
          status: { not: "SPAM" },
          createdAt: { gte: range.previousStartUtc, lte: range.previousEndUtc },
        },
      }),
      db.enquiry.findMany({
        where: {
          ...enquiryScopeWhere,
          status: { not: "SPAM" },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          reference: true,
          fullName: true,
          organisation: true,
          category: true,
          createdAt: true,
          status: true,
        },
      }),
      db.enquiry.count({
        where: {
          ...enquiryScopeWhere,
          status: { in: ["NEW", "AWAITING_RESPONSE"] },
        },
      }),
    ]);

    const categoryCounts = new Map<string, number>();
    let newInPeriod = 0;
    for (const row of curEnquiries) {
      categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1);
      if (row.status === "NEW") newInPeriod += 1;
    }

    enquiriesKpi = {
      totalEnquiries: curEnquiries.length,
      previousTotalEnquiries: prevEnquiryCount,
      growthPercent: computeGrowthPercent(curEnquiries.length, prevEnquiryCount),
      newEnquiriesInPeriod: newInPeriod,
    };

    const divisionOrder = [
      "INDUSTRIAL_FASTENERS_BEARINGS",
      "EDUCATIONAL_TOYS",
      "FMCG_HEALTH_ESSENTIALS",
      "GENERAL",
      "DISTRIBUTION_PARTNERSHIPS",
      "PRODUCT_ORDER_SUPPORT",
    ];

    enquiryOverview = {
      actionableNewCount,
      divisionBreakdown: divisionOrder.map((key) => ({
        key,
        label: ENQUIRY_CATEGORY_LABELS[key] || key,
        count: categoryCounts.get(key) ?? 0,
      })),
      recent: recentEnquiryRows.map((row) => ({
        reference: row.reference,
        displayName: row.organisation ? `${row.fullName} · ${row.organisation}` : row.fullName,
        categoryLabel: ENQUIRY_CATEGORY_LABELS[row.category] || row.category,
        createdAt: row.createdAt.toISOString(),
        status: row.status,
      })),
    };
  }

  // 6. Top-Selling Products (reports.read)
  let topProducts: AdminDashboardPayloadDto["topProducts"] = null;
  if (canReports) {
    const eligiblePaidIds = currentPaidOrders
      .filter((o) => o.paymentStatus !== "REFUNDED")
      .map((o) => o.id);

    if (eligiblePaidIds.length === 0) {
      topProducts = { byUnits: [], byRevenue: [] };
    } else {
      const orderItems = await db.orderItem.findMany({
        where: {
          orderId: { in: eligiblePaidIds },
          variant: { product: productScopeWhere },
        },
        select: {
          quantity: true,
          lineDiscountedGrossInr: true,
          variant: {
            select: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  images: {
                    orderBy: { position: "asc" },
                    take: 1,
                    select: { source: true, storageKey: true, alt: true },
                  },
                },
              },
            },
          },
        },
      });

      const productAgg = new Map<
        string,
        {
          productId: string;
          productName: string;
          productSlug: string;
          thumbnailUrl: string | null;
          unitsSold: number;
          revenuePaise: number;
        }
      >();

      for (const item of orderItems) {
        const prod = item.variant.product;
        const existing = productAgg.get(prod.id);
        const media = prod.images[0] ? catalogueMedia(prod.images[0]) : null;
        if (existing) {
          existing.unitsSold += item.quantity;
          existing.revenuePaise += toPaise(item.lineDiscountedGrossInr);
        } else {
          productAgg.set(prod.id, {
            productId: prod.id,
            productName: prod.name,
            productSlug: prod.slug,
            thumbnailUrl: media?.url ?? null,
            unitsSold: item.quantity,
            revenuePaise: toPaise(item.lineDiscountedGrossInr),
          });
        }
      }

      const items: DashboardTopProductDto[] = Array.from(productAgg.values()).map((entry) => ({
        productId: entry.productId,
        productName: entry.productName,
        productSlug: entry.productSlug,
        thumbnailUrl: entry.thumbnailUrl,
        unitsSold: entry.unitsSold,
        merchandiseRevenueInr: paiseToInr(entry.revenuePaise),
      }));

      topProducts = {
        byUnits: [...items].sort((a, b) => b.unitsSold - a.unitsSold || b.merchandiseRevenueInr - a.merchandiseRevenueInr).slice(0, 5),
        byRevenue: [...items].sort((a, b) => b.merchandiseRevenueInr - a.merchandiseRevenueInr || b.unitsSold - a.unitsSold).slice(0, 5),
      };
    }
  }

  // 7. Inventory Alerts (inventory.read) — current snapshot, not limited to date range
  let inventoryAlerts: DashboardInventorySummaryDto | null = null;
  if (canInventory) {
    const variants = await db.productVariant.findMany({
      where: {
        isActive: true,
        product: {
          ...productScopeWhere,
          publication: "PUBLISHED",
        },
      },
      orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
      select: {
        id: true,
        sku: true,
        manageStock: true,
        allowBackorders: true,
        stockQuantity: true,
        lowStockThreshold: true,
        product: {
          select: {
            name: true,
            purchaseEnabled: true,
          },
        },
      },
    });

    const reservedMap = await getActiveReservedQuantityMap(
      variants.map((v) => v.id),
      db,
      now,
    );

    let lowStockCount = 0;
    let outOfStockCount = 0;
    let stockNotConfiguredCount = 0;
    let purchaseDisabledCount = 0;
    let notManagedCount = 0;

    const alertItems: DashboardInventorySummaryDto["items"] = [];

    for (const variant of variants) {
      const reserved = reservedMap.get(variant.id) ?? 0;
      const available =
        variant.stockQuantity !== null ? Math.max(0, variant.stockQuantity - reserved) : null;

      let status: DashboardInventorySummaryDto["items"][number]["status"];
      if (!variant.product.purchaseEnabled) {
        purchaseDisabledCount += 1;
        status = "PURCHASE_DISABLED";
      } else if (!variant.manageStock) {
        notManagedCount += 1;
        status = "NOT_MANAGED";
      } else if (available === null) {
        stockNotConfiguredCount += 1;
        status = "STOCK_NOT_CONFIGURED";
      } else if (available <= 0 && !variant.allowBackorders) {
        outOfStockCount += 1;
        status = "OUT_OF_STOCK";
      } else if (
        variant.lowStockThreshold !== null
        && available <= variant.lowStockThreshold
      ) {
        lowStockCount += 1;
        status = "LOW_STOCK";
      } else {
        continue;
      }

      alertItems.push({
        variantId: variant.id,
        productName: variant.product.name,
        sku: variant.sku,
        availableStock: available,
        lowStockThreshold: variant.lowStockThreshold,
        status,
      });
    }

    inventoryAlerts = {
      lowStockCount,
      outOfStockCount,
      stockNotConfiguredCount,
      purchaseDisabledCount,
      notManagedCount,
      items: alertItems.slice(0, 8),
    };
  }

  // 8. Pending Operational Actions (Current unresolved workload, permission-gated individually)
  const pendingActions: DashboardPendingActionDto[] = [];

  if (canOrders) {
    const [awaitingProcessingCount, fulfilmentAttentionCount] = await Promise.all([
      db.order.count({ where: { ...orderScopeWhere, orderStatus: "CONFIRMED" } }),
      db.order.count({ where: { ...orderScopeWhere, orderStatus: { in: ["PROCESSING", "PACKED"] } } }),
    ]);

    pendingActions.push(
      {
        id: "orders-awaiting-processing",
        label: "Orders awaiting processing",
        count: awaitingProcessingCount,
        href: "/orders",
        moduleAvailable: true,
        plannedPhase: "Phase 9A",
        tone: awaitingProcessingCount > 0 ? "warning" : "neutral",
      },
      {
        id: "orders-fulfilment-attention",
        label: "Packed / fulfilment queue",
        count: fulfilmentAttentionCount,
        href: "/orders?status=PACKED",
        moduleAvailable: true,
        plannedPhase: "Phase 9A",
        tone: fulfilmentAttentionCount > 0 ? "info" : "neutral",
      },
    );
  }

  if (canCancel) {
    const pendingCancellations = await db.cancellationRequest.count({
      where: {
        status: { in: ["PENDING_REVIEW", "UNDER_REVIEW"] },
        order: orderScopeWhere,
      },
    });
    pendingActions.push({
      id: "cancellation-requests",
      label: "Cancellation requests awaiting review",
      count: pendingCancellations,
      href: "/orders/cancellations",
      moduleAvailable: true,
      plannedPhase: "Phase 9A",
      tone: pendingCancellations > 0 ? "warning" : "neutral",
    });
  }

  if (canReturns) {
    const openReturns = await db.returnCase.count({
      where: {
        isPreviewFixture: fixtureMode,
        status: { in: ["RECEIVED", "UNDER_REVIEW", "APPROVED", "RESOLUTION_IN_PROGRESS"] },
      },
    });
    pendingActions.push({
      id: "pending-returns",
      label: "Returns & replacements awaiting action",
      count: openReturns,
      href: "/orders/returns",
      moduleAvailable: true,
      plannedPhase: "Phase 9A",
      tone: openReturns > 0 ? "warning" : "neutral",
    });
  }

  if (canRefunds) {
    const pendingRefunds = await db.orderRefund.count({
      where: {
        isPreviewFixture: fixtureMode,
        status: { in: ["REQUESTED", "APPROVED", "AWAITING_INITIATION", "FAILED"] },
      },
    });
    pendingActions.push({
      id: "pending-refunds",
      label: "Refunds requiring attention",
      count: pendingRefunds,
      href: "/orders/refunds",
      moduleAvailable: true,
      plannedPhase: "Phase 9A",
      tone: pendingRefunds > 0 ? "warning" : "neutral",
    });
  }

  if (canReviews) {
    const pendingReviews = await db.productReview.count({
      where: {
        status: "PENDING",
        product: productScopeWhere,
      },
    });
    pendingActions.push({
      id: "pending-reviews",
      label: "Product reviews awaiting moderation",
      count: pendingReviews,
      href: "/reviews",
      moduleAvailable: true,
      plannedPhase: "Phase 8",
      tone: pendingReviews > 0 ? "warning" : "neutral",
    });
  }

  if (canEnquiries) {
    const newEnquiriesCount =
      enquiryOverview?.actionableNewCount ??
      (await db.enquiry.count({
        where: {
          ...enquiryScopeWhere,
          status: { in: ["NEW", "AWAITING_RESPONSE"] },
        },
      }));
    pendingActions.push({
      id: "new-enquiries",
      label: "New or awaiting business enquiries",
      count: newEnquiriesCount,
      href: "/enquiries",
      moduleAvailable: false,
      plannedPhase: "Phase 11",
      tone: newEnquiriesCount > 0 ? "info" : "neutral",
    });
  }

  if (canInventory && inventoryAlerts) {
    const stockIssues = inventoryAlerts.lowStockCount + inventoryAlerts.outOfStockCount;
    pendingActions.push({
      id: "low-stock-variants",
      label: "Low-stock or out-of-stock variants",
      count: stockIssues,
      href: "/products/inventory",
      moduleAvailable: true,
      plannedPhase: "Phase 8",
      tone: stockIssues > 0 ? "warning" : "neutral",
    });
  }

  // 9. Quick Actions (Permission-filtered)
  const quickActions: DashboardQuickActionDto[] = [];
  if (canProducts) {
    quickActions.push({
      id: "qa-products",
      label: "Manage products",
      href: "/products",
      moduleAvailable: true,
      plannedPhase: "Phase 8",
    });
  }
  if (canOrders) {
    quickActions.push({
      id: "qa-orders",
      label: "View orders",
      href: "/orders",
      moduleAvailable: true,
      plannedPhase: "Phase 9A",
    });
  }
  if (canReviews) {
    quickActions.push({
      id: "qa-reviews",
      label: "Review moderation",
      href: "/reviews",
      moduleAvailable: true,
      plannedPhase: "Phase 8",
    });
  }
  if (canEnquiries) {
    quickActions.push({
      id: "qa-enquiries",
      label: "View business enquiries",
      href: "/enquiries",
      moduleAvailable: false,
      plannedPhase: "Phase 11",
    });
  }
  if (canArticles) {
    quickActions.push({
      id: "qa-website",
      label: "Manage website content",
      href: "/website/insights",
      moduleAvailable: false,
      plannedPhase: "Phase 11",
    });
  }

  return {
    fixtureMode,
    range: {
      preset: range.preset,
      timezone: range.timezone,
      fromDate: range.fromDate,
      toDate: range.toDate,
      previousFromDate: range.previousFromDate,
      previousToDate: range.previousToDate,
      dayCount: range.dayCount,
      granularity: range.granularity,
    },
    kpis: {
      netSales: netSalesKpi,
      orders: ordersKpi,
      customers: customersKpi,
      enquiries: enquiriesKpi,
    },
    salesSeries,
    orderStatusBreakdown,
    pendingActions,
    topProducts,
    inventoryAlerts,
    recentOrders,
    enquiryOverview,
    quickActions,
  };
}
