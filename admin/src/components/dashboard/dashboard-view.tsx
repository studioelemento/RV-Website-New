"use client";

import {
  dashboardPresetLabels,
  resolveDashboardDateRange,
  type AdminDashboardPayloadDto,
  type DashboardDatePreset,
  type DashboardRecentOrderDto,
} from "@shared/admin-dashboard";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Inbox,
  IndianRupee,
  Package,
  ShoppingBag,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  type AdminBadgeTone,
  type AdminTableColumn,
} from "@/components/ui";
import {
  OrderStatusDonutChart,
  SalesAnalyticsChart,
  formatInr,
} from "./dashboard-charts";

type DashboardViewProps = {
  initialData: AdminDashboardPayloadDto;
};

function formatIstShortDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

function growthLabel(growth: number | null): { text: string; tone: AdminBadgeTone } {
  if (growth === null) {
    return { text: "No prior-period baseline", tone: "neutral" };
  }
  const sign = growth > 0 ? "+" : "";
  return {
    text: `${sign}${growth}% vs prior period`,
    tone: growth > 0 ? "success" : growth < 0 ? "warning" : "neutral",
  };
}

function statusBadgeTone(status: string): AdminBadgeTone {
  if (["PAID", "DELIVERED", "CONFIRMED", "RESOLVED", "CLOSED"].includes(status)) return "success";
  if (["PENDING_PAYMENT", "PENDING", "NEW", "AWAITING_RESPONSE", "IN_PROGRESS", "PARTIALLY_REFUNDED"].includes(status)) {
    return "warning";
  }
  if (["FAILED", "CANCELLED", "EXPIRED", "REFUNDED"].includes(status)) return "danger";
  return "info";
}

function stockBadge(status: string): { label: string; tone: AdminBadgeTone } {
  switch (status) {
    case "OUT_OF_STOCK":
      return { label: "Out of stock", tone: "danger" };
    case "LOW_STOCK":
      return { label: "Low stock", tone: "warning" };
    case "STOCK_NOT_CONFIGURED":
      return { label: "Stock not configured", tone: "warning" };
    case "PURCHASE_DISABLED":
      return { label: "Purchase disabled", tone: "neutral" };
    default:
      return { label: "Stock unmanaged", tone: "neutral" };
  }
}

