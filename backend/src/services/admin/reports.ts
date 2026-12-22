import "server-only";
import { strToU8, zipSync } from "fflate";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  BUSINESS_TIMEZONE,
  normalizeGuestCustomerEmail,
  sanitizeSpreadsheetCell,
  toIstDateKey,
  type CustomerReportDto,
  type InventoryReportDto,
  type OrderReportDto,
  type ProductReportDto,
  type ReportDatePreset,
  type ReportRangeInfo,
  type SalesReportDto,
  type TaxReportDto,
} from "@shared/admin-phase9b";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { computeOrderRefundAccounting, decimalToPaise } from "@/services/admin/order-refunds";
import { paiseToDecimal } from "@/services/commercial/tax";

const DAY_MS = 24 * 60 * 60_000;
const PAID_FAMILY = new Set(["PAID", "PARTIALLY_REFUNDED", "REFUNDED"]);

function paiseStr(p: number): string {
  return paiseToDecimal(p).toFixed(2);
}

export function resolveReportRange(input: {
  preset?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  fixturePreview?: boolean;
}): { info: ReportRangeInfo; startUtc: Date; endUtc: Date } {
  const now = new Date();
  const todayIst = toIstDateKey(now);
  const preset = (
    ["today", "yesterday", "7d", "30d", "90d", "this_month", "custom"].includes(input.preset ?? "")
      ? input.preset
      : "30d"
  ) as ReportDatePreset;

  const shift = (iso: string, deltaDays: number) => {
    const dt = new Date(`${iso}T00:00:00.000Z`);
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return dt.toISOString().slice(0, 10);
  };

  let fromDate = shift(todayIst, -29);
  let toDate = todayIst;

  if (preset === "today") {
    fromDate = todayIst;
    toDate = todayIst;
  } else if (preset === "yesterday") {
    fromDate = shift(todayIst, -1);
    toDate = fromDate;
  } else if (preset === "7d") {
    fromDate = shift(todayIst, -6);
  } else if (preset === "90d") {
    fromDate = shift(todayIst, -89);
  } else if (preset === "this_month") {
    fromDate = `${todayIst.slice(0, 7)}-01`;
  } else if (preset === "custom") {
    if (input.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(input.fromDate)) fromDate = input.fromDate;
    if (input.toDate && /^\d{4}-\d{2}-\d{2}$/.test(input.toDate)) toDate = input.toDate;
    if (fromDate > toDate) {
      const tmp = fromDate;
      fromDate = toDate;
      toDate = tmp;
    }
  }

  return {
    info: {
      preset,
      fromDate,
      toDate,
      timezone: BUSINESS_TIMEZONE,
      fixtureMode: process.env.NODE_ENV !== "production" && Boolean(input.fixturePreview),
    },
    startUtc: new Date(`${fromDate}T00:00:00.000+05:30`),
    endUtc: new Date(`${toDate}T23:59:59.999+05:30`),
  };
}

