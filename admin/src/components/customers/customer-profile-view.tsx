"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ORDER_LIFECYCLE_LABELS, PAYMENT_STATUS_LABELS, REFUND_STATUS_LABELS, RETURN_ISSUE_LABELS, RETURN_STATUS_LABELS } from "@shared/admin-orders";
import type { CustomerProfileDetailDto } from "@shared/admin-phase9b";
import {
  AdminButton,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  useAdminToast,
} from "@/components/ui";
import {
  cancellationStatusTone,
  formatOrderDate,
  formatOrderDateTime,
  formatOrderInr,
  orderStatusTone,
  paymentStatusTone,
  refundStatusTone,
  returnStatusTone,
} from "@/components/orders/order-badges";

type TabId = "overview" | "orders" | "addresses" | "returns" | "consent";

export function CustomerProfileView({
  customerKeyEncoded,
  initialFixtureMode,
  canManageConsent,
}: {
  customerKeyEncoded: string;
  initialFixtureMode?: boolean;
  canManageConsent: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [customer, setCustomer] = useState<CustomerProfileDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const [displayNameOverride, setDisplayNameOverride] = useState("");
  const [phoneOverride, setPhoneOverride] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [withdrawReason, setWithdrawReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/customers/${encodeURIComponent(customerKeyEncoded)}${querySuffix}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: CustomerProfileDetailDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Customer profile not found.");
        return;
      }
      setCustomer(json.data);
      setDisplayNameOverride(json.data.displayName !== json.data.snapshotDisplayName ? json.data.displayName : "");
      setPhoneOverride(json.data.phoneOverride ?? "");
      setInternalNote(json.data.internalNote ?? "");
    } catch {
      setError("Network error while loading customer profile.");
    } finally {
      setLoading(false);
    }
  }, [customerKeyEncoded, querySuffix]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProfile(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProfile]);

  async function saveOverlay(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/customers/${encodeURIComponent(customerKeyEncoded)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayNameOverride: displayNameOverride.trim() || null,
          phoneOverride: phoneOverride.trim() || null,
          internalNote: internalNote.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to update profile note." });
        return;
      }
      pushToast({ tone: "success", title: "Current profile notes saved (historical orders untouched)." });
      await loadProfile();
    } finally {
      setSubmitting(false);
    }
  }

  async function withdrawConsent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/customers/${encodeURIComponent(customerKeyEncoded)}/consent/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: withdrawReason.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to record withdrawal." });
        return;
      }
      setWithdrawReason("");
      pushToast({ tone: "success", title: "Marketing consent withdrawal recorded." });
      await loadProfile();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !customer) {
    return <AdminSectionPanel><p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading customer profile...</p></AdminSectionPanel>;
  }
  if (error || !customer) {
    return (
      <AdminSectionPanel>
        <p style={{ margin: 0, color: "#B91C1C" }}>{error || "Customer not found."}</p>
        <div style={{ marginTop: "0.75rem" }}>
          <Link href={`/customers${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>Back to Customers</Link>
        </div>
      </AdminSectionPanel>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {customer.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Profile</strong> — Derived solely from test fixture orders.</span>
        </div>
      )}

      <AdminPageHeader
        title={customer.displayName}
        description={`${customer.email ?? "Protected"} · ${customer.mobile ?? "Protected"}`}
        actions={
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <Link href={`/customers${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <ArrowLeft size={14} aria-hidden="true" /> All Customers
            </Link>
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => void loadProfile()}>
              Refresh
            </AdminButton>
          </div>
        }
      />

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
        <AdminStatusBadge tone={customer.customerType === "PURCHASING" ? "success" : "warning"}>
          {customer.customerType === "PURCHASING" ? "Purchasing Customer" : "Unpaid Contacts Only"}
        </AdminStatusBadge>
        <AdminStatusBadge tone={customer.consentStatus === "CONSENTED" ? "success" : customer.consentStatus === "WITHDRAWN" ? "warning" : "neutral"}>
          Marketing: {customer.consentStatus.replace(/_/g, " ")}
        </AdminStatusBadge>
        {customer.hasPotentialDuplicatePhone && (
          <AdminStatusBadge tone="warning">
            <ShieldAlert size={12} aria-hidden="true" /> Shared phone across emails (not merged)
          </AdminStatusBadge>
        )}
      </div>

      <div role="tablist" aria-label="Customer profile sections" className="admin-tabs">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "orders", label: `Orders (${customer.orders.length})` },
            { id: "addresses", label: `Addresses (${customer.addresses.length})` },
            { id: "returns", label: `Returns & Refunds (${customer.cancellations.length + customer.returns.length + customer.refunds.length})` },
            { id: "consent", label: "Consent & Activity" },
          ] as { id: TabId; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`admin-tab-btn${tab === t.id ? " is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(260px, 1fr)", gap: "1rem", alignItems: "start" }} className="admin-order-grid">
          <div style={{ display: "grid", gap: "1rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
              <div className="admin-stat-card"><div className="admin-stat-label">Verified Purchases</div><div className="admin-stat-value">{customer.metrics.verifiedPurchaseCount}</div></div>
              <div className="admin-stat-card"><div className="admin-stat-label">Total Orders</div><div className="admin-stat-value">{customer.metrics.totalOrders}</div></div>
              <div className="admin-stat-card"><div className="admin-stat-label">Gross Paid</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{formatOrderInr(customer.metrics.verifiedPurchaseTotalInr)}</div></div>
              <div className="admin-stat-card"><div className="admin-stat-label">Confirmed Refunds</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{formatOrderInr(customer.metrics.confirmedRefundsTotalInr)}</div></div>
              <div className="admin-stat-card"><div className="admin-stat-label">Net Spending</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{customer.metrics.netSpendingCalculable && customer.metrics.netSpendingInr !== null ? formatOrderInr(customer.metrics.netSpendingInr) : "Unavailable"}</div></div>
              <div className="admin-stat-card"><div className="admin-stat-label">Avg. Order Value</div><div className="admin-stat-value" style={{ fontSize: "1.15rem" }}>{customer.metrics.averageOrderValueInr ? formatOrderInr(customer.metrics.averageOrderValueInr) : "—"}</div></div>
            </div>

            <AdminSectionPanel title="Identity & Business GST Details">
              <dl style={{ margin: 0, display: "grid", gap: "0.45rem", fontSize: "0.87rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt style={{ color: "var(--admin-muted)" }}>Snapshot Name</dt><dd style={{ margin: 0, fontWeight: 600 }}>{customer.snapshotDisplayName}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt style={{ color: "var(--admin-muted)" }}>First Verified Purchase</dt><dd style={{ margin: 0 }}>{customer.metrics.firstPurchaseAt ? formatOrderDate(customer.metrics.firstPurchaseAt) : "None"}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt style={{ color: "var(--admin-muted)" }}>Last Verified Purchase</dt><dd style={{ margin: 0 }}>{customer.metrics.lastPurchaseAt ? formatOrderDate(customer.metrics.lastPurchaseAt) : "None"}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt style={{ color: "var(--admin-muted)" }}>Business Legal Name</dt><dd style={{ margin: 0 }}>{customer.businessLegalName ?? "—"}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt style={{ color: "var(--admin-muted)" }}>GSTIN</dt><dd style={{ margin: 0 }}>{customer.gstin ?? "—"}</dd></div>
              </dl>
              <p style={{ margin: "0.85rem 0 0", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                Historical order snapshots are immutable. Unpaid orders are excluded from Verified Purchases, Net Spending, and Average Order Value.
              </p>
            </AdminSectionPanel>
          </div>

          <AdminSectionPanel title="Current Profile Notes (Non-Destructive)">
            <p style={{ margin: "0 0 0.75rem", fontSize: "0.79rem", color: "var(--admin-muted)" }}>
              Corrections here update only the current admin view overlay and never alter historical Order or Invoice snapshots.
            </p>
            <form onSubmit={(e) => void saveOverlay(e)} style={{ display: "grid", gap: "0.65rem" }}>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem", fontWeight: 500 }}>
                Display name override (optional)
                <input className="admin-input" disabled={!canManageConsent || submitting} value={displayNameOverride} onChange={(e) => setDisplayNameOverride(e.target.value)} placeholder={customer.snapshotDisplayName} />
              </label>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem", fontWeight: 500 }}>
                Current phone override (optional)
                <input className="admin-input" disabled={!canManageConsent || submitting} value={phoneOverride} onChange={(e) => setPhoneOverride(e.target.value)} placeholder="Leave blank to use latest order phone" />
              </label>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem", fontWeight: 500 }}>
                Internal admin note
                <textarea className="admin-input" rows={3} disabled={!canManageConsent || submitting} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Customer preferences or review notes..." />
              </label>
              {canManageConsent && (
                <div>
                  <AdminButton type="submit" variant="primary" size="sm" disabled={submitting}>Save Profile Notes</AdminButton>
                </div>
              )}
            </form>
          </AdminSectionPanel>
        </div>
      )}

      {tab === "orders" && (
        <AdminSectionPanel title="Purchase & Order History">
          <div style={{ display: "grid", gap: "0.6rem" }}>
            {customer.orders.map((o) => (
              <div key={o.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", padding: "0.7rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.86rem" }}>
                <div style={{ display: "grid", gap: "0.2rem" }}>
                  <Link href={`/orders/${encodeURIComponent(o.id)}${querySuffix}`} style={{ color: "var(--admin-sidebar)", fontWeight: 600, textDecoration: "none" }}>
                    {o.orderReference}
                  </Link>
                  <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                    {formatOrderDateTime(o.createdAt)} · {o.itemCount} item(s)
                  </span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
                  <AdminStatusBadge tone={orderStatusTone(o.orderStatus)}>{ORDER_LIFECYCLE_LABELS[o.orderStatus]}</AdminStatusBadge>
                  <AdminStatusBadge tone={paymentStatusTone(o.paymentStatus)}>{PAYMENT_STATUS_LABELS[o.paymentStatus]}</AdminStatusBadge>
                  <strong>{formatOrderInr(o.finalPayableAmountInr)}</strong>
                  <Link href={`/orders/${encodeURIComponent(o.id)}${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
                    Open
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </AdminSectionPanel>
      )}

      {tab === "addresses" && (
        <AdminSectionPanel title="Historical Order Addresses">
          {customer.piiRedacted ? (
            <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.86rem" }}>Private addresses require <code>customers.pii</code> permission.</p>
          ) : customer.addresses.length === 0 ? (
            <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.86rem" }}>No addresses recorded.</p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem" }}>
              {customer.addresses.map((a, idx) => (
                <div key={`${a.orderReference}-${a.type}-${idx}`} style={{ border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.85rem", fontSize: "0.85rem" }}>
                  <div style={{ fontSize: "0.73rem", fontWeight: 600, color: "var(--admin-muted)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <MapPin size={13} aria-hidden="true" /> {a.type} · {a.orderReference}
                  </div>
                  <p style={{ margin: "0.4rem 0 0", lineHeight: 1.5 }}>
                    <strong>{a.recipientName}</strong><br />
                    {a.addressLine1}{a.locality ? `, ${a.locality}` : ""}<br />
                    {a.city}, {a.stateName} ({a.stateCode}) — {a.postalCode}
                  </p>
                </div>
              ))}
            </div>
          )}
        </AdminSectionPanel>
      )}

      {tab === "returns" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          <AdminSectionPanel title="Cancellations">
            {customer.cancellations.length === 0 ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>None recorded.</p> : customer.cancellations.map((c) => (
              <div key={c.id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.85rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                <div><strong>{c.orderReference}</strong> · <AdminStatusBadge tone={cancellationStatusTone(c.status)}>{c.status.replace(/_/g, " ")}</AdminStatusBadge> · {c.reason}</div>
                <span style={{ color: "var(--admin-muted)", fontSize: "0.78rem" }}>{formatOrderDate(c.requestedAt)}</span>
              </div>
            ))}
          </AdminSectionPanel>
          <AdminSectionPanel title="Returns & Replacements">
            {customer.returns.length === 0 ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>None recorded.</p> : customer.returns.map((r) => (
              <div key={r.id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.85rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                <div><strong>{r.caseReference}</strong> ({r.orderReference}) · <AdminStatusBadge tone={returnStatusTone(r.status)}>{RETURN_STATUS_LABELS[r.status]}</AdminStatusBadge> · {RETURN_ISSUE_LABELS[r.issueCategory]}</div>
                <span style={{ color: "var(--admin-muted)", fontSize: "0.78rem" }}>{formatOrderDate(r.createdAt)}</span>
              </div>
            ))}
          </AdminSectionPanel>
          <AdminSectionPanel title="Refunds">
            {customer.refunds.length === 0 ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>None recorded.</p> : customer.refunds.map((rf) => (
              <div key={rf.id} style={{ padding: "0.55rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.85rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                <div><strong>{rf.refundReference}</strong> ({rf.orderReference}) · <AdminStatusBadge tone={refundStatusTone(rf.status)}>{REFUND_STATUS_LABELS[rf.status]}</AdminStatusBadge> · {formatOrderInr(rf.confirmedRefundedAmountInr ?? rf.requestedAmountInr)}</div>
                <span style={{ color: "var(--admin-muted)", fontSize: "0.78rem" }}>{formatOrderDate(rf.requestedAt)}</span>
              </div>
            ))}
          </AdminSectionPanel>
        </div>
      )}

      {tab === "consent" && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(260px, 1fr)", gap: "1rem", alignItems: "start" }} className="admin-order-grid">
          <AdminSectionPanel title="Marketing Consent History">
            <p style={{ margin: "0 0 0.75rem", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
              Absence of consent is never converted into consent. Administrators can record withdrawals only — they cannot invent marketing approval.
            </p>
            {customer.consentHistory.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>No marketing consent records found.</p>
            ) : (
              customer.consentHistory.map((c) => (
                <div key={c.id} style={{ padding: "0.65rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.84rem", display: "grid", gap: "0.2rem" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", alignItems: "center" }}>
                    <AdminStatusBadge tone={c.withdrawnAt ? "warning" : c.consented ? "success" : "neutral"}>
                      {c.withdrawnAt ? "Withdrawn" : c.consented ? "Consented" : "Declined"}
                    </AdminStatusBadge>
                    <span>{c.source} · v{c.wordingVersion}</span>
                    {c.orderReference && <span style={{ color: "var(--admin-muted)" }}>({c.orderReference})</span>}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#475569" }}>{c.wordingText}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                    Recorded: {formatOrderDateTime(c.createdAt)}
                    {c.withdrawnAt ? ` · Withdrawn: ${formatOrderDateTime(c.withdrawnAt)}` : ""}
                  </div>
                </div>
              ))
            )}

            {canManageConsent && customer.consentStatus === "CONSENTED" && (
              <form onSubmit={(e) => void withdrawConsent(e)} style={{ marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--admin-border)", display: "grid", gap: "0.55rem" }}>
                <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem", fontWeight: 500 }}>
                  Record marketing consent withdrawal
                  <input className="admin-input" required value={withdrawReason} onChange={(e) => setWithdrawReason(e.target.value)} placeholder="e.g., Customer requested opt-out by email" />
                </label>
                <div>
                  <AdminButton type="submit" variant="destructive" size="sm" disabled={submitting}>
                    Record Withdrawal
                  </AdminButton>
                </div>
              </form>
            )}
          </AdminSectionPanel>

          <AdminSectionPanel title="Customer Activity">
            <div style={{ display: "grid", gap: "0.6rem" }}>
              {customer.activity.map((ev, i) => (
                <div key={`${ev.at}-${i}`} style={{ borderLeft: "2px solid var(--admin-active)", paddingLeft: "0.65rem", fontSize: "0.82rem" }}>
                  <div style={{ fontWeight: 600 }}>{ev.label}</div>
                  <div style={{ color: "#475569" }}>{ev.detail}</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--admin-muted)" }}>{formatOrderDateTime(ev.at)}</div>
                </div>
              ))}
            </div>
          </AdminSectionPanel>
        </div>
      )}
    </div>
  );
}
