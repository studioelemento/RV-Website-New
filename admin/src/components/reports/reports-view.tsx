"use client";

import { AlertCircle, Download, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  CustomerReportDto,
  InventoryReportDto,
  OrderReportDto,
  ProductReportDto,
  ReportDatePreset,
  ReportType,
  SalesReportDto,
  TaxReportDto,
} from "@shared/admin-phase9b";
import {
  AdminButton,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  useAdminToast,
} from "@/components/ui";
import { formatOrderDate, formatOrderInr } from "@/components/orders/order-badges";

const REPORT_TABS: { id: ReportType; label: string }[] = [
  { id: "sales", label: "Sales" },
  { id: "orders", label: "Orders" },
  { id: "products", label: "Products" },
  { id: "customers", label: "Customers" },
  { id: "taxes", label: "Taxes" },
  { id: "inventory", label: "Inventory" },
];

const PRESETS: { id: ReportDatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "this_month", label: "This month" },
  { id: "custom", label: "Custom" },
];

export function ReportsView({
  initialFixtureMode,
  canExport,
}: {
  initialFixtureMode?: boolean;
  canExport: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [reportType, setReportType] = useState<ReportType>("sales");
  const [preset, setPreset] = useState<ReportDatePreset>("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<{ type: ReportType; data: unknown } | null>(null);

  const buildQs = useCallback(() => {
    const qs = new URLSearchParams({ preset });
    if (preset === "custom") {
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
    }
    if (initialFixtureMode) qs.set("fixturePreview", "1");
    return qs.toString();
  }, [preset, fromDate, toDate, initialFixtureMode]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${reportType}?${buildQs()}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: unknown; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load report.");
        setPayload(null);
        return;
      }
      setPayload({ type: reportType, data: json.data });
    } catch {
      setError("Network error while loading report.");
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [reportType, buildQs]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadReport(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReport]);

  function triggerExport(format: "csv" | "xlsx" | "pdf") {
    const url = `/api/reports/${reportType}/export?${buildQs()}&format=${format}`;
    window.open(url, "_blank", "noopener,noreferrer");
    pushToast({ tone: "success", title: `Preparing ${reportType.toUpperCase()} export (${format.toUpperCase()}).` });
  }

  const activeData = payload && payload.type === reportType ? payload.data : null;
  const sales = reportType === "sales" ? (activeData as SalesReportDto | null) : null;
  const orders = reportType === "orders" ? (activeData as OrderReportDto | null) : null;
  const products = reportType === "products" ? (activeData as ProductReportDto | null) : null;
  const customers = reportType === "customers" ? (activeData as CustomerReportDto | null) : null;
  const taxes = reportType === "taxes" ? (activeData as TaxReportDto | null) : null;
  const inventory = reportType === "inventory" ? (activeData as InventoryReportDto | null) : null;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {initialFixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Mode</strong> — Reports include isolated test fixture records only (genuine data excluded).</span>
        </div>
      )}

      <AdminPageHeader
        title="Reports & Analytics"
        description="Operational reporting in Asia/Kolkata (IST) separating original purchase cohorts from actual payment/refund dates."
        actions={
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
            {canExport && (
              <>
                <AdminButton variant="secondary" size="sm" leftIcon={<Download size={13} aria-hidden="true" />} onClick={() => triggerExport("csv")}>CSV</AdminButton>
                <AdminButton variant="secondary" size="sm" leftIcon={<Download size={13} aria-hidden="true" />} onClick={() => triggerExport("xlsx")}>Excel</AdminButton>
                <AdminButton variant="secondary" size="sm" leftIcon={<Download size={13} aria-hidden="true" />} onClick={() => triggerExport("pdf")}>PDF</AdminButton>
              </>
            )}
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw size={13} aria-hidden="true" />} onClick={() => void loadReport()} disabled={loading}>Refresh</AdminButton>
          </div>
        }
      />

      {/* Tabs */}
      <div role="tablist" aria-label="Report categories" className="admin-tabs">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={reportType === t.id}
            className={`admin-tab-btn${reportType === t.id ? " is-active" : ""}`}
            onClick={() => {
              setError(null);
              setPayload(null);
              setReportType(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Date Filter Bar */}
      <AdminSectionPanel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          <select aria-label="Reporting date preset" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={preset} onChange={(e) => setPreset(e.target.value as ReportDatePreset)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {preset === "custom" && (
            <>
              <input type="date" aria-label="From date" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              <input type="date" aria-label="To date" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </>
          )}
          <span style={{ fontSize: "0.79rem", color: "var(--admin-muted)", marginLeft: "auto" }}>
            Timezone: <strong>Asia/Kolkata</strong>
          </span>
        </div>
      </AdminSectionPanel>

      {error && (
        <AdminSectionPanel>
          <p style={{ margin: 0, color: "#B91C1C" }}>{error}</p>
        </AdminSectionPanel>
      )}

      {loading && !activeData && (
        <AdminSectionPanel>
          <p style={{ margin: 0, color: "var(--admin-muted)" }}>Computing report...</p>
        </AdminSectionPanel>
      )}

      {/* A. SALES REPORT */}
      {sales && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1rem" }}>
            <AdminSectionPanel title="Perspective A — Original Purchase Period (paidAt Cohort)">
              <p style={{ margin: "0 0 0.75rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>{sales.originalPurchaseCohort.note}</p>
              <dl style={{ margin: 0, display: "grid", gap: "0.4rem", fontSize: "0.86rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Verified paid orders</dt><dd style={{ margin: 0, fontWeight: 600 }}>{sales.originalPurchaseCohort.verifiedPaidOrders}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Gross customer payments</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.originalPurchaseCohort.grossCustomerPaymentsInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Confirmed refunds (cohort)</dt><dd style={{ margin: 0 }}>−{formatOrderInr(sales.originalPurchaseCohort.confirmedRefundsAgainstCohortInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--admin-border)", paddingTop: "0.4rem", fontWeight: 700 }}><dt>Net collected payments</dt><dd style={{ margin: 0 }}>{sales.originalPurchaseCohort.netCalculable && sales.originalPurchaseCohort.netCollectedPaymentsInr !== null ? formatOrderInr(sales.originalPurchaseCohort.netCollectedPaymentsInr) : "Unavailable"}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.8rem" }}><dt>Taxable value</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.originalPurchaseCohort.taxableValueInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.8rem" }}><dt>GST included</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.originalPurchaseCohort.gstIncludedInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.8rem" }}><dt>Shipping charges</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.originalPurchaseCohort.shippingChargesInr)}</dd></div>
              </dl>
            </AdminSectionPanel>

            <AdminSectionPanel title="Perspective B — Payment & Refund Activity (Actual Dates)">
              <p style={{ margin: "0 0 0.75rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>{sales.paymentAndRefundActivity.note}</p>
              <dl style={{ margin: 0, display: "grid", gap: "0.4rem", fontSize: "0.86rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Payments recorded</dt><dd style={{ margin: 0, fontWeight: 600 }}>{sales.paymentAndRefundActivity.paymentsCount}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Verified payments in period</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.paymentAndRefundActivity.verifiedPaymentsInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Completed refunds ({sales.paymentAndRefundActivity.completedRefundsCount})</dt><dd style={{ margin: 0 }}>−{formatOrderInr(sales.paymentAndRefundActivity.confirmedRefundsCompletedInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--admin-border)", paddingTop: "0.4rem", fontWeight: 700 }}><dt>Net payment activity</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.paymentAndRefundActivity.netPaymentActivityInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.8rem" }}><dt>Coupon discounts</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.paymentAndRefundActivity.couponDiscountsInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.8rem" }}><dt>Merchandise gross</dt><dd style={{ margin: 0 }}>{formatOrderInr(sales.paymentAndRefundActivity.merchandiseGrossInr)}</dd></div>
              </dl>
            </AdminSectionPanel>
          </div>

          <AdminSectionPanel title="Daily Series (IST)">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Date</th>
                    <th style={{ textAlign: "right" }}>Paid Orders</th>
                    <th style={{ textAlign: "right" }}>Cohort Payments</th>
                    <th style={{ textAlign: "right" }}>Activity Payments</th>
                    <th style={{ textAlign: "right" }}>Activity Refunds</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.dailySeries.filter((d) => d.ordersCount > 0 || Number(d.activityRefundsInr) > 0).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--admin-muted)", padding: "1rem" }}>No paid order or refund activity in this range.</td></tr>
                  ) : (
                    sales.dailySeries.filter((d) => d.ordersCount > 0 || Number(d.activityRefundsInr) > 0).map((d) => (
                      <tr key={d.date}>
                        <td>{d.date}</td>
                        <td style={{ textAlign: "right" }}>{d.ordersCount}</td>
                        <td style={{ textAlign: "right" }}>{formatOrderInr(d.cohortPaymentsInr)}</td>
                        <td style={{ textAlign: "right" }}>{formatOrderInr(d.activityPaymentsInr)}</td>
                        <td style={{ textAlign: "right" }}>{formatOrderInr(d.activityRefundsInr)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* B. ORDERS REPORT */}
      {orders && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
            <div className="admin-stat-card"><div className="admin-stat-label">Placed</div><div className="admin-stat-value">{orders.summary.totalPlaced}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Verified Paid</div><div className="admin-stat-value">{orders.summary.verifiedPaid}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Delivered</div><div className="admin-stat-value">{orders.summary.delivered}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Avg Dispatch (hrs)</div><div className="admin-stat-value">{orders.summary.avgHoursToDispatch ?? "—"}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Avg Delivery (hrs)</div><div className="admin-stat-value">{orders.summary.avgHoursToDelivery ?? "—"}</div></div>
          </div>
          <AdminSectionPanel title="Orders Breakdown">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr><th style={{ textAlign: "left" }}>Order Ref</th><th style={{ textAlign: "left" }}>Date</th><th style={{ textAlign: "left" }}>Status</th><th style={{ textAlign: "left" }}>Payment</th><th style={{ textAlign: "right" }}>Total</th><th style={{ textAlign: "right" }}>Refunded</th></tr>
                </thead>
                <tbody>
                  {orders.rows.map((o) => (
                    <tr key={o.orderReference}>
                      <td><strong>{o.orderReference}</strong></td>
                      <td>{formatOrderDate(o.createdAt)}</td>
                      <td>{o.orderStatus}</td>
                      <td>{o.paymentStatus}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(o.finalPayableAmountInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(o.confirmedRefundedInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* C. PRODUCTS REPORT */}
      {products && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
            <div className="admin-stat-card"><div className="admin-stat-label">Units Sold</div><div className="admin-stat-value">{products.totals.unitsSold}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Returned Qty</div><div className="admin-stat-value">{products.totals.returnedQty}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Merchandise Sales</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{formatOrderInr(products.totals.merchandiseSalesInr)}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Discounts Allocated</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{formatOrderInr(products.totals.discountAllocatedInr)}</div></div>
          </div>
          <AdminSectionPanel title="Product & SKU Sales Ranking">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr><th style={{ textAlign: "left" }}>SKU</th><th style={{ textAlign: "left" }}>Product</th><th style={{ textAlign: "right" }}>Units</th><th style={{ textAlign: "right" }}>Returned</th><th style={{ textAlign: "right" }}>Sales</th><th style={{ textAlign: "right" }}>Refunds</th></tr>
                </thead>
                <tbody>
                  {products.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--admin-muted)", padding: "1rem" }}>No paid SKU sales in this period.</td></tr>
                  ) : products.items.map((p) => (
                    <tr key={p.variantId}>
                      <td><strong>{p.sku}</strong></td>
                      <td>{p.productName}</td>
                      <td style={{ textAlign: "right" }}>{p.unitsSold}</td>
                      <td style={{ textAlign: "right" }}>{p.returnedQty}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(p.discountedSalesInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(p.confirmedRefundAllocatedInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* D. CUSTOMERS REPORT */}
      {customers && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
            <div className="admin-stat-card"><div className="admin-stat-label">Unique Purchasing</div><div className="admin-stat-value">{customers.summary.uniquePurchasingCustomers}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">New</div><div className="admin-stat-value">{customers.summary.newCustomers}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Returning</div><div className="admin-stat-value">{customers.summary.returningCustomers}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Verified Spending</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{formatOrderInr(customers.summary.verifiedSpendingInr)}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Avg Order Value</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{customers.summary.averageOrderValueInr ? formatOrderInr(customers.summary.averageOrderValueInr) : "—"}</div></div>
          </div>
          <AdminSectionPanel title="Purchasing Customers">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr><th style={{ textAlign: "left" }}>Customer</th><th style={{ textAlign: "left" }}>Segment</th><th style={{ textAlign: "right" }}>Paid Orders</th><th style={{ textAlign: "right" }}>Spending</th><th style={{ textAlign: "right" }}>Refunds</th></tr>
                </thead>
                <tbody>
                  {customers.items.map((c, idx) => (
                    <tr key={`${c.displayName}-${idx}`}>
                      <td><strong>{c.displayName}</strong>{c.email ? <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>{c.email}</div> : null}</td>
                      <td><AdminStatusBadge tone={c.segment === "RETURNING" ? "success" : "info"}>{c.segment}</AdminStatusBadge></td>
                      <td style={{ textAlign: "right" }}>{c.orderCount}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(c.verifiedSpendingInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(c.confirmedRefundsInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* E. TAX REPORT */}
      {taxes && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div role="note" className="admin-alert admin-alert-warning">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{taxes.disclaimer}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
            <div className="admin-stat-card"><div className="admin-stat-label">Invoices</div><div className="admin-stat-value">{taxes.summary.invoiceCount}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Credit Notes</div><div className="admin-stat-value">{taxes.summary.creditNoteCount}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Taxable Sales</div><div className="admin-stat-value" style={{ fontSize: "1.1rem" }}>{formatOrderInr(taxes.summary.taxableSalesInr)}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Total GST</div><div className="admin-stat-value" style={{ fontSize: "1.1rem" }}>{formatOrderInr(taxes.summary.totalTaxInr)}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">CN Tax Adj.</div><div className="admin-stat-value" style={{ fontSize: "1.1rem" }}>{formatOrderInr(taxes.summary.creditNoteTaxAdjustmentInr)}</div></div>
          </div>
          <AdminSectionPanel title="HSN & GST Rate Summary">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr><th style={{ textAlign: "left" }}>HSN</th><th style={{ textAlign: "right" }}>Rate</th><th style={{ textAlign: "right" }}>Qty</th><th style={{ textAlign: "right" }}>Taxable</th><th style={{ textAlign: "right" }}>CGST</th><th style={{ textAlign: "right" }}>SGST</th><th style={{ textAlign: "right" }}>IGST</th><th style={{ textAlign: "right" }}>Total GST</th></tr>
                </thead>
                <tbody>
                  {taxes.byHsnAndRate.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--admin-muted)", padding: "1rem" }}>No invoices recorded in this period.</td></tr>
                  ) : taxes.byHsnAndRate.map((h) => (
                    <tr key={`${h.hsnCode}-${h.gstRate}`}>
                      <td><strong>{h.hsnCode}</strong></td>
                      <td style={{ textAlign: "right" }}>{h.gstRate}%</td>
                      <td style={{ textAlign: "right" }}>{h.quantity}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(h.taxableInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(h.cgstInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(h.sgstInr)}</td>
                      <td style={{ textAlign: "right" }}>{formatOrderInr(h.igstInr)}</td>
                      <td style={{ textAlign: "right" }}><strong>{formatOrderInr(h.totalTaxInr)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* F. INVENTORY REPORT */}
      {inventory && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
            <div className="admin-stat-card"><div className="admin-stat-label">Total SKUs</div><div className="admin-stat-value">{inventory.summary.totalSkus}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Available Units</div><div className="admin-stat-value">{inventory.summary.totalAvailableUnits}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Active Reserved</div><div className="admin-stat-value">{inventory.summary.totalActiveReserved}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Low Stock</div><div className="admin-stat-value">{inventory.summary.lowStockCount}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Out of Stock</div><div className="admin-stat-value">{inventory.summary.outOfStockCount}</div></div>
            <div className="admin-stat-card"><div className="admin-stat-label">Unconfigured</div><div className="admin-stat-value">{inventory.summary.unconfiguredCount}</div></div>
          </div>
          <AdminSectionPanel title="SKU Stock Snapshot">
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                <thead>
                  <tr><th style={{ textAlign: "left" }}>SKU</th><th style={{ textAlign: "left" }}>Product</th><th style={{ textAlign: "right" }}>Physical</th><th style={{ textAlign: "right" }}>Reserved</th><th style={{ textAlign: "right" }}>Available</th><th style={{ textAlign: "left" }}>Status</th></tr>
                </thead>
                <tbody>
                  {inventory.items.map((it) => (
                    <tr key={it.variantId}>
                      <td><strong>{it.sku}</strong></td>
                      <td>{it.productName}</td>
                      <td style={{ textAlign: "right" }}>{it.stockQuantity ?? "—"}</td>
                      <td style={{ textAlign: "right" }}>{it.reservedQuantity}</td>
                      <td style={{ textAlign: "right" }}>{it.availableQuantity ?? "—"}</td>
                      <td>
                        <AdminStatusBadge tone={it.status === "IN_STOCK" ? "success" : it.status === "LOW_STOCK" ? "warning" : it.status === "OUT_OF_STOCK" ? "danger" : "neutral"}>
                          {it.status.replace(/_/g, " ")}
                        </AdminStatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSectionPanel>
        </div>
      )}
    </div>
  );
}