export async function buildSalesReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  db: PrismaClient = getPrisma(),
): Promise<SalesReportDto> {
  const { info, startUtc, endUtc } = range;

  const [cohortOrders, completedRefunds] = await Promise.all([
    db.order.findMany({
      where: {
        isPreviewFixtureOrder: info.fixtureMode,
        paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
        OR: [
          { paidAt: { gte: startUtc, lte: endUtc } },
          { paidAt: null, confirmedAt: { gte: startUtc, lte: endUtc } },
        ],
      },
      include: { refunds: true },
    }),
    db.orderRefund.findMany({
      where: {
        isPreviewFixture: info.fixtureMode,
        status: "COMPLETED",
        completedAt: { gte: startUtc, lte: endUtc },
      },
      select: { completedAt: true, confirmedRefundedAmountInr: true, approvedAmountInr: true, requestedAmountInr: true },
    }),
  ]);

  let cohortGrossPaise = 0;
  let cohortRefundsPaise = 0;
  let cohortHasUnknown = false;
  let merchPaise = 0;
  let couponPaise = 0;
  let taxablePaise = 0;
  let gstPaise = 0;
  let shippingPaise = 0;

  const dayMap = new Map<string, { cohortPay: number; actPay: number; actRef: number; orders: number }>();
  const ensureDay = (k: string) => {
    let e = dayMap.get(k);
    if (!e) {
      e = { cohortPay: 0, actPay: 0, actRef: 0, orders: 0 };
      dayMap.set(k, e);
    }
    return e;
  };

  for (const o of cohortOrders) {
    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: o.finalPayableAmountInr,
      paymentStatus: o.paymentStatus,
      refunds: o.refunds,
    });
    cohortGrossPaise += acct.payablePaise;
    cohortRefundsPaise += acct.confirmedRefundedPaise;
    if (acct.hasUnknownLegacyPartialRefund) cohortHasUnknown = true;

    merchPaise += decimalToPaise(o.productSubtotalInr);
    couponPaise += decimalToPaise(o.couponDiscountInr);
    taxablePaise += decimalToPaise(o.productTaxableAmountInr);
    gstPaise += decimalToPaise(o.productTaxAmountInr);
    shippingPaise += decimalToPaise(o.shippingChargeInr);

    const dk = toIstDateKey(o.paidAt ?? o.confirmedAt ?? o.createdAt);
    const d = ensureDay(dk);
    d.cohortPay += acct.payablePaise;
    d.actPay += acct.payablePaise;
    d.orders += 1;
  }

  let activityRefundsPaise = 0;
  for (const rf of completedRefunds) {
    const amt = decimalToPaise(rf.confirmedRefundedAmountInr ?? rf.approvedAmountInr ?? rf.requestedAmountInr);
    activityRefundsPaise += amt;
    if (rf.completedAt) {
      ensureDay(toIstDateKey(rf.completedAt)).actRef += amt;
    }
  }

  const cohortNetCalculable = !cohortHasUnknown;
  const cohortNetPaise = Math.max(0, cohortGrossPaise - cohortRefundsPaise);
  const netActivityPaise = cohortGrossPaise - activityRefundsPaise;

  // Fill daily series in range
  const dailySeries: SalesReportDto["dailySeries"] = [];
  let cursor = new Date(`${info.fromDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${info.toDate}T00:00:00.000Z`).getTime();
  let guard = 0;
  while (cursor <= end && guard < 400) {
    guard += 1;
    const key = new Date(cursor).toISOString().slice(0, 10);
    const d = dayMap.get(key) ?? { cohortPay: 0, actPay: 0, actRef: 0, orders: 0 };
    dailySeries.push({
      date: key,
      cohortPaymentsInr: paiseStr(d.cohortPay),
      activityPaymentsInr: paiseStr(d.actPay),
      activityRefundsInr: paiseStr(d.actRef),
      ordersCount: d.orders,
    });
    cursor += DAY_MS;
  }

  return {
    range: info,
    originalPurchaseCohort: {
      verifiedPaidOrders: cohortOrders.length,
      grossCustomerPaymentsInr: paiseStr(cohortGrossPaise),
      confirmedRefundsAgainstCohortInr: paiseStr(cohortRefundsPaise),
      netCollectedPaymentsInr: cohortNetCalculable ? paiseStr(cohortNetPaise) : null,
      netCalculable: cohortNetCalculable,
      hasUnknownLegacyPartialRefund: cohortHasUnknown,
      merchandiseGrossInr: paiseStr(merchPaise),
      couponDiscountsInr: paiseStr(couponPaise),
      taxableValueInr: paiseStr(taxablePaise),
      gstIncludedInr: paiseStr(gstPaise),
      shippingChargesInr: paiseStr(shippingPaise),
      note: "Grouped by original paidAt date in Asia/Kolkata. Later confirmed refunds reduce the historical purchase-period net value.",
    },
    paymentAndRefundActivity: {
      paymentsCount: cohortOrders.length,
      verifiedPaymentsInr: paiseStr(cohortGrossPaise),
      completedRefundsCount: completedRefunds.length,
      confirmedRefundsCompletedInr: paiseStr(activityRefundsPaise),
      netPaymentActivityInr: paiseStr(netActivityPaise),
      merchandiseGrossInr: paiseStr(merchPaise),
      couponDiscountsInr: paiseStr(couponPaise),
      gstIncludedInr: paiseStr(gstPaise),
      shippingChargesInr: paiseStr(shippingPaise),
      note: "Payments grouped by payment date; confirmed refunds grouped by actual completion date, independent of original purchase date. Not bank settlement or profit.",
    },
    dailySeries,
  };
}

