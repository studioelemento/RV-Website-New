"use client";

import Link from "next/link";
import { AlertCircle, PackageCheck, RefreshCw, Search, Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  RETURN_CASE_ALLOWED_TRANSITIONS,
  RETURN_DISPOSITION_LABELS,
  RETURN_ISSUE_LABELS,
  RETURN_RESOLUTION_LABELS,
  RETURN_STATUS_LABELS,
  type AdminReturnCaseDto,
  type ReturnCaseStatus,
  type ReturnItemDisposition,
  type ReturnResolutionType,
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
import { formatOrderDateTime, returnStatusTone } from "./order-badges";

type ReturnListPayload = {
  summary: {
    total: number;
    received: number;
    underReview: number;
    approved: number;
    inProgress: number;
    resolved: number;
    rejected: number;
  };
  items: AdminReturnCaseDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
};

export function ReturnsView({
  initialFixtureMode,
  canAdjustInventory,
  canUpdateOrders,
}: {
  initialFixtureMode?: boolean;
  canAdjustInventory: boolean;
  canUpdateOrders: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<ReturnListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("ALL");
  const [issueCategory, setIssueCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminReturnCaseDto | null>(null);
  const [nextStatus, setNextStatus] = useState<ReturnCaseStatus | "">("");
  const [resolutionType, setResolutionType] = useState<ReturnResolutionType | "">("");
  const [decisionNote, setDecisionNote] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const [rvPaidShipping, setRvPaidShipping] = useState(true);
  const [refundAmount, setRefundAmount] = useState("");

  // Inventory reconciliation
  const [recItemId, setRecItemId] = useState("");
  const [recDisposition, setRecDisposition] = useState<ReturnItemDisposition>("QUARANTINED_DAMAGED");
  const [recQty, setRecQty] = useState("0");
  const [recReason, setRecReason] = useState("");

  // Replacement shipment
  const [repCourier, setRepCourier] = useState("");
  const [repAwb, setRepAwb] = useState("");
  const [repUrl, setRepUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fixtureParam = initialFixtureMode ? "&fixturePreview=1" : "";
  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (status !== "ALL") qs.set("status", status);
      if (issueCategory !== "ALL") qs.set("issueCategory", issueCategory);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/returns?${qs.toString()}${fixtureParam}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: ReturnListPayload; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load return & replacement cases.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading returns.");
    } finally {
      setLoading(false);
    }
  }, [page, status, issueCategory, search, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  function openCase(rc: AdminReturnCaseDto) {
    setSelected(rc);
    const allowed = RETURN_CASE_ALLOWED_TRANSITIONS[rc.status];
    setNextStatus(allowed[0] ?? "");
    setResolutionType(rc.resolutionType ?? "");
    setDecisionNote("");
    setSummaryText(rc.customerResolutionSummary ?? "");
    setRvPaidShipping(rc.returnShippingPaidByRv);
    setRefundAmount("");
    setRecItemId(rc.items[0]?.id ?? "");
    setRecDisposition("QUARANTINED_DAMAGED");
    setRecQty("0");
    setRecReason("");
    setRepCourier("");
    setRepAwb("");
    setRepUrl("");
  }

  async function submitWorkflow() {
    if (!selected || !nextStatus) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/returns/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nextStatus,
          resolutionType: resolutionType || null,
          customerResolutionSummary: summaryText.trim() || null,
          returnShippingPaidByRv: rvPaidShipping,
          note: decisionNote.trim() || null,
          createRefundAmountInr: refundAmount.trim() ? Number(refundAmount) : null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminReturnCaseDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to update return case." });
        return;
      }
      pushToast({ tone: "success", title: `Case ${json.data.caseReference} updated to ${RETURN_STATUS_LABELS[json.data.status]}.` });
      openCase(json.data);
      await loadList();
    } catch {
      pushToast({ tone: "danger", title: "Network error updating return case." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReconcile() {
    if (!selected || !recItemId) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/returns/${encodeURIComponent(selected.id)}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          returnCaseItemId: recItemId,
          disposition: recDisposition,
          restockQuantity: recDisposition === "RESTOCKED_SELLABLE" ? Number(recQty || 0) : 0,
          reason: recReason.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminReturnCaseDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Inventory reconciliation failed." });
        return;
      }
      pushToast({ tone: "success", title: "Physical inventory disposition recorded." });
      openCase(json.data);
      await loadList();
    } catch {
      pushToast({ tone: "danger", title: "Network error during reconciliation." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReplacement() {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/returns/${encodeURIComponent(selected.id)}/replacement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courierName: repCourier.trim(),
          trackingNumber: repAwb.trim() || null,
          trackingUrl: repUrl.trim() || null,
          deductStock: true,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminReturnCaseDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to record replacement shipment." });
        return;
      }
      pushToast({ tone: "success", title: "Replacement shipment linked to return case." });
      openCase(json.data);
      await loadList();
    } catch {
      pushToast({ tone: "danger", title: "Network error recording replacement shipment." });
    } finally {
      setSubmitting(false);
    }
  }

  const columns: AdminTableColumn<AdminReturnCaseDto>[] = [
    {
      key: "caseReference",
      header: "Case Ref",
      render: (row) => <strong style={{ color: "var(--admin-sidebar)" }}>{row.caseReference}</strong>,
    },
    {
      key: "orderReference",
      header: "Order Ref",
      render: (row) => (
        <Link href={`/orders/${encodeURIComponent(row.orderId)}${querySuffix}`} style={{ color: "var(--admin-sidebar)", textDecoration: "none", fontWeight: 500 }}>
          {row.orderReference}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", render: (row) => row.customerDisplayName },
    { key: "issueCategory", header: "Issue", render: (row) => RETURN_ISSUE_LABELS[row.issueCategory] },
    { key: "items", header: "Units", align: "right", render: (row) => row.items.reduce((s, i) => s + i.quantity, 0) },
    {
      key: "status",
      header: "Status",
      render: (row) => <AdminStatusBadge tone={returnStatusTone(row.status)}>{RETURN_STATUS_LABELS[row.status]}</AdminStatusBadge>,
    },
    { key: "createdAt", header: "Opened", render: (row) => formatOrderDateTime(row.createdAt) },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <AdminButton variant="secondary" size="sm" onClick={() => openCase(row)}>
          Manage
        </AdminButton>
      ),
    },
  ];

  const allowedTransitions = selected ? RETURN_CASE_ALLOWED_TRANSITIONS[selected.status] : [];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Mode</strong> — Displaying isolated test return &amp; replacement cases.</span>
        </div>
      )}

      <AdminPageHeader
        title="Returns & Replacements"
        description="Resolve damaged, incorrect, missing, or defective item claims. 48-hour reporting guidance is never used as an automatic rejection deadline."
        actions={
          <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadList()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.85rem" }}>
        <div className="admin-stat-card"><div className="admin-stat-label">Total Cases</div><div className="admin-stat-value">{data?.summary.total ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Received</div><div className="admin-stat-value">{data?.summary.received ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Under Review</div><div className="admin-stat-value">{data?.summary.underReview ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">In Progress</div><div className="admin-stat-value">{data?.summary.inProgress ?? "—"}</div></div>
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
                  aria-label="Search return cases"
                  placeholder="Case ref, order ref, customer..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }}
                />
              </div>
              <select aria-label="Return status filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="ALL">All Statuses</option>
                {(Object.keys(RETURN_STATUS_LABELS) as ReturnCaseStatus[]).map((k) => (
                  <option key={k} value={k}>{RETURN_STATUS_LABELS[k]}</option>
                ))}
              </select>
              <select aria-label="Issue category filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={issueCategory} onChange={(e) => { setIssueCategory(e.target.value); setPage(1); }}>
                <option value="ALL">All Issue Categories</option>
                {(Object.keys(RETURN_ISSUE_LABELS) as (keyof typeof RETURN_ISSUE_LABELS)[]).map((k) => (
                  <option key={k} value={k}>{RETURN_ISSUE_LABELS[k]}</option>
                ))}
              </select>
            </div>
          }
        />

        <AdminDataTable<AdminReturnCaseDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          emptyTitle="No return or replacement cases"
          emptyDescription="Register eligible post-dispatch complaints from an individual Order Details Requests tab."
          pagination={data ? { page: data.page, totalItems: data.total, pageSize: data.limit, onPageChange: setPage } : undefined}
        />
      </AdminSectionPanel>

      <AdminSidePanel
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Case ${selected.caseReference}` : "Return Case"}
        description={selected ? `${selected.orderReference} · ${RETURN_ISSUE_LABELS[selected.issueCategory]}` : undefined}
      >
        {selected && (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.88rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
              <AdminStatusBadge tone={returnStatusTone(selected.status)}>{RETURN_STATUS_LABELS[selected.status]}</AdminStatusBadge>
              {selected.resolutionType && <AdminStatusBadge tone="info">{RETURN_RESOLUTION_LABELS[selected.resolutionType]}</AdminStatusBadge>}
              {selected.returnShippingPaidByRv && <AdminStatusBadge tone="success">Return shipping paid by RV Brothers</AdminStatusBadge>}
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.8rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--admin-muted)" }}>CUSTOMER ISSUE REASON</div>
              <p style={{ margin: "0.3rem 0 0", lineHeight: 1.5 }}>{selected.customerReason}</p>
              <div style={{ marginTop: "0.45rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>Policy version: {selected.policyVersion ?? "Not recorded"}</div>
            </div>

            <div>
              <div style={{ fontWeight: 600, marginBottom: "0.4rem" }}>Affected items</div>
              {selected.items.map((item) => (
                <div key={item.id} style={{ padding: "0.5rem 0", borderBottom: "1px solid var(--admin-border)", display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <div>
                    <strong>{item.productName}</strong> ({item.sku})
                    <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                      Disposition: {RETURN_DISPOSITION_LABELS[item.disposition]} · Restocked: {item.restockedQuantity}/{item.quantity}
                    </div>
                  </div>
                  <strong>Qty {item.quantity}</strong>
                </div>
              ))}
            </div>

            {allowedTransitions.length > 0 && (
              <div style={{ display: "grid", gap: "0.65rem", paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
                <div style={{ fontWeight: 600 }}>Update case decision</div>
                <select aria-label="Next case status" className="admin-input" value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ReturnCaseStatus)}>
                  {allowedTransitions.map((st) => (
                    <option key={st} value={st}>{RETURN_STATUS_LABELS[st]}</option>
                  ))}
                </select>
                <select aria-label="Resolution type" className="admin-input" value={resolutionType} onChange={(e) => setResolutionType(e.target.value as ReturnResolutionType)}>
                  <option value="">Select resolution...</option>
                  {(Object.keys(RETURN_RESOLUTION_LABELS) as ReturnResolutionType[]).map((k) => (
                    <option key={k} value={k}>{RETURN_RESOLUTION_LABELS[k]}</option>
                  ))}
                </select>
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.84rem" }}>
                  <input type="checkbox" checked={rvPaidShipping} onChange={(e) => setRvPaidShipping(e.target.checked)} />
                  RV Brothers pays return shipping (responsible defect/damage/wrong item)
                </label>
                {nextStatus === "APPROVED" && (resolutionType === "FULL_REFUND" || resolutionType === "PARTIAL_REFUND") && (
                  <input
                    type="number"
                    step="0.01"
                    className="admin-input"
                    aria-label="Linked refund obligation amount (INR)"
                    placeholder="Optional refund amount to queue (INR)"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                )}
                <textarea className="admin-input" rows={2} placeholder="Internal decision note (required for rejection)" value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} />
                <textarea className="admin-input" rows={2} placeholder="Customer-facing resolution summary" value={summaryText} onChange={(e) => setSummaryText(e.target.value)} />
                <AdminButton variant="primary" disabled={submitting} onClick={() => void submitWorkflow()}>
                  Save Case Decision
                </AdminButton>
              </div>
            )}

            {canAdjustInventory && (
              <div style={{ display: "grid", gap: "0.6rem", paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600 }}>
                  <PackageCheck size={16} aria-hidden="true" /> Physical inventory reconciliation
                </div>
                <select aria-label="Return item to reconcile" className="admin-input" value={recItemId} onChange={(e) => setRecItemId(e.target.value)}>
                  {selected.items.map((item) => (
                    <option key={item.id} value={item.id}>{item.sku} ({item.restockedQuantity}/{item.quantity} restocked)</option>
                  ))}
                </select>
                <select aria-label="Inventory disposition" className="admin-input" value={recDisposition} onChange={(e) => setRecDisposition(e.target.value as ReturnItemDisposition)}>
                  {(Object.keys(RETURN_DISPOSITION_LABELS) as ReturnItemDisposition[]).map((k) => (
                    <option key={k} value={k}>{RETURN_DISPOSITION_LABELS[k]}</option>
                  ))}
                </select>
                {recDisposition === "RESTOCKED_SELLABLE" && (
                  <input type="number" min={0} className="admin-input" aria-label="Sellable units to restock" placeholder="Units to restock" value={recQty} onChange={(e) => setRecQty(e.target.value)} />
                )}
                <input type="text" className="admin-input" aria-label="Reconciliation reason" placeholder="Inspection reason (required)" value={recReason} onChange={(e) => setRecReason(e.target.value)} />
                <AdminButton variant="secondary" disabled={submitting} onClick={() => void submitReconcile()}>
                  Record Disposition
                </AdminButton>
              </div>
            )}

            {canUpdateOrders && selected.resolutionType === "REPLACEMENT" && ["APPROVED", "RESOLUTION_IN_PROGRESS"].includes(selected.status) && (
              <div style={{ display: "grid", gap: "0.6rem", paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600 }}>
                  <Truck size={16} aria-hidden="true" /> Record replacement shipment
                </div>
                <p style={{ margin: 0, fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                  Linked to {selected.caseReference}. Deducts SKU stock without recording additional sales or consuming coupons twice.
                </p>
                <input type="text" className="admin-input" placeholder="Courier name" value={repCourier} onChange={(e) => setRepCourier(e.target.value)} />
                <input type="text" className="admin-input" placeholder="Tracking / AWB number" value={repAwb} onChange={(e) => setRepAwb(e.target.value)} />
                <input type="url" className="admin-input" placeholder="https:// tracking URL (optional)" value={repUrl} onChange={(e) => setRepUrl(e.target.value)} />
                <AdminButton variant="primary" disabled={submitting} onClick={() => void submitReplacement()}>
                  Record Replacement Dispatch
                </AdminButton>
              </div>
            )}

            <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)" }}>
              <div style={{ fontWeight: 600, marginBottom: "0.4rem" }}>Case history</div>
              {selected.events.map((ev) => (
                <div key={ev.id} style={{ borderLeft: "2px solid var(--admin-active)", paddingLeft: "0.65rem", marginBottom: "0.5rem", fontSize: "0.8rem" }}>
                  <div><strong>{ev.toStatus.replace(/_/g, " ")}</strong> · {ev.actorEmail ?? "System"}</div>
                  {ev.note && <div>{ev.note}</div>}
                  <div style={{ color: "var(--admin-muted)" }}>{formatOrderDateTime(ev.createdAt)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </AdminSidePanel>
    </div>
  );
}
