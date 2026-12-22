"use client";

import {
  formatCouponStatusLabel,
  type AdminCouponDetailDto,
  type AdminCouponLifecycleAction,
  type AdminCouponListItemDto,
  type AdminCouponListResponseDto,
} from "@shared/admin-coupons";
import {
  Archive,
  BarChart3,
  Copy,
  Edit3,
  Plus,
  Power,
  RotateCcw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminDataTable,
  AdminDateInput,
  AdminDropdownMenu,
  AdminPageHeader,
  AdminSearchInput,
  AdminSectionPanel,
  AdminStatusBadge,
  useAdminToast,
  type AdminMenuItem,
  type AdminTableColumn,
} from "@/components/ui";
import { CouponEditorModal } from "./coupon-editor-modal";
import { CouponUsagePanel } from "./coupon-usage-panel";

type CouponsManagementViewProps = {
  initialData: AdminCouponListResponseDto;
  canManage: boolean;
  includeFixtures: boolean;
  initialQuery: {
    search: string;
    discountType: string;
    status: string;
    validFrom: string;
    validTo: string;
    sort: string;
    page: number;
    limit: number;
  };
};

function statusTone(status: AdminCouponListItemDto["effectiveStatus"]) {
  if (status === "ACTIVE") return "success";
  if (status === "SCHEDULED" || status === "DRAFT") return "info";
  if (status === "USAGE_LIMIT_REACHED" || status === "EXPIRED") return "warning";
  return "neutral";
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function fmtShortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFmt.format(d);
}