export async function buildOrderReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  db: PrismaClient = getPrisma(),
): Promise<OrderReportDto> {
  const { info, startUtc, endUtc } = range;
  const [orders, returnCasesOpened, refundsRequested, refundsCompleted] = await Promise.all([
    db.order.findMany({
      where: { isPreviewFixtureOrder: info.fixtureMode, createdAt: { gte: startUtc, lte: endUtc } },
      include: { refunds: true },
      orderBy: { createdAt: "desc" },
    }),
    db.returnCase.count({ where: { isPreviewFixture: info.fixtureMode, createdAt: { gte: startUtc, lte: endUtc } } }),
    db.orderRefund.count({ where: { isPreviewFixture: info.fixtureMode, requestedAt: { gte: startUtc, lte: endUtc } } }),
    db.orderRefund.count({ where: { isPreviewFixture: info.fixtureMode, status: "COMPLETED", completedAt: { gte: startUtc, lte: endUtc } } }),
  ]);

  const counts = new Map<string, number>();
  let dispatchSum = 0;
  let dispatchCnt = 0;
  let deliverySum = 0;
  let deliveryCnt = 0;
  let verifiedPaid = 0;
  let unpaid = 0;

  const rows: OrderReportDto["rows"] = orders.map((o) => {
    counts.set(o.orderStatus, (counts.get(o.orderStatus) ?? 0) + 1);
    if (PAID_FAMILY.has(o.paymentStatus)) verifiedPaid += 1;
    else unpaid += 1;

    const paidBase = o.paidAt ?? o.confirmedAt;
    const hDispatch = paidBase && o.shippedAt ? Math.max(0, Number(((o.shippedAt.getTime() - paidBase.getTime()) / 3600000).toFixed(1))) : null;
    const hDelivery = o.shippedAt && o.deliveredAt ? Math.max(0, Number(((o.deliveredAt.getTime() - o.shippedAt.getTime()) / 3600000).toFixed(1))) : null;
    if (hDispatch !== null) { dispatchSum += hDispatch; dispatchCnt += 1; }
    if (hDelivery !== null) { deliverySum += hDelivery; deliveryCnt += 1; }

    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: o.finalPayableAmountInr,
      paymentStatus: o.paymentStatus,
      refunds: o.refunds,
    });
    return {
      orderReference: o.orderReference,
      createdAt: o.createdAt.toISOString(),
      orderStatus: o.orderStatus,
      paymentStatus: o.paymentStatus,
      finalPayableAmountInr: o.finalPayableAmountInr.toFixed(2),
      confirmedRefundedInr: acct.confirmedRefundedTotalInr,
      hoursToDispatch: hDispatch,
      hoursToDelivery: hDelivery,
    };
  });

  return {
    range: info,
    summary: {
      totalPlaced: orders.length,
      verifiedPaid,
      unpaidOrFailed: unpaid,
      cancelled: counts.get("CANCELLED") ?? 0,
      expired: counts.get("EXPIRED") ?? 0,
      returned: counts.get("RETURNED") ?? 0,
      delivered: counts.get("DELIVERED") ?? 0,
      returnCasesOpened,
      refundsRequested,
      refundsCompleted,
      avgHoursToDispatch: dispatchCnt > 0 ? Number((dispatchSum / dispatchCnt).toFixed(1)) : null,
      avgHoursToDelivery: deliveryCnt > 0 ? Number((deliverySum / deliveryCnt).toFixed(1)) : null,
    },
    statusBreakdown: Array.from(counts.entries()).map(([status, count]) => ({ status, label: status.replace(/_/g, " "), count })),
    rows,
  };
}

