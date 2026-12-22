"use client";

import Link from "next/link";
import { AlertCircle, Eye, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { CustomerListItemDto, CustomerListResponseDto } from "@shared/admin-phase9b";
import {
  AdminButton,
  AdminDataTable,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminToolbar,
  type AdminTableColumn,
} from "@/components/ui";
import { formatOrderDate, formatOrderInr } from "@/components/orders/order-badges";

function consentTone(status: CustomerListItemDto["marketingConsentStatus"]) {
  if (status === "CONSENTED") return "success" as const;
  if (status === "WITHDRAWN") return "warning" as const;
  return "neutral" as const;
}

function consentLabel(status: CustomerListItemDto["marketingConsentStatus"]) {
  if (status === "CONSENTED") return "Consented";
  if (status === "WITHDRAWN") return "Withdrawn";
  if (status === "NO_CONSENT") return "No Consent";
  return "Not Recorded";
}

export function CustomersListView({ initialFixtureMode }: { initialFixtureMode?: boolean }) {
  const [data, setData] = useState<CustomerListResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("ALL");
  const [consent, setConsent] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);

  const fixtureParam = initialFixtureMode ? "&fixturePreview=1" : "";
  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20", sort });
      if (search.trim()) qs.set("search", search.trim());
      if (activity !== "ALL") qs.set("activity", activity);
      if (consent !== "ALL") qs.set("consent", consent);
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
      const res = await fetch(`/api/customers?${qs.toString()}${fixtureParam}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: CustomerListResponseDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load customers.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }, [page, sort, search, activity, consent, fromDate, toDate, fixtureParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadList(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  const columns: AdminTableColumn<CustomerListItemDto>[] = [
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div style={{ display: "grid", gap: "0.18rem" }}>
          <Link
            href={`/customers/${encodeURIComponent(row.customerKeyEncoded)}${querySuffix}`}
            style={{ color: "var(--admin-sidebar)", fontWeight: 600, textDecoration: "none" }}
          >
            {row.displayName}
          </Link>
          <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>
            {row.email ?? "Masked"} · {row.mobile ?? "Masked"}
          </span>
          {row.hasPotentialDuplicatePhone && (
            <span style={{ fontSize: "0.72rem", color: "#B45309", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
              <ShieldAlert size={12} aria-hidden="true" /> Shared phone flagged (not auto-merged)
            </span>
          )}
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (row) => (
        <AdminStatusBadge tone={row.customerType === "PURCHASING" ? "success" : "warning"}>
          {row.customerType === "PURCHASING" ? "Purchasing" : "Unpaid Only"}
        </AdminStatusBadge>
      ),
    },
    {
      key: "orders",
      header: "Orders (Paid / Total)",
      align: "right",
      render: (row) => `${row.verifiedPurchaseCount} / ${row.totalOrders}`,
    },
    {
      key: "netSpending",
      header: "Net Spending",
      align: "right",
      render: (row) =>
        row.netSpendingCalculable && row.netSpendingInr !== null ? formatOrderInr(row.netSpendingInr) : "Unavailable",
    },
    {
      key: "lastPurchase",
      header: "Last Purchase",
      render: (row) => (row.lastPurchaseAt ? formatOrderDate(row.lastPurchaseAt) : "—"),
    },
    {
      key: "consent",
      header: "Marketing Consent",
      render: (row) => (
        <AdminStatusBadge tone={consentTone(row.marketingConsentStatus)}>
          {consentLabel(row.marketingConsentStatus)}
        </AdminStatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <Link
          href={`/customers/${encodeURIComponent(row.customerKeyEncoded)}${querySuffix}`}
          className="admin-btn admin-btn-secondary admin-btn-sm"
          style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
        >
          <Eye size={14} aria-hidden="true" /> View
        </Link>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {data?.fixtureMode && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Mode</strong> — Displaying isolated test guest customer records only.</span>
        </div>
      )}

      <AdminPageHeader
        title="Customers"
        description="Guest checkout customer directory built from normalized order identities. Conflicting contacts are never automatically merged."
        actions={
          <AdminButton variant="secondary" leftIcon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => void loadList()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: "0.85rem" }}>
        <div className="admin-stat-card"><div className="admin-stat-label">Total Contacts</div><div className="admin-stat-value">{data?.summary.totalContacts ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Purchasing</div><div className="admin-stat-value">{data?.summary.purchasingCustomers ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Returning (2+ Paid)</div><div className="admin-stat-value">{data?.summary.returningCustomers ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Unpaid Only</div><div className="admin-stat-value">{data?.summary.unpaidOnlyContacts ?? "—"}</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Marketing Consented</div><div className="admin-stat-value">{data?.summary.consentedContacts ?? "—"}</div></div>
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
                  aria-label="Search customers"
                  placeholder="Name, email, or phone..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  style={{ paddingLeft: "2.1rem", minHeight: "2.35rem" }}
                />
              </div>
              <select aria-label="Activity filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={activity} onChange={(e) => { setActivity(e.target.value); setPage(1); }}>
                <option value="ALL">All Contacts</option>
                <option value="PURCHASING">Purchasing Customers</option>
                <option value="RETURNING">Returning (2+ paid)</option>
                <option value="UNPAID_ONLY">Unpaid Orders Only</option>
              </select>
              <select aria-label="Marketing consent filter" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={consent} onChange={(e) => { setConsent(e.target.value); setPage(1); }}>
                <option value="ALL">All Consent States</option>
                <option value="CONSENTED">Consented</option>
                <option value="WITHDRAWN">Withdrawn</option>
                <option value="NO_CONSENT">No Consent</option>
                <option value="NOT_RECORDED">Not Recorded</option>
              </select>
              <input type="date" aria-label="From date" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} />
              <input type="date" aria-label="To date" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} />
              <select aria-label="Sort customers" className="admin-input" style={{ width: "auto", minHeight: "2.35rem" }} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">Most Recent</option>
                <option value="spending">Highest Net Spending</option>
                <option value="orders">Most Paid Orders</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </div>
          }
        />

        <AdminDataTable<CustomerListItemDto>
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(r) => r.customerKeyEncoded}
          loading={loading}
          error={error}
          emptyTitle="No customers match these filters"
          emptyDescription="Verified guest checkout contacts and unpaid order contacts appear here automatically."
          pagination={data ? { page: data.page, totalItems: data.total, pageSize: data.limit, onPageChange: setPage } : undefined}
        />
      </AdminSectionPanel>
    </div>
  );
}