export function DashboardView({ initialData }: DashboardViewProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminDashboardPayloadDto>(initialData);
  const [preset, setPreset] = useState<DashboardDatePreset>(initialData.range.preset);
  const [customFrom, setCustomFrom] = useState(initialData.range.fromDate);
  const [customTo, setCustomTo] = useState(initialData.range.toDate);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [productRankBy, setProductRankBy] = useState<"units" | "revenue">("units");

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadRange = useCallback(
    async (nextPreset: DashboardDatePreset, from?: string, to?: string) => {
      setDateError(null);
      if (nextPreset === "custom") {
        const validation = resolveDashboardDateRange({ preset: "custom", from, to });
        if (!validation.ok) {
          setDateError(validation.message);
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++seqRef.current;

      setLoading(true);
      setErrorMsg(null);

      try {
        const qs = new URLSearchParams({ preset: nextPreset });
        if (nextPreset === "custom" && from && to) {
          qs.set("from", from);
          qs.set("to", to);
        }
        if (data.fixtureMode) {
          qs.set("fixtureScope", "isolated_preview");
        }

        const res = await fetch(`/api/dashboard?${qs.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (reqId !== seqRef.current) return;

        if (res.status === 401) {
          router.push("/session-expired");
          return;
        }

        const payload = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: AdminDashboardPayloadDto;
          error?: { message?: string };
        };

        if (!res.ok || !payload.ok || !payload.data) {
          setErrorMsg(payload.error?.message || "Unable to load dashboard analytics right now.");
          setLoading(false);
          return;
        }

        setData(payload.data);
        setPreset(payload.data.range.preset);
        setCustomFrom(payload.data.range.fromDate);
        setCustomTo(payload.data.range.toDate);
        setLoading(false);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (reqId === seqRef.current) {
          setErrorMsg("Unable to reach dashboard analytics service.");
          setLoading(false);
        }
      }
    },
    [data.fixtureMode, router],
  );

  const recentOrderCols: AdminTableColumn<DashboardRecentOrderDto>[] = [
    {
      key: "orderReference",
      header: "Order Ref",
      render: (row) => (
        <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 600 }}>
          {row.orderReference}
        </span>
      ),
    },
    { key: "customerName", header: "Customer", render: (row) => row.customerName },
    { key: "createdAt", header: "Date", render: (row) => formatIstShortDate(row.createdAt) },
    {
      key: "finalPayableAmountInr",
      header: "Amount",
      align: "right",
      render: (row) => formatInr(row.finalPayableAmountInr),
    },
    {
      key: "paymentStatus",
      header: "Payment",
      render: (row) => (
        <AdminStatusBadge tone={statusBadgeTone(row.paymentStatus)}>{row.paymentStatus}</AdminStatusBadge>
      ),
    },
    {
      key: "orderStatus",
      header: "Order Status",
      render: (row) => (
        <AdminStatusBadge tone={statusBadgeTone(row.orderStatus)}>{row.orderStatus}</AdminStatusBadge>
      ),
    },
  ];

  const { kpis } = data;
  const topProductList = data.topProducts
    ? productRankBy === "units"
      ? data.topProducts.byUnits
      : data.topProducts.byRevenue
    : [];

  return (
    <div>
      {data.fixtureMode ? (
        <div role="status" className="admin-alert admin-alert-warning" style={{ marginBottom: "1rem" }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>
            <strong>ISOLATED DEVELOPMENT FIXTURE PREVIEW</strong> — Displaying isolated test orders, enquiries, reviews, and stock alerts. Genuine RV Brothers analytics remain strictly separated.
          </span>
        </div>
      ) : null}

      <AdminPageHeader
        title="Dashboard"
        description={`Reporting window: ${data.range.fromDate} to ${data.range.toDate} (${data.range.timezone}).`}
        actions={
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center" }}>
            <label htmlFor="dashboard-date-preset" className="sr-only">
              Reporting period
            </label>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
              <Calendar size={16} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
              <select
                id="dashboard-date-preset"
                aria-label="Reporting period"
                value={preset}
                disabled={loading}
                onChange={(e) => {
                  const next = e.target.value as DashboardDatePreset;
                  setPreset(next);
                  if (next !== "custom") {
                    void loadRange(next);
                  }
                }}
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem", padding: "0.35rem 0.75rem", fontSize: "0.86rem" }}
              >
                {(Object.keys(dashboardPresetLabels) as DashboardDatePreset[]).map((key) => (
                  <option key={key} value={key}>
                    {dashboardPresetLabels[key]}
                  </option>
                ))}
              </select>
            </div>

            {preset === "custom" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
                <input
                  type="date"
                  aria-label="Custom start date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="admin-input"
                  style={{ width: "auto", minHeight: "2.35rem", padding: "0.3rem 0.6rem", fontSize: "0.84rem" }}
                />
                <span style={{ fontSize: "0.82rem", color: "var(--admin-muted)" }}>to</span>
                <input
                  type="date"
                  aria-label="Custom end date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="admin-input"
                  style={{ width: "auto", minHeight: "2.35rem", padding: "0.3rem 0.6rem", fontSize: "0.84rem" }}
                />
                <AdminButton
                  variant="primary"
                  size="sm"
                  disabled={loading}
                  onClick={() => void loadRange("custom", customFrom, customTo)}
                >
                  Apply
                </AdminButton>
              </div>
            ) : null}
          </div>
        }
      />

      {dateError ? (
        <div role="alert" className="admin-alert admin-alert-error" style={{ marginBottom: "1rem" }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>{dateError}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <AdminSectionPanel>
          <AdminErrorState
            description={errorMsg}
            onRetry={() => void loadRange(preset, customFrom, customTo)}
          />
        </AdminSectionPanel>
      ) : loading ? (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          <AdminSectionPanel>
            <AdminLoadingSkeleton rows={2} columns={4} />
          </AdminSectionPanel>
          <AdminSectionPanel>
            <AdminLoadingSkeleton rows={4} columns={3} />
          </AdminSectionPanel>
        </div>
      ) : (
        <>
          {/* Quick Actions */}
          {data.quickActions.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.15rem" }}>
              {data.quickActions.map((qa) => (
                <Link
                  key={qa.id}
                  href={qa.href}
                  className="admin-btn admin-btn-secondary admin-btn-sm"
                  style={{ fontSize: "0.82rem" }}
                >
                  <span>{qa.label}</span>
                  {!qa.moduleAvailable ? (
                    <span style={{ fontSize: "0.72rem", color: "var(--admin-muted)", fontWeight: 500 }}>
                      ({qa.plannedPhase})
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          ) : null}

          {/* Four Primary KPI Cards */}
          {(kpis.netSales || kpis.orders || kpis.customers || kpis.enquiries) ? (
            <section aria-label="Primary performance metrics" className="admin-kpi-grid">
              {kpis.netSales ? (
                <div className="admin-kpi-card">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--admin-muted)" }}>
                      Net Sales
                    </span>
                    <IndianRupee size={17} style={{ color: "var(--admin-active)" }} aria-hidden="true" />
                  </div>
                  {kpis.netSales.netSalesCalculable && kpis.netSales.netSalesInr !== null ? (
                    <>
                      <p style={{ margin: 0, fontSize: "1.6rem", fontWeight: 700, color: "var(--admin-navy)", fontVariantNumeric: "tabular-nums" }}>
                        {formatInr(kpis.netSales.netSalesInr)}
                      </p>
                      <div>
                        <AdminStatusBadge tone={growthLabel(kpis.netSales.growthPercent).tone}>
                          {growthLabel(kpis.netSales.growthPercent).text}
                        </AdminStatusBadge>
                      </div>
                      <p style={{ margin: "0.2rem 0 0", fontSize: "0.75rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                        Payments {formatInr(kpis.netSales.totalCustomerPaymentsInr)} · Refunds -{formatInr(kpis.netSales.refundedTotalInr)} · Net collected {formatInr(kpis.netSales.netCollectedPaymentsInr ?? 0)}
                      </p>
                      <p style={{ margin: 0, fontSize: "0.74rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                        Merchandise {formatInr(kpis.netSales.merchandiseGrossInr ?? 0)} (Ex-GST {formatInr(kpis.netSales.merchandiseExGstInr ?? 0)}, GST {formatInr(kpis.netSales.gstIncludedInr ?? 0)}) · Shipping {formatInr(kpis.netSales.shippingCollectedInr ?? 0)} · Discounts -{formatInr(kpis.netSales.couponDiscountsInr ?? 0)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p style={{ margin: 0, fontSize: "1.35rem", fontWeight: 700, color: "var(--admin-warning)" }}>
                        Unavailable
                      </p>
                      <div>
                        <AdminStatusBadge tone="warning">
                          Incomplete ({kpis.netSales.partialRefundOrderCount} partial refund{kpis.netSales.partialRefundOrderCount === 1 ? "" : "s"})
                        </AdminStatusBadge>
                      </div>
                      <p style={{ margin: "0.2rem 0 0", fontSize: "0.75rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                        Verified payments {formatInr(kpis.netSales.totalCustomerPaymentsInr)} · Confirmed full refunds {formatInr(kpis.netSales.refundedTotalInr)} · Exact partial refund amounts require Phases 9–10.
                      </p>
                    </>
                  )}
                </div>
              ) : null}

              {kpis.orders ? (
                <div className="admin-kpi-card">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--admin-muted)" }}>
                      Total Orders
                    </span>
                    <ShoppingBag size={17} style={{ color: "var(--admin-active)" }} aria-hidden="true" />
                  </div>
                  <p style={{ margin: 0, fontSize: "1.6rem", fontWeight: 700, color: "var(--admin-navy)", fontVariantNumeric: "tabular-nums" }}>
                    {kpis.orders.totalPlacedOrders}
                  </p>
                  <div>
                    <AdminStatusBadge tone={growthLabel(kpis.orders.growthPercent).tone}>
                      {growthLabel(kpis.orders.growthPercent).text}
                    </AdminStatusBadge>
                  </div>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.76rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                    {kpis.orders.paidOrders} paid · {kpis.orders.awaitingPaymentOrders} awaiting payment · {kpis.orders.cancelledOrExpiredOrders} cancelled/expired
                  </p>
                </div>
              ) : null}

              {kpis.customers ? (
                <div className="admin-kpi-card">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--admin-muted)" }}>
                      Unique Purchasing Customers
                    </span>
                    <Users size={17} style={{ color: "var(--admin-active)" }} aria-hidden="true" />
                  </div>
                  <p style={{ margin: 0, fontSize: "1.6rem", fontWeight: 700, color: "var(--admin-navy)", fontVariantNumeric: "tabular-nums" }}>
                    {kpis.customers.uniqueCustomers}
                  </p>
                  <div>
                    <AdminStatusBadge tone={growthLabel(kpis.customers.growthPercent).tone}>
                      {growthLabel(kpis.customers.growthPercent).text}
                    </AdminStatusBadge>
                  </div>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.76rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                    {kpis.customers.paidCustomers} verified paid buyer{kpis.customers.paidCustomers === 1 ? "" : "s"} (excludes unpaid, cancelled &amp; refunded
                    {kpis.customers.excludedRefundedCustomers > 0
                      ? `; ${kpis.customers.excludedRefundedCustomers} refunded-only excluded`
                      : ""}
                    )
                  </p>
                </div>
              ) : null}

              {kpis.enquiries ? (
                <div className="admin-kpi-card">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--admin-muted)" }}>
                      Business Enquiries
                    </span>
                    <Inbox size={17} style={{ color: "var(--admin-active)" }} aria-hidden="true" />
                  </div>
                  <p style={{ margin: 0, fontSize: "1.6rem", fontWeight: 700, color: "var(--admin-navy)", fontVariantNumeric: "tabular-nums" }}>
                    {kpis.enquiries.totalEnquiries}
                  </p>
                  <div>
                    <AdminStatusBadge tone={growthLabel(kpis.enquiries.growthPercent).tone}>
                      {growthLabel(kpis.enquiries.growthPercent).text}
                    </AdminStatusBadge>
                  </div>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.76rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                    {kpis.enquiries.newEnquiriesInPeriod} new in selected range (corporate &amp; B2B enquiries separate from sales)
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Sales Overview & Order Status Breakdown */}
          {(data.salesSeries || data.orderStatusBreakdown) ? (
            <div className="admin-dash-split admin-dash-split-weighted">
              {data.salesSeries ? (
                <AdminSectionPanel
                  title="Sales Overview"
                  description="Verified paid revenue and placed order volume reconciled in Asia/Kolkata."
                >
                  <SalesAnalyticsChart
                    buckets={data.salesSeries.buckets}
                    granularity={data.salesSeries.granularity}
                    canViewRevenue={data.salesSeries.canViewRevenue}
                    canViewVolume={data.salesSeries.canViewVolume}
                    netRevenueCalculable={data.salesSeries.netRevenueCalculable}
                    partialRefundOrderCount={data.salesSeries.partialRefundOrderCount}
                  />
                </AdminSectionPanel>
              ) : null}

              {data.orderStatusBreakdown ? (
                <AdminSectionPanel
                  title="Order Status Breakdown"
                  description="Placed order lifecycle distribution for the selected period."
                >
                  <OrderStatusDonutChart
                    totalOrders={data.orderStatusBreakdown.totalOrders}
                    slices={data.orderStatusBreakdown.slices}
                  />
                </AdminSectionPanel>
              ) : null}
            </div>
          ) : null}

          {/* Pending Operational Actions & Inventory Alerts */}
          {(data.pendingActions.length > 0 || data.inventoryAlerts) ? (
            <div className="admin-dash-split admin-dash-split-even">
              {data.pendingActions.length > 0 ? (
                <AdminSectionPanel
                  title="Pending Operational Actions"
                  description="Current unresolved workload across permitted modules (independent of date filter)."
                >
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.6rem" }}>
                    {data.pendingActions.map((action) => (
                      <li key={action.id}>
                        <Link
                          href={action.href}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "0.75rem",
                            padding: "0.65rem 0.85rem",
                            borderRadius: "9px",
                            border: "1px solid var(--admin-border)",
                            textDecoration: "none",
                            color: "var(--admin-text)",
                            background: "var(--admin-bg)",
                          }}
                        >
                          <div>
                            <span style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, color: "var(--admin-navy)" }}>
                              {action.label}
                            </span>
                            {!action.moduleAvailable ? (
                              <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                                Management module scheduled for {action.plannedPhase}
                              </span>
                            ) : null}
                          </div>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                            <AdminStatusBadge tone={action.tone}>{action.count}</AdminStatusBadge>
                            <ArrowRight size={15} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </AdminSectionPanel>
              ) : null}

              {data.inventoryAlerts ? (
                <AdminSectionPanel
                  title="Inventory Alerts"
                  description="Current stock readiness across published catalogue variants."
                  actions={
                    <Link href="/products/inventory" className="admin-link">
                      Open Inventory
                    </Link>
                  }
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.9rem" }}>
                    <AdminStatusBadge tone="danger">
                      {data.inventoryAlerts.outOfStockCount} Out of stock
                    </AdminStatusBadge>
                    <AdminStatusBadge tone="warning">
                      {data.inventoryAlerts.lowStockCount} Low stock
                    </AdminStatusBadge>
                    <AdminStatusBadge tone="neutral">
                      {data.inventoryAlerts.purchaseDisabledCount} Purchase disabled
                    </AdminStatusBadge>
                    <AdminStatusBadge tone="neutral">
                      {data.inventoryAlerts.notManagedCount} Stock unmanaged
                    </AdminStatusBadge>
                  </div>

                  {data.inventoryAlerts.items.length === 0 ? (
                    <AdminEmptyState
                      title="No inventory issues detected"
                      description="All actively managed published SKUs currently have sufficient available stock."
                    />
                  ) : (
                    <div className="admin-table-scroll">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Product &amp; SKU</th>
                            <th style={{ textAlign: "right" }}>Available</th>
                            <th>State</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.inventoryAlerts.items.map((item) => {
                            const badge = stockBadge(item.status);
                            return (
                              <tr key={item.variantId}>
                                <td>
                                  <span style={{ fontWeight: 600, color: "var(--admin-navy)" }}>
                                    {item.productName}
                                  </span>
                                  <span style={{ display: "block", fontSize: "0.76rem", fontFamily: "ui-monospace, Menlo, monospace", color: "var(--admin-muted)" }}>
                                    {item.sku}
                                  </span>
                                </td>
                                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                                  {item.availableStock !== null ? item.availableStock : "—"}
                                </td>
                                <td>
                                  <AdminStatusBadge tone={badge.tone}>{badge.label}</AdminStatusBadge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </AdminSectionPanel>
              ) : null}
            </div>
          ) : null}

          {/* Recent Orders & Business Enquiries */}
          {(data.recentOrders || data.enquiryOverview) ? (
            <div className="admin-dash-split admin-dash-split-even">
              {data.recentOrders ? (
                <AdminSectionPanel
                  title="Recent Orders"
                  description="Latest placed customer orders (personal contact & address fields excluded)."
                  flush
                  actions={
                    <Link href="/orders" className="admin-link">
                      View all orders
                    </Link>
                  }
                >
                  <AdminDataTable
                    caption="Recent customer orders"
                    columns={recentOrderCols}
                    rows={data.recentOrders}
                    rowKey={(row) => row.orderReference}
                    emptyTitle="No orders placed yet"
                    emptyDescription="Verified customer orders will appear here once guest checkout is active."
                  />
                </AdminSectionPanel>
              ) : null}

              {data.enquiryOverview ? (
                <AdminSectionPanel
                  title="Business Enquiry Overview"
                  description={`${data.enquiryOverview.actionableNewCount} actionable enquiries awaiting response across corporate divisions.`}
                  actions={
                    <Link href="/enquiries" className="admin-link">
                      View enquiries
                    </Link>
                  }
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.95rem" }}>
                    {data.enquiryOverview.divisionBreakdown.map((div) => (
                      <span key={div.key} className="admin-perm-chip" style={{ fontFamily: "inherit" }}>
                        {div.label}: <strong>{div.count}</strong>
                      </span>
                    ))}
                  </div>

                  {data.enquiryOverview.recent.length === 0 ? (
                    <AdminEmptyState
                      title="No business enquiries recorded"
                      description="Submissions from /contact will appear here."
                    />
                  ) : (
                    <div className="admin-table-scroll">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Reference</th>
                            <th>Contact / Organisation</th>
                            <th>Division</th>
                            <th>Date</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.enquiryOverview.recent.map((enq) => (
                            <tr key={enq.reference}>
                              <td style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 600 }}>
                                {enq.reference}
                              </td>
                              <td>{enq.displayName}</td>
                              <td>{enq.categoryLabel}</td>
                              <td>{formatIstShortDate(enq.createdAt)}</td>
                              <td>
                                <AdminStatusBadge tone={statusBadgeTone(enq.status)}>{enq.status}</AdminStatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </AdminSectionPanel>
              ) : null}
            </div>
          ) : null}

          {/* Top-Selling Products */}
          {data.topProducts ? (
            <AdminSectionPanel
              title="Top-Selling Products"
              description="Ranked across verified paid, non-refunded items within the selected reporting period."
              actions={
                <div role="group" aria-label="Product ranking metric" style={{ display: "inline-flex", border: "1px solid var(--admin-border)", borderRadius: "8px", overflow: "hidden" }}>
                  <button
                    type="button"
                    onClick={() => setProductRankBy("units")}
                    style={{
                      border: 0,
                      padding: "0.35rem 0.7rem",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      background: productRankBy === "units" ? "var(--admin-navy)" : "var(--admin-surface)",
                      color: productRankBy === "units" ? "#ffffff" : "var(--admin-muted)",
                    }}
                  >
                    By units
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductRankBy("revenue")}
                    style={{
                      border: 0,
                      padding: "0.35rem 0.7rem",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      background: productRankBy === "revenue" ? "var(--admin-navy)" : "var(--admin-surface)",
                      color: productRankBy === "revenue" ? "#ffffff" : "var(--admin-muted)",
                    }}
                  >
                    By revenue
                  </button>
                </div>
              }
            >
              {topProductList.length === 0 ? (
                <AdminEmptyState
                  icon={<Package size={20} />}
                  title="No completed product sales in this range"
                  description="Rankings by units sold and merchandise revenue will populate once genuine purchases are verified."
                />
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th style={{ textAlign: "right" }}>Units Sold</th>
                        <th style={{ textAlign: "right" }}>Merchandise Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProductList.map((prod) => (
                        <tr key={prod.productId}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                              {prod.thumbnailUrl ? (
                                <Image
                                  src={prod.thumbnailUrl}
                                  alt={prod.productName}
                                  width={38}
                                  height={38}
                                  unoptimized
                                  style={{ borderRadius: "6px", border: "1px solid var(--admin-border)", objectFit: "cover" }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: "38px",
                                    height: "38px",
                                    borderRadius: "6px",
                                    background: "var(--admin-bg)",
                                    border: "1px solid var(--admin-border)",
                                    display: "grid",
                                    placeItems: "center",
                                    color: "var(--admin-muted)",
                                    flexShrink: 0,
                                  }}
                                  aria-hidden="true"
                                >
                                  <Package size={16} />
                                </div>
                              )}
                              <span style={{ fontWeight: 600, color: "var(--admin-navy)" }}>
                                {prod.productName}
                              </span>
                            </div>
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                            {prod.unitsSold}
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                            {formatInr(prod.merchandiseRevenueInr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminSectionPanel>
          ) : null}
        </>
      )}
    </div>
  );
}