export async function buildProductReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  db: PrismaClient = getPrisma(),
): Promise<ProductReportDto> {
  const { info, startUtc, endUtc } = range;
  const orders = await db.order.findMany({
    where: {
      isPreviewFixtureOrder: info.fixtureMode,
      paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
      OR: [
        { paidAt: { gte: startUtc, lte: endUtc } },
        { paidAt: null, confirmedAt: { gte: startUtc, lte: endUtc } },
      ],
    },
    include: {
      items: {
        include: {
          returnCaseItems: { select: { quantity: true } },
          refundItems: { include: { refund: { select: { status: true } } } },
        },
      },
    },
  });

  type Agg = {
    variantId: string;
    sku: string;
    productName: string;
    variationSummary: string | null;
    unitsSold: number;
    returnedQty: number;
    grossPaise: number;
    discountPaise: number;
    discountedPaise: number;
    refundPaise: number;
    orderIds: Set<string>;
  };

  const map = new Map<string, Agg>();
  for (const o of orders) {
    for (const it of o.items) {
      let a = map.get(it.variantId);
      if (!a) {
        a = {
          variantId: it.variantId,
          sku: it.sku,
          productName: it.productName,
          variationSummary: it.variationSummary,
          unitsSold: 0,
          returnedQty: 0,
          grossPaise: 0,
          discountPaise: 0,
          discountedPaise: 0,
          refundPaise: 0,
          orderIds: new Set<string>(),
        };
        map.set(it.variantId, a);
      }
      a.unitsSold += it.quantity;
      a.returnedQty += it.returnCaseItems.reduce((s, r) => s + r.quantity, 0);
      a.grossPaise += decimalToPaise(it.lineGrossAmountInr);
      a.discountPaise += decimalToPaise(it.couponDiscountAllocatedInr);
      a.discountedPaise += decimalToPaise(it.lineDiscountedGrossInr);
      a.refundPaise += it.refundItems
        .filter((rf) => rf.refund.status === "COMPLETED")
        .reduce((s, rf) => s + decimalToPaise(rf.allocatedAmountInr), 0);
      a.orderIds.add(o.id);
    }
  }

  const items = Array.from(map.values())
    .sort((a, b) => b.discountedPaise - a.discountedPaise)
    .map((a) => ({
      variantId: a.variantId,
      sku: a.sku,
      productName: a.productName,
      variationSummary: a.variationSummary,
      unitsSold: a.unitsSold,
      returnedQty: a.returnedQty,
      grossSalesInr: paiseStr(a.grossPaise),
      discountAllocatedInr: paiseStr(a.discountPaise),
      discountedSalesInr: paiseStr(a.discountedPaise),
      confirmedRefundAllocatedInr: paiseStr(a.refundPaise),
      orderCount: a.orderIds.size,
    }));

  const totals = Array.from(map.values()).reduce(
    (acc, a) => ({
      unitsSold: acc.unitsSold + a.unitsSold,
      returnedQty: acc.returnedQty + a.returnedQty,
      merch: acc.merch + a.discountedPaise,
      disc: acc.disc + a.discountPaise,
      ref: acc.ref + a.refundPaise,
    }),
    { unitsSold: 0, returnedQty: 0, merch: 0, disc: 0, ref: 0 },
  );

  return {
    range: info,
    totals: {
      unitsSold: totals.unitsSold,
      returnedQty: totals.returnedQty,
      merchandiseSalesInr: paiseStr(totals.merch),
      discountAllocatedInr: paiseStr(totals.disc),
      confirmedRefundAllocatedInr: paiseStr(totals.ref),
    },
    items,
  };
}

