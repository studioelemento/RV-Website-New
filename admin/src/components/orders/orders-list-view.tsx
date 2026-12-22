"use client";

import Link from "next/link";
import { AlertCircle, Eye, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  ORDER_LIFECYCLE_LABELS,
  PAYMENT_STATUS_LABELS,
  type AdminOrderListItemDto,
  type AdminOrderListResponseDto,
} from "@shared/admin-orders";
import {
  AdminButton,
  AdminDataTable,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminToolbar,
  type AdminTableColumn,
} from "@/components/ui";
import {
  formatOrderDateTime,
  formatOrderInr,
  orderStatusTone,
  paymentStatusTone,
} from "./order-badges";

export function OrdersListView({
  initialFixtureMode,
  initialStatusFilter,
}: {
  initialFixtureMode?: boolean;
  initialStatusFilter?: string;
}) {
  const [data, setData] = useState<AdminOrderListResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState(initialStatusFilter || "ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [refundFilter, setRefundFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  const fixtureParam = initialFixtureMode ? "&fixturePreview=1" : "";

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sort,
      });
      if (search.trim()) qs.set("search", search.trim());
      if (orderStatus !== "ALL") qs.set("orderStatus", orderStatus);
      if (paymentStatus !== "ALL") qs.set("paymentStatus", paymentStatus);
      if (refundFilter !== "ALL") qs.set("refundFilter", refundFilter);
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
      const res = await fetch(`/api/orders?${qs.toString()}${fixtureParam}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: AdminOrderListResponseDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load orders.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading orders.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, sort, search, orderStatus, paymentStatus, refundFilter, fromDate, toDate, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOrders]);

  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const columns: AdminTableColumn<AdminOrderListItemDto>[] = [
    {
      key: "orderReference",
      header: "Order Ref",
      render: (row) => (
        <div style={{ display: "grid", gap: "0.2rem" }}>
          <Link
            href={`/orders/${encodeURIComponent(row.id)}${querySuffix}`}
            style={{ color: "var(--admin-sidebar)", fontWeight: 600, textDecoration: "none" }}
          >
            {row.orderReference}
          </Link>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
            {row.hasPendingCancellation && (
              <AdminStatusBadge tone="warning">Cancel Req</AdminStatusBadge>
            )}
            {row.hasOpenReturnCase && (
              <AdminStatusBadge tone="info">Return Case</AdminStatusBadge>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div style={{ display: "grid", gap: "0.1rem" }}>
          <span style={{ fontWeight: 500 }}>{row.customerDisplayName}</span>
          {row.customerEmail && (
            <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>{row.customerEmail}</span>
          )}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Order Date",
      render: (row) => <span style={{ fontSize: "0.84rem" }}>{formatOrderDateTime(row.createdAt)}</span>,
    },
    {
      key: "itemCount",
      header: "Items",
      align: "right",
      render: (row) => <span>{row.itemCount}</span>,
    },
    {
      key: "finalPayableAmountInr",
      header: "Total",
      align: "right",
      render: (row) => (
        <div style={{ display: "grid", gap: "0.1rem", textAlign: "right" }}>
          <span style={{ fontWeight: 600 }}>{formatOrderInr(row.finalPayableAmountInr)}</span>
          {Number(row.confirmedRefundedAmountInr) > 0 && (
            <span style={{ fontSize: "0.74rem", color: "var(--admin-muted)" }}>
              Ref: {formatOrderInr(row.confirmedRefundedAmountInr)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "paymentStatus",
      header: "Payment",
      render: (row) => (
        <AdminStatusBadge tone={paymentStatusTone(row.paymentStatus)}>
          {PAYMENT_STATUS_LABELS[row.paymentStatus] || row.paymentStatus}
        </AdminStatusBadge>
      ),
    },
    {
      key: "orderStatus",
      header: "Order Status",
      render: (row) => (
        <AdminStatusBadge tone={orderStatusTone(row.orderStatus)}>
          {ORDER_LIFECYCLE_LABELS[row.orderStatus] || row.orderStatus}
        </AdminStatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <Link
          href={`/orders/${encodeURIComponent(row.id)}${querySuffix}`}
          className="admin-btn admin-btn-secondary admin-btn-sm"
          style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
        >
          <Eye size={14} aria-hidden="true" />
          View Order
        </Link>
      ),
    },
  ];

  const summary = data?.summary;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            <strong>Isolated Development Fixture Orders</strong> — Displaying preview fixtures only. Genuine orders remain separate.
          </span>
        </div>
      )}

      <AdminPageHeader
        title="Orders"
        description="Manage guest orders, manual fulfilment progress, payment snapshots, cancellations, returns, and refunds."
        actions={
          <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadOrders()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      {/* Compact operational summary row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "0.85rem",
        }}
      >
        <div className="admin-stat-card">
          <div className="admin-stat-label">Total Orders</div>
          <div className="admin-stat-value">{summary ? summary.totalOrders : "—"}</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-label">Requiring Processing</div>
          <div className="admin-stat-value">{summary ? summary.requiringProcessing : "—"}</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-label">Packed Ready to Ship</div>
          <div className="admin-stat-value">{summary ? summary.packedReadyToShip : "—"}</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-label">Pending Cancellations</div>
          <div className="admin-stat-value">{summary ? summary.pendingCancellations : "—"}</div>
        </div>
      </div>

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center", flex: 1 }}>
              <div style={{ position: "relative", minWidth: "210px", flex: "1 1 220px", maxWidth: "320px" }}>
                <Search
                  size={15}
                  aria-hidden="true"
                  style={{ position: "absolute", left: "0.7rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }}
                />
                <input
                  type="search"
                  className="admin-input"
                  aria-label="Search orders"
                  placeholder="Ref, name, email, or phone..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }}
                />
              </div>

              <select
                aria-label="Order status filter"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={orderStatus}
                onChange={(e) => {
                  setOrderStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Order Statuses</option>
                <option value="PENDING_PAYMENT">Awaiting Payment</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="PROCESSING">Processing</option>
                <option value="PACKED">Packed</option>
                <option value="SHIPPED">Shipped</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="EXPIRED">Expired</option>
                <option value="RETURNED">Returned</option>
              </select>

              <select
                aria-label="Payment status filter"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={paymentStatus}
                onChange={(e) => {
                  setPaymentStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Payment Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
                <option value="FAILED">Failed</option>
                <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
                <option value="REFUNDED">Refunded</option>
                <option value="EXPIRED">Expired</option>
              </select>

              <select
                aria-label="Refund status filter"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={refundFilter}
                onChange={(e) => {
                  setRefundFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Refunds</option>
                <option value="HAS_REFUND">Has Refund Record</option>
                <option value="REQUESTED">Refund Requested</option>
                <option value="APPROVED">Refund Approved</option>
                <option value="COMPLETED">Refund Completed</option>
                <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
                <option value="REFUNDED">Fully Refunded</option>
                <option value="NONE">No Refunds</option>
              </select>
            </div>
          }
          right={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
              <input
                type="date"
                aria-label="From date"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />
              <input
                type="date"
                aria-label="To date"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />
              <select
                aria-label="Sort orders"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="total_desc">Highest total</option>
                <option value="total_asc">Lowest total</option>
              </select>
              <select
                aria-label="Page size"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={String(limit)}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value="10">10 / page</option>
                <option value="15">15 / page</option>
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
              </select>
            </div>
          }
        />

        <AdminDataTable<AdminOrderListItemDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          emptyTitle="No orders match the current filters"
          emptyDescription={
            initialFixtureMode
              ? "No isolated fixture orders found. Seed fixtures to preview populated order screens."
              : "Genuine customer orders will appear once live purchasing is enabled and guests complete checkout."
          }
          pagination={
            data
              ? {
                  page: data.page,
                  totalItems: data.total,
                  pageSize: data.limit,
                  onPageChange: (next) => setPage(next),
                }
              : undefined
          }
        />
      </AdminSectionPanel>
    </div>
  );
}
