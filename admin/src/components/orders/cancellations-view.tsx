"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, RefreshCw, Search, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  ORDER_LIFECYCLE_LABELS,
  PAYMENT_STATUS_LABELS,
  type AdminCancellationItemDto,
} from "@shared/admin-orders";
import {
  AdminButton,
  AdminDataTable,
  AdminPageHeader,
  AdminSectionPanel,
  AdminSidePanel,
  AdminStatusBadge,
  AdminToolbar,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";
import {
  cancellationStatusTone,
  formatOrderDateTime,
  formatOrderInr,
  orderStatusTone,
  paymentStatusTone,
} from "./order-badges";

type CancellationListPayload = {
  summary: {
    total: number;
    pendingReview: number;
    underReview: number;
    approved: number;
    rejected: number;
    withdrawn: number;
  };
  items: AdminCancellationItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
};

export function CancellationsView({
  initialFixtureMode,
  canAdjustInventory,
}: {
  initialFixtureMode?: boolean;
  canAdjustInventory: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<CancellationListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminCancellationItemDto | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [restoreStock, setRestoreStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fixtureParam = initialFixtureMode ? "&fixturePreview=1" : "";
  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (status !== "ALL") qs.set("status", status);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/cancellations?${qs.toString()}${fixtureParam}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: CancellationListPayload; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load cancellation requests.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading cancellation requests.");
    } finally {
      setLoading(false);
    }
  }, [page, status, search, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  async function submitDecision(decision: "UNDER_REVIEW" | "APPROVE" | "REJECT") {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/cancellations/${encodeURIComponent(selected.id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          note: decisionNote.trim() || null,
          restorePhysicalStock: restoreStock,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { cancellation: AdminCancellationItemDto; createdRefundReference: string | null };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Failed to save cancellation decision." });
        return;
      }
      pushToast({
        tone: "success",
        title:
          decision === "APPROVE"
            ? json.data.createdRefundReference
              ? `Cancellation approved. Refund obligation ${json.data.createdRefundReference} created (no cancellation fee).`
              : "Cancellation approved and reservations released."
            : decision === "REJECT"
              ? "Cancellation request rejected with documented reason."
              : "Cancellation request marked Under Review.",
      });
      setSelected(null);
      setDecisionNote("");
      setRestoreStock(false);
      await loadList();
    } catch {
      pushToast({ tone: "danger", title: "Network error submitting cancellation decision." });
    } finally {
      setSubmitting(false);
    }
  }

  const columns: AdminTableColumn<AdminCancellationItemDto>[] = [
    {
      key: "orderReference",
      header: "Order Ref",
      render: (row) => (
        <Link
          href={`/orders/${encodeURIComponent(row.orderId)}${querySuffix}`}
          style={{ color: "var(--admin-sidebar)", fontWeight: 600, textDecoration: "none" }}
        >
          {row.orderReference}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", render: (row) => row.customerDisplayName },
    { key: "requestedAt", header: "Requested", render: (row) => formatOrderDateTime(row.requestedAt) },
    {
      key: "reason",
      header: "Customer Reason",
      render: (row) => (
        <span style={{ display: "block", maxWidth: "240px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {row.reason}
        </span>
      ),
    },
    {
      key: "orderStatus",
      header: "Order / Payment",
      render: (row) => (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
          <AdminStatusBadge tone={orderStatusTone(row.orderStatus)}>
            {ORDER_LIFECYCLE_LABELS[row.orderStatus] || row.orderStatus}
          </AdminStatusBadge>
          <AdminStatusBadge tone={paymentStatusTone(row.paymentStatus)}>
            {PAYMENT_STATUS_LABELS[row.paymentStatus] || row.paymentStatus}
          </AdminStatusBadge>
        </div>
      ),
    },
    {
      key: "status",
      header: "Request Status",
      render: (row) => <AdminStatusBadge tone={cancellationStatusTone(row.status)}>{row.status.replace(/_/g, " ")}</AdminStatusBadge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <AdminButton
          variant="secondary"
          size="sm"
          onClick={() => {
            setSelected(row);
            setDecisionNote(row.adminDecisionNote ?? "");
            setRestoreStock(false);
          }}
        >
          Review
        </AdminButton>
      ),
    },
  ];

  const isPaidSelected = selected ? ["PAID", "PARTIALLY_REFUNDED"].includes(selected.paymentStatus) : false;
  const canDecide = selected ? ["PENDING_REVIEW", "UNDER_REVIEW"].includes(selected.status) : false;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Mode</strong> — Reviewing test cancellation requests only.</span>
        </div>
      )}

      <AdminPageHeader
        title="Cancellation Requests"
        description="Manually review guest pre-dispatch cancellation requests. Approved policy enforces zero cancellation charges."
        actions={
          <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadList()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.85rem" }}>
        <div className="admin-stat-card"><div className="admin-stat-label">Total Requests</div><div className="admin-stat-value">{data?.summary.total ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Pending Review</div><div className="admin-stat-value">{data?.summary.pendingReview ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Under Review</div><div className="admin-stat-value">{data?.summary.underReview ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Approved</div><div className="admin-stat-value">{data?.summary.approved ?? "—"}</div></div>
      </div>

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center" }}>
              <div style={{ position: "relative", minWidth: "220px" }}>
                <Search size={15} aria-hidden="true" style={{ position: "absolute", left: "0.7rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
                <input
                  type="search"
                  className="admin-input"
                  aria-label="Search cancellation requests"
                  placeholder="Order ref, customer, reason..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }}
                />
              </div>
              <select
                aria-label="Filter by cancellation status"
                className="admin-input"
                style={{ width: "auto", minHeight: "2.35rem" }}
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_REVIEW">Pending Review</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="WITHDRAWN">Withdrawn</option>
              </select>
            </div>
          }
        />

        <AdminDataTable<AdminCancellationItemDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          emptyTitle="No cancellation requests"
          emptyDescription="Guest cancellation requests submitted before dispatch appear here for manual review."
          pagination={data ? { page: data.page, totalItems: data.total, pageSize: data.limit, onPageChange: setPage } : undefined}
        />
      </AdminSectionPanel>

      <AdminSidePanel
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Review Cancellation · ${selected.orderReference}` : "Review Cancellation"}
        description={selected ? `${selected.customerDisplayName} · ${formatOrderInr(selected.finalPayableAmountInr)}` : undefined}
      >
        {selected && (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.9rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
              <AdminStatusBadge tone={cancellationStatusTone(selected.status)}>{selected.status.replace(/_/g, " ")}</AdminStatusBadge>
              <AdminStatusBadge tone={orderStatusTone(selected.orderStatus)}>{ORDER_LIFECYCLE_LABELS[selected.orderStatus]}</AdminStatusBadge>
              <AdminStatusBadge tone={paymentStatusTone(selected.paymentStatus)}>{PAYMENT_STATUS_LABELS[selected.paymentStatus]}</AdminStatusBadge>
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.85rem" }}>
              <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)", fontWeight: 600 }}>CUSTOMER REASON</div>
              <p style={{ margin: "0.35rem 0 0", lineHeight: 1.55 }}>{selected.reason}</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem", fontSize: "0.83rem" }}>
              <div><strong>Requested:</strong> {formatOrderDateTime(selected.requestedAt)}</div>
              <div><strong>Policy version:</strong> {selected.policyVersion ?? "Not recorded"}</div>
              <div><strong>Cancellation fee:</strong> INR 0.00 (Approved policy)</div>
              <div><strong>Refund ref:</strong> {selected.refundReference ?? "None"}</div>
            </div>

            {canDecide ? (
              <div style={{ display: "grid", gap: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
                <label style={{ display: "grid", gap: "0.35rem", fontWeight: 500 }}>
                  Administrator decision note (required for rejection)
                  <textarea
                    className="admin-input"
                    rows={3}
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Document review findings or customer-facing rejection rationale..."
                  />
                </label>

                {isPaidSelected && canAdjustInventory && !["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(selected.orderStatus) && (
                  <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", fontSize: "0.85rem", lineHeight: 1.45 }}>
                    <input
                      type="checkbox"
                      checked={restoreStock}
                      onChange={(e) => setRestoreStock(e.target.checked)}
                      style={{ marginTop: "0.2rem", flexShrink: 0 }}
                    />
                    <span>Restore physical pre-dispatch stock to sellable inventory (<strong>RETURN</strong> movement)</span>
                  </label>
                )}

                {isPaidSelected && (
                  <p style={{ margin: 0, fontSize: "0.8rem", color: "#475569", background: "#FEF3C7", padding: "0.55rem 0.7rem", borderRadius: "0.45rem" }}>
                    Approving a paid order cancellation creates a Refund Obligation (<strong>REQUESTED</strong>) in the Refunds module without prematurely marking the payment as refunded.
                  </p>
                )}

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
                  <AdminButton variant="primary" leftIcon={<CheckCircle2 size={15} aria-hidden="true" />} disabled={submitting} onClick={() => void submitDecision("APPROVE")}>
                    Approve Cancellation
                  </AdminButton>
                  <AdminButton variant="secondary" disabled={submitting} onClick={() => void submitDecision("UNDER_REVIEW")}>
                    Mark Under Review
                  </AdminButton>
                  <AdminButton variant="destructive" leftIcon={<XCircle size={15} aria-hidden="true" />} disabled={submitting} onClick={() => void submitDecision("REJECT")}>
                    Reject Request
                  </AdminButton>
                </div>
              </div>
            ) : (
              <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)", fontSize: "0.85rem" }}>
                <div><strong>Reviewed by:</strong> {selected.reviewedByEmail ?? "—"}</div>
                <div><strong>Reviewed at:</strong> {formatOrderDateTime(selected.reviewedAt)}</div>
                <div style={{ marginTop: "0.35rem" }}><strong>Decision note:</strong> {selected.adminDecisionNote ?? "—"}</div>
              </div>
            )}
          </div>
        )}
      </AdminSidePanel>
    </div>
  );
}