export async function buildCustomerReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
): Promise<CustomerReportDto> {
  const { info, startUtc, endUtc } = range;

  const [periodOrders, priorPaidEmails] = await Promise.all([
    db.order.findMany({
      where: {
        isPreviewFixtureOrder: info.fixtureMode,
        paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
        OR: [
          { paidAt: { gte: startUtc, lte: endUtc } },
          { paidAt: null, confirmedAt: { gte: startUtc, lte: endUtc } },
        ],
      },
      include: { refunds: true },
    }),
    db.order.findMany({
      where: {
        isPreviewFixtureOrder: info.fixtureMode,
        paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
        createdAt: { lt: startUtc },
      },
      select: { customerEmail: true },
    }),
  ]);

  const priorSet = new Set(priorPaidEmails.map((o) => normalizeGuestCustomerEmail(o.customerEmail)));
  const map = new Map<string, { name: string; email: string; count: number; spend: number; refund: number; last: Date }>();

  let totalSpendPaise = 0;
  let totalRefundPaise = 0;

  for (const o of periodOrders) {
    const key = normalizeGuestCustomerEmail(o.customerEmail);
    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: o.finalPayableAmountInr,
      paymentStatus: o.paymentStatus,
      refunds: o.refunds,
    });
    totalSpendPaise += acct.payablePaise;
    totalRefundPaise += acct.confirmedRefundedPaise;
    const paidAt = o.paidAt ?? o.confirmedAt ?? o.createdAt;
    const cur = map.get(key);
    if (!cur) {
      map.set(key, { name: o.customerName, email: key, count: 1, spend: acct.payablePaise, refund: acct.confirmedRefundedPaise, last: paidAt });
    } else {
      cur.count += 1;
      cur.spend += acct.payablePaise;
      cur.refund += acct.confirmedRefundedPaise;
      if (paidAt > cur.last) cur.last = paidAt;
    }
  }

  let newCnt = 0;
  let retCnt = 0;
  const items = Array.from(map.entries()).map(([key, v]) => {
    const isReturning = priorSet.has(key) || v.count >= 2;
    if (isReturning) retCnt += 1;
    else newCnt += 1;
    return {
      displayName: v.name,
      email: canViewPii ? v.email : null,
      segment: isReturning ? ("RETURNING" as const) : ("NEW" as const),
      orderCount: v.count,
      verifiedSpendingInr: paiseStr(v.spend),
      confirmedRefundsInr: paiseStr(v.refund),
      lastPurchaseAt: v.last.toISOString(),
    };
  });
  items.sort((a, b) => Number(b.verifiedSpendingInr) - Number(a.verifiedSpendingInr));

  return {
    range: info,
    summary: {
      uniquePurchasingCustomers: map.size,
      newCustomers: newCnt,
      returningCustomers: retCnt,
      verifiedSpendingInr: paiseStr(totalSpendPaise),
      confirmedRefundsInr: paiseStr(totalRefundPaise),
      averageOrderValueInr: periodOrders.length > 0 ? paiseStr(Math.round(totalSpendPaise / periodOrders.length)) : null,
    },
    items,
  };
}

