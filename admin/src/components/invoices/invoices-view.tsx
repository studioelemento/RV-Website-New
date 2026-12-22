"use client";

import Link from "next/link";
import { AlertCircle, Download, Eye, FilePlus2, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { CreditNoteDto, CreditNoteKind, TaxInvoiceDto } from "@shared/admin-phase9b";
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
import { formatOrderDate, formatOrderDateTime, formatOrderInr } from "@/components/orders/order-badges";

type InvoicesListPayload = {
  items: TaxInvoiceDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  fixtureMode: boolean;
};

export function InvoicesView({
  initialFixtureMode,
  canIssue,
}: {
  initialFixtureMode?: boolean;
  canIssue: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<InvoicesListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<TaxInvoiceDto | null>(null);
  const [cnKind, setCnKind] = useState<CreditNoteKind>("GST_CREDIT_NOTE");
  const [cnItemId, setCnItemId] = useState("");
  const [cnQty, setCnQty] = useState("1");
  const [cnReason, setCnReason] = useState("");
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
      const res = await fetch(`/api/invoices?${qs.toString()}${fixtureParam}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: InvoicesListPayload; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load invoices.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading invoices.");
    } finally {
      setLoading(false);
    }
  }, [page, status, search, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadList(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  async function submitCreditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !cnItemId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/credit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: selected.id,
          kind: cnKind,
          reason: cnReason.trim(),
          items: [{ invoiceItemId: cnItemId, quantity: Number(cnQty || 1) }],
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: CreditNoteDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to issue credit note." });
        return;
      }
      pushToast({ tone: "success", title: `Credit note ${json.data.documentNumber} created.` });
      setCnReason("");
      const refreshed = await fetch(`/api/invoices/${encodeURIComponent(selected.id)}`, { cache: "no-store" });
      const refJson = (await refreshed.json()) as { ok?: boolean; data?: TaxInvoiceDto };
      if (refJson.ok && refJson.data) setSelected(refJson.data);
      await loadList();
    } finally {
      setSubmitting(false);
    }
  }

  const columns: AdminTableColumn<TaxInvoiceDto>[] = [
    {
      key: "documentNumber",
      header: "Invoice #",
      render: (r) => (
        <div style={{ display: "grid", gap: "0.15rem" }}>
          <strong style={{ color: "var(--admin-sidebar)" }}>{r.documentNumber}</strong>
          <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>FY {r.financialYear}</span>
        </div>
      ),
    },
    {
      key: "orderReference",
      header: "Order Ref",
      render: (r) => (
        <Link href={`/orders/${encodeURIComponent(r.orderId)}${querySuffix}`} style={{ color: "var(--admin-active)", textDecoration: "none", fontWeight: 500 }}>
          {r.orderReference}
        </Link>
      ),
    },
    { key: "issueDate", header: "Issue Date", render: (r) => formatOrderDate(r.issueDate) },
    { key: "pos", header: "Place of Supply", render: (r) => `${r.placeOfSupplyStateName} (${r.placeOfSupplyStateCode})` },
    { key: "tax", header: "GST Included", align: "right", render: (r) => formatOrderInr(r.productTaxAmountInr) },
    { key: "total", header: "Invoice Total", align: "right", render: (r) => <strong>{formatOrderInr(r.invoiceTotalInr)}</strong> },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <AdminStatusBadge tone={r.status === "ISSUED" ? "success" : r.status === "DRAFT" ? "warning" : "danger"}>
          {r.isPreviewFixture ? "Sample / Draft" : r.status}
        </AdminStatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div style={{ display: "inline-flex", gap: "0.4rem" }}>
          <AdminButton
            variant="secondary"
            size="sm"
            leftIcon={<Eye size={13} aria-hidden="true" />}
            onClick={() => {
              setSelected(r);
              setCnItemId(r.items[0]?.id ?? "");
              setCnQty("1");
              setCnReason("");
            }}
          >
            Preview
          </AdminButton>
          <a
            href={`/api/invoices/${encodeURIComponent(r.id)}/pdf`}
            className="admin-btn admin-btn-secondary admin-btn-sm"
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
          >
            <Download size={13} aria-hidden="true" /> PDF
          </a>
        </div>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Sample / Draft Preview Mode</strong> — Documents shown use the isolated FX/I &amp; FX/C sequence and are watermarked <em>Sample / Draft — Not a Tax Invoice</em>.</span>
        </div>
      )}

      <AdminPageHeader
        title="Invoices & Credit Notes"
        description="Immutable historical tax invoices and linked GST/commercial credit notes using CGST Rule 46(b) 16-character FY-scoped numbering."
        actions={
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <Link href="/settings/invoicing" className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
              Invoicing Settings
            </Link>
            <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadList()} disabled={loading}>
              Refresh
            </AdminButton>
          </div>
        }
      />

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center" }}>
              <div style={{ position: "relative", minWidth: "220px" }}>
                <Search size={15} aria-hidden="true" style={{ position: "absolute", left: "0.7rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
                <input type="search" className="admin-input" aria-label="Search invoices" placeholder="Invoice # or order ref..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }} />
              </div>
              <select aria-label="Invoice status filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="ALL">All Statuses</option>
                <option value="ISSUED">Issued</option>
                <option value="DRAFT">Draft / Sample</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          }
        />

        <AdminDataTable<TaxInvoiceDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          emptyTitle="No invoices issued yet"
          emptyDescription="Genuine tax invoices remain blocked until verified supplier GST settings are enabled under Settings → Invoicing."
          pagination={data ? { page: data.page, totalItems: data.total, pageSize: data.limit, onPageChange: setPage } : undefined}
        />
      </AdminSectionPanel>

      <AdminSidePanel
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Invoice ${selected.documentNumber}` : "Invoice Preview"}
        description={selected ? `Order ${selected.orderReference} · FY ${selected.financialYear}` : undefined}
      >
        {selected && (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.86rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <AdminStatusBadge tone={selected.isPreviewFixture || selected.status === "DRAFT" ? "warning" : "success"}>
                {selected.isPreviewFixture ? "Sample / Draft — Not a Tax Invoice" : selected.status}
              </AdminStatusBadge>
              <a
                href={`/api/invoices/${encodeURIComponent(selected.id)}/pdf`}
                className="admin-btn admin-btn-primary admin-btn-sm"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
              >
                <Download size={14} aria-hidden="true" /> Download PDF
              </a>
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.8rem", display: "grid", gap: "0.3rem" }}>
              <div><strong>Supplier:</strong> {String(selected.supplier.legalBusinessName ?? "—")}</div>
              <div><strong>GSTIN:</strong> {String(selected.supplier.gstin ?? "Pending owner configuration")}</div>
              <div><strong>Place of Supply:</strong> {selected.placeOfSupplyStateName} ({selected.placeOfSupplyStateCode}) · {selected.taxSupplyType}</div>
              <div><strong>Issued:</strong> {formatOrderDateTime(selected.issueDate)}</div>
            </div>

            <div style={{ display: "grid", gap: "0.45rem" }}>
              <div style={{ fontWeight: 600 }}>Line Items</div>
              {selected.items.map((it) => (
                <div key={it.id} style={{ borderBottom: "1px solid var(--admin-border)", paddingBottom: "0.45rem", display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{it.productName}</div>
                    <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>
                      {it.sku} · HSN {it.hsnCode} · Qty {it.quantity} {it.unitLabel} · GST {it.gstRate}%
                      {it.alreadyCreditedQty > 0 ? ` · Credited ${it.alreadyCreditedQty}` : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong>{formatOrderInr(it.lineTotalInr)}</strong>
                    <div style={{ fontSize: "0.74rem", color: "var(--admin-muted)" }}>Taxable {formatOrderInr(it.taxableAmountInr)}</div>
                  </div>
                </div>
              ))}
            </div>

            <dl style={{ margin: 0, display: "grid", gap: "0.3rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Taxable Value</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.productTaxableAmountInr)}</dd></div>
              {Number(selected.cgstAmountInr) > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><dt>CGST</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.cgstAmountInr)}</dd></div>}
              {Number(selected.sgstAmountInr) > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><dt>SGST</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.sgstAmountInr)}</dd></div>}
              {Number(selected.igstAmountInr) > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><dt>IGST</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.igstAmountInr)}</dd></div>}
              <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Weight-based Shipping</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.shippingChargeInr)}</dd></div>
              <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--admin-border)", paddingTop: "0.4rem", fontWeight: 700 }}><dt>Invoice Total</dt><dd style={{ margin: 0 }}>{formatOrderInr(selected.invoiceTotalInr)}</dd></div>
            </dl>

            <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)", display: "grid", gap: "0.6rem" }}>
              <div style={{ fontWeight: 600 }}>Linked Credit Notes ({selected.creditNotes.length})</div>
              {selected.creditNotes.length === 0 ? (
                <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.8rem" }}>No credit notes issued against this invoice.</p>
              ) : (
                selected.creditNotes.map((cn) => (
                  <div key={cn.id} style={{ background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.45rem", padding: "0.6rem 0.7rem", display: "grid", gap: "0.25rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                      <strong>{cn.documentNumber}</strong>
                      <a href={`/api/credit-notes/${encodeURIComponent(cn.id)}/pdf`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                        <Download size={12} aria-hidden="true" /> PDF
                      </a>
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "#475569" }}>
                      {cn.kind === "GST_CREDIT_NOTE" ? "GST Credit Note" : "Commercial Adjustment"} · {formatOrderInr(cn.creditNoteTotalInr)} · Tax Adj: {formatOrderInr(cn.totalTaxAdjustmentInr)}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>{cn.reason}</div>
                  </div>
                ))
              )}

              {canIssue && (
                <form onSubmit={(e) => void submitCreditNote(e)} style={{ display: "grid", gap: "0.5rem", background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.75rem" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.82rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    <FilePlus2 size={14} aria-hidden="true" /> Issue Linked Credit Note
                  </div>
                  <select aria-label="Credit note kind" className="admin-input" value={cnKind} onChange={(e) => setCnKind(e.target.value as CreditNoteKind)}>
                    <option value="GST_CREDIT_NOTE">GST Credit Note (Section 34)</option>
                    <option value="COMMERCIAL_ADJUSTMENT">Commercial Adjustment (No GST reduction)</option>
                  </select>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 80px", gap: "0.45rem" }}>
                    <select aria-label="Invoice line item" className="admin-input" value={cnItemId} onChange={(e) => setCnItemId(e.target.value)}>
                      {selected.items.map((it) => (
                        <option key={it.id} value={it.id}>{it.sku} (rem {it.quantity - it.alreadyCreditedQty})</option>
                      ))}
                    </select>
                    <input type="number" min={1} aria-label="Credit note quantity" className="admin-input" value={cnQty} onChange={(e) => setCnQty(e.target.value)} />
                  </div>
                  <input className="admin-input" required placeholder="Reason for credit note (min 5 chars)..." value={cnReason} onChange={(e) => setCnReason(e.target.value)} />
                  <div>
                    <AdminButton type="submit" variant="primary" size="sm" disabled={submitting}>Issue Credit Note</AdminButton>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </AdminSidePanel>
    </div>
  );
}