export function CouponsManagementView({
  initialData,
  canManage,
  includeFixtures,
  initialQuery,
}: CouponsManagementViewProps) {
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<AdminCouponListResponseDto>(initialData);
  const [query, setQuery] = useState(initialQuery);
  const [searchDraft, setSearchDraft] = useState(initialQuery.search);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<AdminCouponDetailDto | null>(null);
  const [usageCouponId, setUsageCouponId] = useState<string | null>(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState<{
    item: AdminCouponListItemDto;
    action: AdminCouponLifecycleAction;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const fetchCoupons = useCallback(
    async (next: typeof query) => {
      setLoading(true);
      setErrorMsg(null);
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.discountType) params.set("discountType", next.discountType);
      if (next.status) params.set("status", next.status);
      if (next.validFrom) params.set("validFrom", next.validFrom);
      if (next.validTo) params.set("validTo", next.validTo);
      if (next.sort !== "newest") params.set("sort", next.sort);
      if (next.page > 1) params.set("page", String(next.page));
      if (next.limit !== 15) params.set("limit", String(next.limit));
      if (includeFixtures) params.set("fixturePreview", "1");

      const qs = params.toString();
      router.replace(qs ? `/coupons?${qs}` : "/coupons", { scroll: false });

      try {
        const res = await fetch(`/api/coupons${qs ? `?${qs}` : ""}`, { cache: "no-store" });
        const payload = await res.json();
        if (!res.ok || payload?.ok !== true || !payload.data) {
          setErrorMsg(payload?.error?.message || "Could not load coupons.");
          return;
        }
        setData(payload.data as AdminCouponListResponseDto);
      } catch {
        setErrorMsg("Unable to reach coupon management API.");
      } finally {
        setLoading(false);
      }
    },
    [includeFixtures, router],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft !== query.search) {
        const next = { ...query, search: searchDraft, page: 1 };
        setQuery(next);
        void fetchCoupons(next);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, query, fetchCoupons]);

  function applyQuery(partial: Partial<typeof query>) {
    const next = { ...query, ...partial, page: partial.page ?? 1 };
    setQuery(next);
    void fetchCoupons(next);
  }

  async function openEditCoupon(item: AdminCouponListItemDto) {
    try {
      const qs = includeFixtures ? "?fixturePreview=1" : "";
      const res = await fetch(`/api/coupons/${encodeURIComponent(item.id)}${qs}`, {
        cache: "no-store",
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true || !payload.data) {
        pushToast({
          title: "Error",
          description: payload?.error?.message || "Could not load coupon details.",
          tone: "danger",
        });
        return;
      }
      setEditingCoupon(payload.data as AdminCouponDetailDto);
      setEditorOpen(true);
    } catch {
      pushToast({ title: "Network error", description: "Could not load coupon details.", tone: "danger" });
    }
  }

  async function handleDuplicate(item: AdminCouponListItemDto) {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/coupons/${encodeURIComponent(item.id)}/duplicate`, {
        method: "POST",
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true) {
        pushToast({
          title: "Duplication failed",
          description: payload?.error?.message || "Could not duplicate coupon.",
          tone: "danger",
        });
        return;
      }
      pushToast({
        title: "Coupon duplicated",
        description: `Created inactive copy "${payload.data.code}".`,
        tone: "success",
      });
      void fetchCoupons(query);
    } catch {
      pushToast({ title: "Network error", description: "Failed to duplicate coupon.", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLifecycleConfirm() {
    if (!confirmLifecycle) return;
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/coupons/${encodeURIComponent(confirmLifecycle.item.id)}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: confirmLifecycle.action,
            expectedUpdatedAt: confirmLifecycle.item.updatedAt,
          }),
        },
      );
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true) {
        pushToast({
          title: "Action failed",
          description: payload?.error?.message || "Could not update coupon status.",
          tone: "danger",
        });
        return;
      }
      setConfirmLifecycle(null);
      pushToast({
        title: "Coupon updated",
        description: `Updated "${confirmLifecycle.item.code}".`,
        tone: "success",
      });
      void fetchCoupons(query);
    } catch {
      pushToast({ title: "Network error", description: "Could not update coupon.", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  const columns: AdminTableColumn<AdminCouponListItemDto>[] = [
    {
      key: "code",
      header: "Coupon code",
      sortable: true,
      sortKey: "code",
      render: (row) => (
        <div style={{ minWidth: "8.5rem" }}>
          <div style={{ fontWeight: 700, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: "var(--admin-navy)" }}>
            {row.code}
          </div>
          {row.description ? (
            <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
              {row.description}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>
            {row.discountType === "FIXED" ? `₹${row.discountValue} flat` : `${row.discountValue}% off`}
          </div>
          {row.maxDiscountInr ? (
            <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>
              Cap ₹{row.maxDiscountInr}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "minPurchase",
      header: "Min. subtotal",
      render: (row) => (
        <span style={{ fontSize: "0.84rem" }}>
          {row.minPurchaseInr ? `₹${row.minPurchaseInr}` : "No minimum"}
        </span>
      ),
    },
    {
      key: "scope",
      header: "Scope",
      render: (row) => (
        <span style={{ fontSize: "0.82rem" }}>
          {row.scope === "ALL"
            ? "All products"
            : row.scope === "SELECTED_PRODUCTS"
              ? `${row.eligibleProductCount} product(s)`
              : `${row.eligibleCategoryCount} categor${row.eligibleCategoryCount === 1 ? "y" : "ies"}`}
        </span>
      ),
    },
    {
      key: "validity",
      header: "Validity",
      sortable: true,
      sortKey: "endsAt",
      render: (row) => {
        const start = fmtShortDate(row.startsAt);
        const end = fmtShortDate(row.endsAt);
        if (!start && !end) return <span style={{ fontSize: "0.82rem", color: "var(--admin-muted)" }}>No expiry</span>;
        return (
          <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>
            {start || "Immediate"} → {end || "No expiry"}
          </span>
        );
      },
    },
    {
      key: "usage",
      header: "Usage",
      sortable: true,
      sortKey: "usage",
      render: (row) => (
        <div style={{ fontSize: "0.82rem" }}>
          <div>
            <strong>{row.usedCount}</strong>
            {row.usageLimit !== null ? ` / ${row.usageLimit}` : " / Unlimited"}
          </div>
          {row.perCustomerUsageLimit !== null ? (
            <div style={{ fontSize: "0.74rem", color: "var(--admin-muted)" }}>
              Max {row.perCustomerUsageLimit}/customer
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <AdminStatusBadge tone={statusTone(row.effectiveStatus)}>
          {formatCouponStatusLabel(row.effectiveStatus)}
        </AdminStatusBadge>
      ),
    },
  ];

  return (
    <>
      <AdminPageHeader
        title="Discount Coupons"
        description="Manage product-level INR and percentage discount codes, validity schedules, category/product scopes, and guest checkout usage limits."
        breadcrumbs={[{ label: "Coupons" }]}
        actions={
          canManage ? (
            <AdminButton
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingCoupon(null);
                setEditorOpen(true);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              Create Coupon
            </AdminButton>
          ) : null
        }
      />

      {/* Compact stats summary */}
      <div className="admin-stats-strip-6" aria-label="Coupon counts">
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Total</span>
          <span className="admin-stat-value">{data.stats.total}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Active</span>
          <span className="admin-stat-value" style={{ color: "var(--admin-success)" }}>{data.stats.active}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Scheduled</span>
          <span className="admin-stat-value" style={{ color: "var(--admin-active)" }}>{data.stats.scheduled}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Draft / Inactive</span>
          <span className="admin-stat-value">{data.stats.draft + data.stats.inactive}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Expired</span>
          <span className="admin-stat-value">{data.stats.expired}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Archived</span>
          <span className="admin-stat-value">{data.stats.archived}</span>
        </div>
      </div>

      <AdminSectionPanel flush>
        <div className="admin-toolbar">
          <div className="admin-filter-row">
            <div style={{ flex: "1 1 15rem", minWidth: "12rem" }}>
              <AdminSearchInput
                id="coupons-search"
                value={searchDraft}
                onChange={setSearchDraft}
                placeholder="Search coupon code or description…"
                ariaLabel="Search coupons"
              />
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "10rem" }}>
              <label htmlFor="coupon-filter-type">Discount type</label>
              <select
                id="coupon-filter-type"
                className="admin-input"
                value={query.discountType}
                onChange={(e) => applyQuery({ discountType: e.target.value })}
              >
                <option value="">All types</option>
                <option value="FIXED">Fixed INR</option>
                <option value="PERCENTAGE">Percentage</option>
              </select>
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "11rem" }}>
              <label htmlFor="coupon-filter-status">Status</label>
              <select
                id="coupon-filter-status"
                className="admin-input"
                value={query.status}
                onChange={(e) => applyQuery({ status: e.target.value })}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="DRAFT">Draft</option>
                <option value="INACTIVE">Inactive</option>
                <option value="USAGE_LIMIT_REACHED">Usage limit reached</option>
                <option value="EXPIRED">Expired</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <AdminDateInput
                id="coupon-filter-from"
                label="Valid from"
                value={query.validFrom}
                onChange={(e) => applyQuery({ validFrom: e.target.value })}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <AdminDateInput
                id="coupon-filter-to"
                label="Valid until"
                value={query.validTo}
                onChange={(e) => applyQuery({ validTo: e.target.value })}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <label htmlFor="coupon-filter-sort">Sort by</label>
              <select
                id="coupon-filter-sort"
                className="admin-input"
                value={query.sort}
                onChange={(e) => applyQuery({ sort: e.target.value })}
              >
                <option value="newest">Newest created</option>
                <option value="code_asc">Code A–Z</option>
                <option value="code_desc">Code Z–A</option>
                <option value="usage_desc">Most redeemed</option>
                <option value="ends_asc">Ending soonest</option>
              </select>
            </div>
          </div>
        </div>

        <AdminDataTable
          columns={columns}
          rows={data.items}
          rowKey={(r) => r.id}
          caption="Discount coupons catalogue"
          loading={loading}
          error={errorMsg}
          onRetry={() => void fetchCoupons(query)}
          emptyTitle="No coupons found"
          emptyDescription="Create a coupon or clear active search and status filters."
          renderRowActions={(row) => {
            const menuItems: AdminMenuItem[] = [];
            if (canManage) {
              menuItems.push({
                id: "duplicate",
                label: "Duplicate as inactive",
                icon: <Copy size={14} aria-hidden="true" />,
                disabled: busyAction,
                onSelect: () => void handleDuplicate(row),
              });
              if (row.archivedAt) {
                menuItems.push({
                  id: "restore",
                  label: "Restore coupon",
                  icon: <RotateCcw size={14} aria-hidden="true" />,
                  disabled: busyAction,
                  onSelect: () => setConfirmLifecycle({ item: row, action: "RESTORE" }),
                });
              } else {
                menuItems.push({
                  id: "toggle-active",
                  label: row.isActive && !row.isDraft ? "Deactivate coupon" : "Activate coupon",
                  icon: <Power size={14} aria-hidden="true" />,
                  disabled: busyAction,
                  onSelect: () =>
                    setConfirmLifecycle({
                      item: row,
                      action: row.isActive && !row.isDraft ? "DEACTIVATE" : "ACTIVATE",
                    }),
                });
                menuItems.push({ type: "divider", id: "div-archive" });
                menuItems.push({
                  id: "archive",
                  label: "Archive coupon",
                  icon: <Archive size={14} aria-hidden="true" />,
                  tone: "destructive",
                  disabled: busyAction,
                  onSelect: () => setConfirmLifecycle({ item: row, action: "ARCHIVE" }),
                });
              }
            }

            return (
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", flexWrap: "nowrap" }}>
                <AdminButton size="sm" variant="secondary" onClick={() => setUsageCouponId(row.id)}>
                  <BarChart3 size={13} aria-hidden="true" />
                  Usage
                </AdminButton>
                {canManage ? (
                  <>
                    <AdminButton size="sm" variant="ghost" onClick={() => void openEditCoupon(row)}>
                      <Edit3 size={13} aria-hidden="true" />
                      Edit
                    </AdminButton>
                    <AdminDropdownMenu
                      mode="actions"
                      triggerAriaLabel={`More actions for ${row.code}`}
                      items={menuItems}
                    />
                  </>
                ) : null}
              </div>
            );
          }}
          pagination={{
            page: data.pagination.page,
            pageSize: data.pagination.limit,
            totalItems: data.pagination.total,
            onPageChange: (nextPage) => applyQuery({ page: nextPage }),
            onPageSizeChange: (nextLimit) => applyQuery({ limit: nextLimit, page: 1 }),
          }}
        />
      </AdminSectionPanel>

      <CouponEditorModal
        key={editorOpen ? (editingCoupon?.id ?? "new") : "closed"}
        open={editorOpen}
        coupon={editingCoupon}
        availableProducts={data.availableProducts}
        availableCategories={data.availableCategories}
        includeFixtures={includeFixtures}
        onClose={() => {
          setEditorOpen(false);
          setEditingCoupon(null);
        }}
        onSaved={() => void fetchCoupons(query)}
      />

      <CouponUsagePanel
        key={usageCouponId ?? "none"}
        open={usageCouponId !== null}
        couponId={usageCouponId}
        includeFixtures={includeFixtures}
        onClose={() => setUsageCouponId(null)}
      />

      <AdminConfirmationDialog
        open={confirmLifecycle !== null}
        onClose={() => setConfirmLifecycle(null)}
        onConfirm={() => void handleLifecycleConfirm()}
        title={
          confirmLifecycle?.action === "ACTIVATE"
            ? `Activate coupon ${confirmLifecycle.item.code}?`
            : confirmLifecycle?.action === "DEACTIVATE"
              ? `Deactivate coupon ${confirmLifecycle.item.code}?`
              : confirmLifecycle?.action === "ARCHIVE"
                ? `Archive coupon ${confirmLifecycle.item.code}?`
                : `Restore coupon ${confirmLifecycle?.item.code}?`
        }
        message={
          confirmLifecycle?.action === "ACTIVATE"
            ? "Customers can apply this coupon during checkout (within its validity dates and scope)."
            : confirmLifecycle?.action === "DEACTIVATE"
              ? "Pause new redemptions for this coupon. Completed historical redemptions remain preserved."
              : confirmLifecycle?.action === "ARCHIVE"
                ? "Archive this coupon? It cannot be used in new checkouts, while existing order redemption history remains intact."
                : "Restore this archived coupon as Inactive? You can review its configuration before activating it."
        }
        confirmLabel={
          confirmLifecycle?.action === "ACTIVATE"
            ? "Activate"
            : confirmLifecycle?.action === "DEACTIVATE"
              ? "Deactivate"
              : confirmLifecycle?.action === "ARCHIVE"
                ? "Archive"
                : "Restore"
        }
        confirmTone={confirmLifecycle?.action === "ARCHIVE" ? "destructive" : "primary"}
        loading={busyAction}
      />
    </>
  );
}