export async function buildTaxReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  db: PrismaClient = getPrisma(),
): Promise<TaxReportDto> {
  const { info, startUtc, endUtc } = range;

  const [invoices, creditNotes] = await Promise.all([
    db.taxInvoice.findMany({
      where: { isPreviewFixture: info.fixtureMode, issueDate: { gte: startUtc, lte: endUtc }, status: { not: "CANCELLED" } },
      include: { order: { select: { orderReference: true } }, items: true },
      orderBy: { issueDate: "desc" },
    }),
    db.creditNote.findMany({
      where: { isPreviewFixture: info.fixtureMode, issueDate: { gte: startUtc, lte: endUtc }, status: { not: "CANCELLED" } },
      include: { order: { select: { orderReference: true } } },
      orderBy: { issueDate: "desc" },
    }),
  ]);

  let taxable = 0;
  let discounts = 0;
  let cgst = 0;
  let sgst = 0;
  let utgst = 0;
  let igst = 0;
  let totTax = 0;
  let cnTaxAdj = 0;

  const hsnMap = new Map<string, { hsn: string; rate: string; qty: number; taxable: number; cgst: number; sgst: number; utgst: number; igst: number; total: number }>();

  for (const inv of invoices) {
    taxable += decimalToPaise(inv.productTaxableAmountInr);
    discounts += decimalToPaise(inv.couponDiscountInr);
    cgst += decimalToPaise(inv.cgstAmountInr);
    sgst += decimalToPaise(inv.sgstAmountInr);
    utgst += decimalToPaise(inv.utgstAmountInr);
    igst += decimalToPaise(inv.igstAmountInr);
    totTax += decimalToPaise(inv.productTaxAmountInr);

    for (const it of inv.items) {
      const k = `${it.hsnCode}|${it.gstRate.toFixed(2)}`;
      const cur = hsnMap.get(k) ?? { hsn: it.hsnCode, rate: it.gstRate.toFixed(2), qty: 0, taxable: 0, cgst: 0, sgst: 0, utgst: 0, igst: 0, total: 0 };
      cur.qty += it.quantity;
      cur.taxable += decimalToPaise(it.taxableAmountInr);
      cur.cgst += decimalToPaise(it.cgstAmountInr);
      cur.sgst += decimalToPaise(it.sgstAmountInr);
      cur.utgst += decimalToPaise(it.utgstAmountInr);
      cur.igst += decimalToPaise(it.igstAmountInr);
      cur.total += decimalToPaise(it.gstAmountInr);
      hsnMap.set(k, cur);
    }
  }

  for (const cn of creditNotes) {
    if (cn.taxReductionEligible) {
      cnTaxAdj += decimalToPaise(cn.totalTaxAdjustmentInr);
    }
  }

  return {
    range: info,
    disclaimer: "Operational summary from recorded invoice/credit-note snapshots. Not a filed statutory GST return (GSTR-1/GSTR-3B).",
    summary: {
      invoiceCount: invoices.length,
      creditNoteCount: creditNotes.length,
      taxableSalesInr: paiseStr(taxable),
      discountsInr: paiseStr(discounts),
      cgstInr: paiseStr(cgst),
      sgstInr: paiseStr(sgst),
      utgstInr: paiseStr(utgst),
      igstInr: paiseStr(igst),
      totalTaxInr: paiseStr(totTax),
      creditNoteTaxAdjustmentInr: paiseStr(cnTaxAdj),
    },
    byHsnAndRate: Array.from(hsnMap.values()).map((h) => ({
      hsnCode: h.hsn,
      gstRate: h.rate,
      quantity: h.qty,
      taxableInr: paiseStr(h.taxable),
      cgstInr: paiseStr(h.cgst),
      sgstInr: paiseStr(h.sgst),
      utgstInr: paiseStr(h.utgst),
      igstInr: paiseStr(h.igst),
      totalTaxInr: paiseStr(h.total),
    })),
    documents: [
      ...invoices.map((inv) => ({
        documentType: "TAX_INVOICE" as const,
        documentNumber: inv.documentNumber,
        orderReference: inv.order.orderReference,
        issueDate: inv.issueDate.toISOString(),
        taxableInr: inv.productTaxableAmountInr.toFixed(2),
        taxInr: inv.productTaxAmountInr.toFixed(2),
        totalInr: inv.invoiceTotalInr.toFixed(2),
        taxReductionEligible: false,
      })),
      ...creditNotes.map((cn) => ({
        documentType: "CREDIT_NOTE" as const,
        documentNumber: cn.documentNumber,
        orderReference: cn.order.orderReference,
        issueDate: cn.issueDate.toISOString(),
        taxableInr: cn.taxableAdjustmentInr.toFixed(2),
        taxInr: cn.totalTaxAdjustmentInr.toFixed(2),
        totalInr: cn.creditNoteTotalInr.toFixed(2),
        taxReductionEligible: cn.taxReductionEligible,
      })),
    ],
  };
}

