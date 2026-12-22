"use client";

import type {
  AdminBrandDto,
  AdminCategoryDto,
  AdminProductListItemDto,
  AdminProductListResponseDto,
} from "@shared/admin-catalogue";
import {
  Archive,
  Copy,
  Edit3,
  ExternalLink,
  Package,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminDataTable,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminToolbar,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";

type ProductsListViewProps = {
  initialData: AdminProductListResponseDto;
  brands: AdminBrandDto[];
  categories: AdminCategoryDto[];
  canCreate: boolean;
  canUpdate: boolean;
  canPublish: boolean;
  websiteBaseUrl: string;
  initialQuery: {
    search: string;
    brandId: string;
    categoryId: string;
    type: string;
    publication: string;
    purchaseEnabled: string;
    stockStatus: string;
    sort: string;
    page: number;
    limit: number;
  };
};

function stockTone(status: AdminProductListItemDto["inventoryStatus"]) {
  if (status === "IN_STOCK") return "success";
  if (status === "LOW_STOCK" || status === "BACKORDER") return "warning";
  if (status === "OUT_OF_STOCK") return "danger";
  return "neutral";
}

function stockLabel(status: AdminProductListItemDto["inventoryStatus"], available: number | null) {
  if (status === "UNCONFIGURED") return "Unconfigured";
  if (status === "INACTIVE") return "Inactive SKUs";
  if (status === "BACKORDER") return "Backorder";
  const prefix = status === "LOW_STOCK" ? "Low stock" : status === "OUT_OF_STOCK" ? "Out of stock" : "In stock";
  return available !== null ? `${prefix} (${available})` : prefix;
}

function formatPriceRange(min: string | null, max: string | null): string {
  if (!min) return "Unpriced";
  const fMin = `₹${Number(min).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (!max || min === max) return fMin;
  const fMax = `₹${Number(max).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${fMin} – ${fMax}`;
}

export function ProductsListView({
  initialData,
  brands,
  categories,
  canCreate,
  canUpdate,
  canPublish,
  websiteBaseUrl,
  initialQuery,
}: ProductsListViewProps) {
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<AdminProductListResponseDto>(initialData);
  const [query, setQuery] = useState(initialQuery);
  const [searchDraft, setSearchDraft] = useState(initialQuery.search);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulk, setConfirmBulk] = useState<"archive" | "restore" | "feature" | "unfeature" | null>(null);
  const [confirmRowStatus, setConfirmRowStatus] = useState<{ item: AdminProductListItemDto; action: "archive" | "restore" } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const syncUrlAndFetch = useCallback(
    async (next: typeof query) => {
      setLoading(true);
      setErrorMsg(null);
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.brandId) params.set("brandId", next.brandId);
      if (next.categoryId) params.set("categoryId", next.categoryId);
      if (next.type) params.set("type", next.type);
      if (next.publication) params.set("publication", next.publication);
      if (next.purchaseEnabled) params.set("purchaseEnabled", next.purchaseEnabled);
      if (next.stockStatus) params.set("stockStatus", next.stockStatus);
      if (next.sort !== "updated_desc") params.set("sort", next.sort);
      if (next.page > 1) params.set("page", String(next.page));
      if (next.limit !== 15) params.set("limit", String(next.limit));

      const qs = params.toString();
      router.replace(qs ? `/products?${qs}` : "/products", { scroll: false });

      try {
        const res = await fetch(`/api/catalogue/products${qs ? `?${qs}` : ""}`, { cache: "no-store" });
        if (res.status === 401) {
          router.push("/session-expired");
          return;
        }
        const body = (await res.json()) as {
          ok?: boolean;
          data?: AdminProductListResponseDto;
          error?: { message?: string };
        };
        if (!res.ok || body.ok !== true || !body.data) {
          setErrorMsg(body.error?.message || "Could not load products.");
          return;
        }
        setData(body.data);
        setSelectedIds([]);
      } catch {
        setErrorMsg("Unable to load product catalogue.");
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchDraft !== query.search) {
        const next = { ...query, search: searchDraft, page: 1 };
        setQuery(next);
        void syncUrlAndFetch(next);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchDraft, query, syncUrlAndFetch]);

  function updateFilter(patch: Partial<typeof query>) {
    const next = { ...query, ...patch, page: patch.page ?? 1 };
    setQuery(next);
    void syncUrlAndFetch(next);
  }

  async function handlePreview(productId: string) {
    setBusyAction(true);
    const popup = window.open("about:blank", "_blank");
    try {
      const res = await fetch("/api/catalogue/products/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { token?: string };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !body.data?.token) {
        popup?.close();
        pushToast({ title: body.error?.message || "Could not generate preview", tone: "danger" });
        return;
      }
      const targetUrl = `${websiteBaseUrl}/shop/preview/${body.data.token}`;
      if (popup) {
        popup.opener = null;
        popup.location.href = targetUrl;
      } else {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      popup?.close();
      pushToast({ title: "Failed to create product preview", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDuplicate(item: AdminProductListItemDto) {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/catalogue/products/${encodeURIComponent(item.id)}/duplicate`, {
        method: "POST",
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { product?: { id: string; name: string } };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !body.data?.product) {
        pushToast({ title: body.error?.message || "Duplication failed", tone: "danger" });
        return;
      }
      pushToast({
        title: "Product duplicated as draft",
        description: body.data.product.name,
        tone: "success",
      });
      await syncUrlAndFetch(query);
    } catch {
      pushToast({ title: "Duplication request failed", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRowStatusConfirm() {
    if (!confirmRowStatus) return;
    setBusyAction(true);
    try {
      const { item, action } = confirmRowStatus;
      const res = await fetch(`/api/catalogue/products/${encodeURIComponent(item.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || body.ok !== true) {
        pushToast({ title: body.error?.message || "Status update failed", tone: "danger" });
        return;
      }
      pushToast({
        title: action === "archive" ? `Archived "${item.name}"` : `Restored "${item.name}" to draft`,
        tone: "success",
      });
      setConfirmRowStatus(null);
      await syncUrlAndFetch(query);
    } catch {
      pushToast({ title: "Network error updating status", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBulkConfirm() {
    if (!confirmBulk || selectedIds.length === 0) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/catalogue/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action: confirmBulk }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { updatedIds?: string[]; skipped?: { id: string; reason: string }[] };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !body.data) {
        pushToast({ title: body.error?.message || "Bulk update failed", tone: "danger" });
        return;
      }
      const updatedCount = body.data.updatedIds?.length ?? 0;
      const skippedCount = body.data.skipped?.length ?? 0;
      pushToast({
        title: `Updated ${updatedCount} product${updatedCount === 1 ? "" : "s"}`,
        description: skippedCount > 0 ? `${skippedCount} skipped due to state rules.` : undefined,
        tone: updatedCount > 0 ? "success" : "warning",
      });
      setConfirmBulk(null);
      await syncUrlAndFetch(query);
    } catch {
      pushToast({ title: "Network error running bulk update", tone: "danger" });
    } finally {
      setBusyAction(false);
    }
  }

  const allOnPageSelected = data.items.length > 0 && data.items.every((i) => selectedIds.includes(i.id));

  const columns: AdminTableColumn<AdminProductListItemDto>[] = [
    {
      key: "select",
      header: "Select",
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          checked={selectedIds.includes(row.id)}
          onChange={(e) => {
            setSelectedIds((prev) =>
              e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id),
            );
          }}
        />
      ),
    },
    {
      key: "product",
      header: "Product",
      render: (row) => {
        const thumb = resolveAdminAssetPreviewUrl(row.thumbnailUrl);
        return (
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", minWidth: "200px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "8px",
                border: "1px solid var(--admin-border)",
                background: "var(--admin-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumb} alt={row.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <Package size={16} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <Link
                href={`/products/${row.id}/edit`}
                style={{ fontWeight: 600, color: "var(--admin-navy)", textDecoration: "none", display: "block" }}
              >
                {row.name}
              </Link>
              <span style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>
                /{row.slug}
                {row.isFeatured ? " · Featured" : ""}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: "sku",
      header: "SKU / Variants",
      render: (row) => (
        <span style={{ fontSize: "0.82rem", fontFamily: "ui-monospace, monospace" }}>
          {row.skuSummary}
        </span>
      ),
    },
    {
      key: "brand",
      header: "Brand",
      render: (row) => row.brandName,
    },
    {
      key: "type",
      header: "Type",
      render: (row) => (
        <AdminStatusBadge tone="info">{row.type === "VARIABLE" ? "Variable" : "Simple"}</AdminStatusBadge>
      ),
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      render: (row) => (
        <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
          {formatPriceRange(row.minPriceInr, row.maxPriceInr)}
        </span>
      ),
    },
    {
      key: "inventory",
      header: "Inventory",
      render: (row) => (
        <AdminStatusBadge tone={stockTone(row.inventoryStatus)}>
          {stockLabel(row.inventoryStatus, row.totalAvailableStock)}
        </AdminStatusBadge>
      ),
    },
    {
      key: "publication",
      header: "Status",
      render: (row) => (
        <AdminStatusBadge
          tone={
            row.publication === "PUBLISHED" ? "success" : row.publication === "ARCHIVED" ? "neutral" : "warning"
          }
        >
          {row.publication}
        </AdminStatusBadge>
      ),
    },
    {
      key: "purchase",
      header: "Purchase",
      render: (row) => (
        <AdminStatusBadge tone={row.purchaseEnabled ? "success" : "neutral"}>
          {row.purchaseEnabled ? "Enabled" : "Showcase only"}
        </AdminStatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", justifyContent: "flex-end" }}>
          <Link
            href={`/products/${row.id}/edit`}
            className="admin-btn admin-btn-ghost admin-btn-sm"
            aria-label={`Edit ${row.name}`}
            title="Edit"
          >
            <Edit3 size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-sm"
            aria-label={`Preview ${row.name}`}
            title="Preview"
            disabled={busyAction}
            onClick={() => void handlePreview(row.id)}
          >
            <ExternalLink size={15} aria-hidden="true" />
          </button>
          {canCreate ? (
            <button
              type="button"
              className="admin-btn admin-btn-ghost admin-btn-sm"
              aria-label={`Duplicate ${row.name} as draft`}
              title="Duplicate as draft"
              disabled={busyAction}
              onClick={() => void handleDuplicate(row)}
            >
              <Copy size={15} aria-hidden="true" />
            </button>
          ) : null}
          {canPublish ? (
            row.publication === "ARCHIVED" ? (
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-btn-sm"
                aria-label={`Restore ${row.name}`}
                title="Restore to draft"
                disabled={busyAction}
                onClick={() => setConfirmRowStatus({ item: row, action: "restore" })}
              >
                <RotateCcw size={15} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-btn-sm"
                aria-label={`Archive ${row.name}`}
                title="Archive"
                disabled={busyAction}
                onClick={() => setConfirmRowStatus({ item: row, action: "archive" })}
              >
                <Archive size={15} aria-hidden="true" />
              </button>
            )
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Products"
        description="Manage RV Brothers product catalogue entries, independent descriptions, variations, inventory readiness, and SEO."
        actions={
          canCreate ? (
            <Link href="/products/new" className="admin-btn admin-btn-primary">
              <Plus size={16} aria-hidden="true" />
              <span>Add Product</span>
            </Link>
          ) : null
        }
      />

      {/* Compact Stats Bar */}
      <div className="admin-stats-strip" role="region" aria-label="Catalogue summary statistics">
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Total Products</span>
          <span className="admin-stat-value">{data.stats.totalProducts}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Published</span>
          <span className="admin-stat-value">{data.stats.publishedCount}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Drafts</span>
          <span className="admin-stat-value">{data.stats.draftCount}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Purchase Enabled</span>
          <span className="admin-stat-value">{data.stats.purchasableEnabledCount}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Low / Out of Stock</span>
          <span className="admin-stat-value" style={{ color: data.stats.lowOrOutOfStockCount > 0 ? "var(--admin-warning)" : "var(--admin-navy)" }}>
            {data.stats.lowOrOutOfStockCount}
          </span>
        </div>
      </div>

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", flex: 1, alignItems: "center" }}>
            <div style={{ position: "relative", minWidth: "210px", flex: "1 1 220px" }}>
              <Search
                size={15}
                style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search products by name, slug, or SKU"
                placeholder="Search name, slug, or SKU..."
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                className="admin-input"
                style={{ paddingLeft: "2.2rem", minHeight: "2.3rem", fontSize: "0.86rem" }}
              />
            </div>

            <select
              aria-label="Filter by brand"
              value={query.brandId}
              onChange={(e) => updateFilter({ brandId: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={query.categoryId}
              onChange={(e) => updateFilter({ categoryId: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by type"
              value={query.type}
              onChange={(e) => updateFilter({ type: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All types</option>
              <option value="SIMPLE">Simple</option>
              <option value="VARIABLE">Variable</option>
            </select>

            <select
              aria-label="Filter by publication status"
              value={query.publication}
              onChange={(e) => updateFilter({ publication: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <select
              aria-label="Filter by purchase availability"
              value={query.purchaseEnabled}
              onChange={(e) => updateFilter({ purchaseEnabled: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All purchasing</option>
              <option value="true">Purchase enabled</option>
              <option value="false">Showcase only</option>
            </select>

            <select
              aria-label="Filter by stock status"
              value={query.stockStatus}
              onChange={(e) => updateFilter({ stockStatus: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="">All stock states</option>
              <option value="IN_STOCK">In stock</option>
              <option value="LOW_STOCK">Low stock</option>
              <option value="OUT_OF_STOCK">Out of stock</option>
              <option value="UNCONFIGURED">Unconfigured</option>
            </select>

            <select
              aria-label="Sort products"
              value={query.sort}
              onChange={(e) => updateFilter({ sort: e.target.value })}
              className="admin-input"
              style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
            >
              <option value="updated_desc">Recently updated</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="name_desc">Name (Z–A)</option>
              <option value="featured_asc">Featured priority</option>
              <option value="price_asc">Price (low–high)</option>
              <option value="price_desc">Price (high–low)</option>
            </select>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.82rem", color: "var(--admin-muted)" }}>
              <input
                type="checkbox"
                aria-label="Select all products on page"
                checked={allOnPageSelected}
                onChange={(e) => setSelectedIds(e.target.checked ? data.items.map((i) => i.id) : [])}
              />
              Select page
            </label>
          </div>
          }
        />

        {selectedIds.length > 0 && (canUpdate || canPublish) ? (
          <div
            role="region"
            aria-label="Safe bulk actions"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
              padding: "0.65rem 0.9rem",
              marginBottom: "0.9rem",
              borderRadius: "8px",
              background: "#f0f5f8",
              border: "1px solid var(--admin-border)",
            }}
          >
            <span style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--admin-navy)" }}>
              {selectedIds.length} selected
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
              {canUpdate ? (
                <>
                  <AdminButton size="sm" variant="secondary" onClick={() => setConfirmBulk("feature")}>
                    Mark featured
                  </AdminButton>
                  <AdminButton size="sm" variant="secondary" onClick={() => setConfirmBulk("unfeature")}>
                    Unfeature
                  </AdminButton>
                </>
              ) : null}
              {canPublish ? (
                <>
                  <AdminButton size="sm" variant="secondary" onClick={() => setConfirmBulk("restore")}>
                    Restore to draft
                  </AdminButton>
                  <AdminButton size="sm" variant="destructive" onClick={() => setConfirmBulk("archive")}>
                    Archive selected
                  </AdminButton>
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <AdminErrorState description={errorMsg} onRetry={() => void syncUrlAndFetch(query)} />
        ) : loading ? (
          <AdminLoadingSkeleton rows={5} columns={6} />
        ) : data.items.length === 0 ? (
          <AdminEmptyState
            icon={<Package size={22} />}
            title="No matching products"
            description="Adjust your search or filters, or create a new draft product."
            action={
              canCreate ? (
                <Link href="/products/new" className="admin-btn admin-btn-primary admin-btn-sm">
                  Add Product
                </Link>
              ) : null
            }
          />
        ) : (
          <>
            <AdminDataTable
              columns={columns}
              rows={data.items}
              rowKey={(r) => r.id}
              caption="Products catalogue management table"
            />
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
                marginTop: "0.95rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.82rem", color: "var(--admin-muted)" }}>
                <span>
                  Showing {(data.pagination.page - 1) * data.pagination.limit + 1}–
                  {Math.min(data.pagination.page * data.pagination.limit, data.pagination.total)} of{" "}
                  {data.pagination.total}
                </span>
                <select
                  aria-label="Rows per page"
                  value={query.limit}
                  onChange={(e) => updateFilter({ limit: Number(e.target.value), page: 1 })}
                  className="admin-input"
                  style={{ width: "auto", minHeight: "2rem", padding: "0.2rem 0.5rem", fontSize: "0.8rem" }}
                >
                  <option value={10}>10 / page</option>
                  <option value={15}>15 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "0.45rem" }}>
                <AdminButton
                  size="sm"
                  variant="secondary"
                  disabled={data.pagination.page <= 1}
                  onClick={() => updateFilter({ page: data.pagination.page - 1 })}
                >
                  Previous
                </AdminButton>
                <AdminButton
                  size="sm"
                  variant="secondary"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => updateFilter({ page: data.pagination.page + 1 })}
                >
                  Next
                </AdminButton>
              </div>
            </div>
          </>
        )}
      </AdminSectionPanel>

      <AdminConfirmationDialog
        open={confirmRowStatus !== null}
        onClose={() => setConfirmRowStatus(null)}
        onConfirm={() => void handleRowStatusConfirm()}
        title={confirmRowStatus?.action === "archive" ? "Archive product?" : "Restore product to draft?"}
        message={
          confirmRowStatus?.action === "archive"
            ? `Archiving "${confirmRowStatus.item.name}" hides it from public listings and disables purchasing without deleting historical orders or reviews.`
            : `Restoring "${confirmRowStatus?.item.name}" moves it back to DRAFT so an administrator can review before publishing.`
        }
        confirmLabel={confirmRowStatus?.action === "archive" ? "Archive product" : "Restore draft"}
        confirmTone={confirmRowStatus?.action === "archive" ? "destructive" : "primary"}
        loading={busyAction}
      />

      <AdminConfirmationDialog
        open={confirmBulk !== null}
        onClose={() => setConfirmBulk(null)}
        onConfirm={() => void handleBulkConfirm()}
        title={`Confirm bulk ${confirmBulk ?? ""} action`}
        message={`Apply "${confirmBulk ?? ""}" across ${selectedIds.length} selected product(s)? Per-record publication/validation rules remain enforced.`}
        confirmLabel="Confirm action"
        confirmTone={confirmBulk === "archive" ? "destructive" : "primary"}
        loading={busyAction}
      />
    </div>
  );
}
