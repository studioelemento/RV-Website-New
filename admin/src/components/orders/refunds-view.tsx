"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, RefreshCw, Search, ShieldAlert, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  REFUND_STATUS_LABELS,
  type AdminRefundDto,
  type RefundStatus,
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
  formatOrderDate,
  formatOrderDateTime,
  formatOrderInr,
  refundStatusTone,
} from "./order-badges";

type RefundListPayload = {
  summary: {
    total: number;
    requested: number;
    approved: number;
    awaitingInitiation: number;
    processing: number;
    completed: number;
    failed: number;
  };
  items: AdminRefundDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
};

export function RefundsView({
  initialFixtureMode,
  canApproveRefunds,
}: {
  initialFixtureMode?: boolean;
  canApproveRefunds: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<RefundListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("ALL");
  const [refundType, setRefundType] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminRefundDto | null>(null);
  const [approveAmount, setApproveAmount] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fixtureParam = initialFixtureMode ? "&fixturePreview=1" : "";
  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (status !== "ALL") qs.set("status", status);
      if (refundType !== "ALL") qs.set("refundType", refundType);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/refunds?${qs.toString()}${fixtureParam}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: RefundListPayload; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load refunds.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading refunds.");
    } finally {
      setLoading(false);
    }
  }, [page, status, refundType, search, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  async function decide(action: "APPROVE" | "REJECT" | "CANCEL" | "MARK_AWAITING_INITIATION") {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/refunds/${encodeURIComponent(selected.id)}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          approvedAmountInr: action === "APPROVE" ? Number(approveAmount || selected.requestedAmountInr) : null,
          note: decisionNote.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminRefundDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Refund transition failed." });
        return;
      }
      pushToast({ tone: "success", title: `Refund ${json.data.refundReference} updated to ${REFUND_STATUS_LABELS[json.data.status]}.` });
      setSelected(json.data);
      setDecisionNote("");
      await loadList();
    } catch {
      pushToast({ tone: "danger", title: "Network error updating refund." });
    } finally {
      setSubmitting(false);
    }
  }

  const columns: AdminTableColumn<AdminRefundDto>[] = [
    { key: "refundReference", header: "Refund Ref", render: (r) => <strong style={{ color: "var(--admin-sidebar)" }}>{r.refundReference}</strong> },
    {
      key: "orderReference",
      header: "Order Ref",
      render: (r) => (
        <Link href={`/orders/${encodeURIComponent(r.orderId)}${querySuffix}`} style={{ color: "var(--admin-sidebar)", textDecoration: "none", fontWeight: 500 }}>
          {r.orderReference}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", render: (r) => r.customerDisplayName },
    { key: "refundType", header: "Type", render: (r) => r.refundType },
    { key: "requestedAmountInr", header: "Approved / Req.", align: "right", render: (r) => formatOrderInr(r.approvedAmountInr ?? r.requestedAmountInr) },
    { key: "confirmedRefundedAmountInr", header: "Confirmed", align: "right", render: (r) => (r.confirmedRefundedAmountInr ? formatOrderInr(r.confirmedRefundedAmountInr) : "—") },
    {
      key: "status",
      header: "Status",
      render: (r) => <AdminStatusBadge tone={refundStatusTone(r.status)}>{REFUND_STATUS_LABELS[r.status]}</AdminStatusBadge>,
    },
    { key: "requestedAt", header: "Requested", render: (r) => formatOrderDate(r.requestedAt) },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <AdminButton
          variant="secondary"
          size="sm"
          onClick={() => {
            setSelected(r);
            setApproveAmount(r.approvedAmountInr ?? r.requestedAmountInr);
            setDecisionNote("");
          }}
        >
          Inspect
        </AdminButton>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Mode</strong> — Displaying isolated test refund records.</span>
        </div>
      )}

      <AdminPageHeader
        title="Refunds"
        description="Track full and partial refund obligations, permission-gated financial approvals (orders.refund.approve), and 5-business-day initiation deadlines. Live Razorpay refund execution activates in Phase 10."
        actions={
          <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadList()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      <div role="note" className="admin-alert" style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", color: "#1E3A8A" }}>
        <ShieldAlert size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
        <span>
          <strong>Refund verification safeguard:</strong> Approval schedules a refund obligation (<strong>Awaiting Initiation</strong>). Payments are never marked <strong>Refunded</strong> until a verified Razorpay settlement callback confirms completion (Phase 10).
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.85rem" }}>
        <div className="admin-stat-card"><div className="admin-stat-label">Total Refunds</div><div className="admin-stat-value">{data?.summary.total ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Requested</div><div className="admin-stat-value">{data?.summary.requested ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Awaiting Initiation</div><div className="admin-stat-value">{(data?.summary.approved ?? 0) + (data?.summary.awaitingInitiation ?? 0)}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Completed</div><div className="admin-stat-value">{data?.summary.completed ?? "—"}</div></div>
      </div>

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center" }}>
              <div style={{ position: "relative", minWidth: "220px" }}>
                <Search size={15} aria-hidden="true" style={{ position: "absolute", left: "0.7rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
                <input type="search" className="admin-input" aria-label="Search refunds" placeholder="Refund ref, order ref, customer..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }} />
              </div>
              <select aria-label="Refund status filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="ALL">All Statuses</option>
                {(Object.keys(REFUND_STATUS_LABELS) as RefundStatus[]).map((k) => (
                  <option key={k} value={k}>{REFUND_STATUS_LABELS[k]}</option>
                ))}
              </select>
              <select aria-label="Refund type filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={refundType} onChange={(e) => { setRefundType(e.target.value); setPage(1); }}>
                <option value="ALL">All Types</option>
                <option value="FULL">Full Refund</option>
                <option value="PARTIAL">Partial Refund</option>
              </select>
            </div>
          }
        />

        <AdminDataTable<AdminRefundDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          emptyTitle="No refunds recorded"
          emptyDescription="Refund obligations created from approved paid cancellations, return cases, or manual order requests appear here."
          pagination={data ? { page: data.page, totalItems: data.total, pageSize: data.limit, onPageChange: setPage } : undefined}
        />
      </AdminSectionPanel>

      <AdminSidePanel
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Refund ${selected.refundReference}` : "Refund Details"}
        description={selected ? `${selected.orderReference} · ${selected.refundType}` : undefined}
      >
        {selected && (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.88rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
              <AdminStatusBadge tone={refundStatusTone(selected.status)}>{REFUND_STATUS_LABELS[selected.status]}</AdminStatusBadge>
              <AdminStatusBadge tone="neutral">{selected.refundType}</AdminStatusBadge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem", background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.85rem" }}>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Original Payment</div><strong>{formatOrderInr(selected.originalPaymentAmountInr)}</strong></div>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Remaining Refundable</div><strong>{formatOrderInr(selected.remainingRefundableAmountInr)}</strong></div>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Requested</div><strong>{formatOrderInr(selected.requestedAmountInr)}</strong></div>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Approved</div><strong>{selected.approvedAmountInr ? formatOrderInr(selected.approvedAmountInr) : "—"}</strong></div>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Confirmed Refunded</div><strong>{selected.confirmedRefundedAmountInr ? formatOrderInr(selected.confirmedRefundedAmountInr) : "Pending verification"}</strong></div>
              <div><div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>Initiation Deadline (5 biz days)</div><strong>{selected.initiationDeadlineAt ? formatOrderDate(selected.initiationDeadlineAt) : "—"}</strong></div>
            </div>

            <div><strong>Reason:</strong> {selected.reason}</div>
            {selected.providerRefundReference && (
              <div><strong>Provider ref:</strong> {selected.providerRefundReference}</div>
            )}

            {canApproveRefunds && ["REQUESTED", "APPROVED", "AWAITING_INITIATION", "FAILED"].includes(selected.status) && (
              <div style={{ display: "grid", gap: "0.65rem", paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
                {selected.status === "REQUESTED" && (
                  <label style={{ display: "grid", gap: "0.3rem", fontWeight: 500 }}>
                    Approved refund amount (INR)
                    <input type="number" step="0.01" className="admin-input" value={approveAmount} onChange={(e) => setApproveAmount(e.target.value)} />
                  </label>
                )}
                <textarea className="admin-input" rows={2} placeholder="Approval / rejection / cancellation note..." value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} />
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem" }}>
                  {selected.status === "REQUESTED" && (
                    <>
                      <AdminButton variant="primary" leftIcon={<CheckCircle2 size={15} aria-hidden="true" />} disabled={submitting} onClick={() => void decide("APPROVE")}>
                        Approve Refund
                      </AdminButton>
                      <AdminButton variant="destructive" leftIcon={<XCircle size={15} aria-hidden="true" />} disabled={submitting} onClick={() => void decide("REJECT")}>
                        Reject
                      </AdminButton>
                    </>
                  )}
                  {(selected.status === "APPROVED" || selected.status === "FAILED") && (
                    <AdminButton variant="primary" disabled={submitting} onClick={() => void decide("MARK_AWAITING_INITIATION")}>
                      Mark Awaiting Initiation
                    </AdminButton>
                  )}
                  <AdminButton variant="secondary" disabled={submitting} onClick={() => void decide("CANCEL")}>
                    Cancel Refund
                  </AdminButton>
                </div>
              </div>
            )}

            <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
              <div style={{ fontWeight: 600, marginBottom: "0.4rem" }}>Refund status history</div>
              {selected.history.map((h) => (
                <div key={h.id} style={{ borderLeft: "2px solid var(--admin-active)", paddingLeft: "0.65rem", marginBottom: "0.5rem", fontSize: "0.8rem" }}>
                  <div><strong>{REFUND_STATUS_LABELS[h.toStatus]}</strong> · {h.actorEmail ?? h.actorType}</div>
                  {h.note && <div>{h.note}</div>}
                  <div style={{ color: "var(--admin-muted)" }}>{formatOrderDateTime(h.createdAt)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </AdminSidePanel>
    </div>
  );
}