export async function buildInventoryReport(
  range: { info: ReportRangeInfo; startUtc: Date; endUtc: Date },
  db: PrismaClient = getPrisma(),
): Promise<InventoryReportDto> {
  const { info, startUtc, endUtc } = range;

  const variants = await db.productVariant.findMany({
    where: {
      product: {
        brand: info.fixtureMode ? { slug: "preview-fixture-catalogue" } : { slug: { not: "preview-fixture-catalogue" } },
      },
    },
    include: { product: { select: { name: true } } },
    orderBy: { sku: "asc" },
  });

  const reservedMap = await getActiveReservedQuantityMap(variants.map((v) => v.id), db);
  const [movements, restockedInPeriod, nonSellableInPeriod] = await Promise.all([
    db.inventoryMovement.findMany({
      where: {
        variantId: { in: variants.map((v) => v.id) },
        createdAt: { gte: startUtc, lte: endUtc },
      },
      include: { variant: { select: { sku: true, product: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.returnCaseItem.aggregate({
      where: {
        createdAt: { gte: startUtc, lte: endUtc },
        returnCase: { isPreviewFixture: info.fixtureMode },
      },
      _sum: { restockedQuantity: true },
    }),
    db.returnCaseItem.aggregate({
      where: {
        createdAt: { gte: startUtc, lte: endUtc },
        disposition: { in: ["QUARANTINED_DAMAGED", "EXPIRED_WRITEOFF"] },
        returnCase: { isPreviewFixture: info.fixtureMode },
      },
      _sum: { quantity: true },
    }),
  ]);

  let lowStock = 0;
  let outOfStock = 0;
  let unconfigured = 0;
  let totalPhysical = 0;
  let totalReserved = 0;
  let totalAvailable = 0;

  const items: InventoryReportDto["items"] = variants.map((v) => {
    const reserved = reservedMap.get(v.id) ?? 0;
    totalReserved += reserved;
    if (!v.manageStock || v.stockQuantity === null) {
      unconfigured += 1;
      return {
        variantId: v.id,
        sku: v.sku,
        productName: v.product.name,
        manageStock: v.manageStock,
        stockQuantity: v.stockQuantity,
        reservedQuantity: reserved,
        availableQuantity: null,
        lowStockThreshold: v.lowStockThreshold,
        status: "UNCONFIGURED",
      };
    }
    const available = Math.max(0, v.stockQuantity - reserved);
    totalPhysical += v.stockQuantity;
    totalAvailable += available;
    const threshold = v.lowStockThreshold ?? 5;
    let status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" = "IN_STOCK";
    if (available <= 0) {
      status = "OUT_OF_STOCK";
      outOfStock += 1;
    } else if (available <= threshold) {
      status = "LOW_STOCK";
      lowStock += 1;
    }
    return {
      variantId: v.id,
      sku: v.sku,
      productName: v.product.name,
      manageStock: v.manageStock,
      stockQuantity: v.stockQuantity,
      reservedQuantity: reserved,
      availableQuantity: available,
      lowStockThreshold: v.lowStockThreshold,
      status,
    };
  });

  return {
    range: info,
    summary: {
      totalSkus: variants.length,
      lowStockCount: lowStock,
      outOfStockCount: outOfStock,
      unconfiguredCount: unconfigured,
      totalPhysicalUnits: totalPhysical,
      totalActiveReserved: totalReserved,
      totalAvailableUnits: totalAvailable,
      restockedInPeriod: restockedInPeriod._sum.restockedQuantity ?? 0,
      damagedOrNonSellableInPeriod: nonSellableInPeriod._sum.quantity ?? 0,
    },
    items,
    recentMovements: movements.map((m) => ({
      id: m.id,
      sku: m.variant.sku,
      productName: m.variant.product.name,
      type: m.type,
      quantityDelta: m.quantityDelta,
      reason: m.reason,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

// ───────── Exports (CSV, XLSX, PDF) ─────────

export function buildCsvExport(headers: string[], rows: unknown[][]): string {
  const esc = (v: unknown) => {
    const safe = sanitizeSpreadsheetCell(v);
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
}

function xmlEsc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetters(idx: number): string {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * Generates a valid OOXML .xlsx workbook using fflate (zero native deps, zero CVEs).
 * Every string cell uses t="inlineStr" and passes through sanitizeSpreadsheetCell(),
 * making it completely immune to Excel formula injection.
 */
export function buildXlsxExport(sheetName: string, headers: string[], rows: unknown[][]): Uint8Array {
  const allRows = [headers, ...rows];
  const rowXml = allRows
    .map((cells, rIdx) => {
      const cellsXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetters(cIdx)}${rIdx + 1}`;
          const styleAttr = rIdx === 0 ? ' s="1"' : "";
          const safe = xmlEsc(sanitizeSpreadsheetCell(val));
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${safe}</t></is></c>`;
        })
        .join("");
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join("");

  const safeSheet = xmlEsc(sheetName.slice(0, 31));
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        "</Types>",
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        "</Relationships>",
    ),
    "xl/workbook.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        "</Relationships>",
    ),
    "xl/styles.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF102B3F"/></patternFill></fill></fills>' +
        '<borders count="1"><border/></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
        "</styleSheet>",
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`,
    ),
  };

  return zipSync(files, { level: 6 });
}

export async function buildSummaryReportPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: unknown[][],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(16 / 255, 43 / 255, 63 / 255);
  const dark = rgb(23 / 255, 27 / 255, 30 / 255);
  const slate = rgb(100 / 255, 116 / 255, 139 / 255);
  const border = rgb(226 / 255, 230 / 255, 235 / 255);

  const pageW = 841.89; // Landscape A4 for wide report tables
  const pageH = 595.28;
  const margin = 32;
  const contentW = pageW - margin * 2;
  const colW = contentW / Math.max(1, headers.length);

  const sanitize = (v: unknown) =>
    String(v ?? "")
      .replace(/₹/g, "INR ")
      .replace(/[^\x20-\x7E]/g, " ")
      .trim();

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - margin;
  const drawHeader = () => {
    page.drawRectangle({ x: 0, y: pageH - 6, width: pageW, height: 6, color: navy });
    page.drawText(sanitize(title), { x: margin, y: y - 14, size: 14, font: bold, color: navy });
    page.drawText(sanitize(subtitle), { x: margin, y: y - 28, size: 8, font: regular, color: slate });
    y -= 42;
    page.drawRectangle({ x: margin, y: y - 18, width: contentW, height: 18, color: navy });
    headers.forEach((h, i) => {
      page.drawText(sanitize(h).slice(0, 20), { x: margin + i * colW + 4, y: y - 12, size: 7, font: bold, color: rgb(1, 1, 1) });
    });
    y -= 18;
  };
  drawHeader();

  for (const r of rows.slice(0, 500)) {
    if (y < 44) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - margin;
      drawHeader();
    }
    page.drawLine({ start: { x: margin, y: y - 16 }, end: { x: pageW - margin, y: y - 16 }, thickness: 0.4, color: border });
    r.forEach((v, i) => {
      page.drawText(sanitize(v).slice(0, 26), { x: margin + i * colW + 4, y: y - 11, size: 7, font: regular, color: dark });
    });
    y -= 16;
  }

  return pdf.save();
}
