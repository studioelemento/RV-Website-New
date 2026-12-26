"use client";

import {
  adminInventoryReasons,
  type AdminBrandDto,
  type AdminInventoryAdjustmentMode,
  type AdminInventoryItemDto,
  type AdminInventoryMovementDto,
  type AdminInventoryReasonCode,
} from "@shared/admin-catalogue";
import { Boxes, History, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminModalDialog,
  AdminNumberInput,
  AdminPageHeader,
  AdminSectionPanel,
  AdminSelect,
  AdminStatusBadge,
  AdminSwitch,
  AdminTextarea,
  AdminToolbar,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";

type InventoryViewProps = {
  initialItems: AdminInventoryItemDto[];
  initialPagination: { page: number; limit: number; total: number; totalPages: number };
  initialMovements: AdminInventoryMovementDto[];
  brands: AdminBrandDto[];
  canAdjust: boolean;
};

function statusTone(status: AdminInventoryItemDto["stockStatus"]) {
  if (status === "IN_STOCK") return "success";
  if (status === "LOW_STOCK" || status === "BACKORDER") return "warning";
  if (status === "OUT_OF_STOCK") return "danger";
  return "neutral";
}

export function InventoryView({
  initialItems,
  initialPagination,
  initialMovements,
  brands,
  canAdjust,
}: InventoryViewProps) {
  const { pushToast } = useAdminToast();
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  const [items, setItems] = useState<AdminInventoryItemDto[]>(initialItems);
  const [pagination, setPagination] = useState(initialPagination);
  const [movements, setMovements] = useState<AdminInventoryMovementDto[]>(initialMovements);
  const [search, setSearch] = useState("");
  const [brandId, setBrandId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<AdminInventoryItemDto | null>(null);
  const [mode, setMode] = useState<AdminInventoryAdjustmentMode>("SET_COUNT");
  const [quantity, setQuantity] = useState("0");
  const [reason, setReason] = useState<AdminInventoryReasonCode>("RECOUNT");
  const [notes, setNotes] = useState("");
  const [enableManage, setEnableManage] = useState(true);
  const [threshold, setThreshold] = useState("");
  const [saving, setSaving] = useState(false);

  const loadStock = useCallback(async (q = search, b = brandId, st = statusFilter, page = 1) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("search", q.trim());
      if (b) qs.set("brandId", b);
      if (st) qs.set("status", st);
      qs.set("page", String(page));
      const [invRes, movRes] = await Promise.all([
        fetch(`/api/catalogue/inventory?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/catalogue/inventory/movements?limit=30", { cache: "no-store" }),
      ]);
      const invBody = (await invRes.json()) as {
        ok?: boolean;
        data?: { items?: AdminInventoryItemDto[]; pagination?: typeof pagination };
      };
      if (invRes.ok && invBody.ok && invBody.data?.items) {
        setItems(invBody.data.items);
        if (invBody.data.pagination) setPagination(invBody.data.pagination);
      }
      const movBody = (await movRes.json()) as {
        ok?: boolean;
        data?: { items?: AdminInventoryMovementDto[] };
      };
      if (movRes.ok && movBody.ok && movBody.data?.items) {
        setMovements(movBody.data.items);
      }
    } finally {
      setLoading(false);
    }
  }, [search, brandId, statusFilter]);

  function openAdjust(item: AdminInventoryItemDto) {
    setAdjustTarget(item);
    setMode("SET_COUNT");
    setQuantity(String(item.stockQuantity ?? 0));
    setReason(item.stockQuantity === null ? "OPENING_STOCK" : "RECOUNT");
    setNotes("");
    setEnableManage(true);
    setThreshold(item.lowStockThreshold !== null ? String(item.lowStockThreshold) : "");
  }

  async function submitAdjust() {
    if (!adjustTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/catalogue/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: adjustTarget.variantId,
          mode,
          quantity: Number(quantity),
          reason,
          notes,
          enableStockManagement: enableManage,
          lowStockThreshold: threshold.trim() === "" ? null : Number(threshold),
          expectedUpdatedAt: adjustTarget.updatedAt,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Stock adjustment failed", tone: "danger" });
        return;
      }
      pushToast({ title: `Stock updated for ${adjustTarget.sku}`, tone: "success" });
      setAdjustTarget(null);
      await loadStock();
    } finally {
      setSaving(false);
    }
  }

  const stockColumns: AdminTableColumn<AdminInventoryItemDto>[] = [
    {
      key: "sku",
      header: "SKU",
      render: (row) => (
        <div>
          <strong style={{ fontFamily: "ui-monospace, monospace", color: "var(--admin-navy)" }}>{row.sku}</strong>
          <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>{row.variantLabel}</div>
        </div>
      ),
    },
    {
      key: "product",
      header: "Product & Brand",
      render: (row) => (
        <div>
          <Link href={`/products/${row.productId}/edit`} style={{ fontWeight: 600, color: "var(--admin-navy)", textDecoration: "none" }}>
            {row.productName}
          </Link>
          <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>
            {row.brandName} · {row.purchaseEnabled ? "Purchasable" : "Purchase disabled"}
          </div>
        </div>
      ),
    },
    {
      key: "physical",
      header: "On Hand",
      align: "right",
      render: (row) => (row.stockQuantity !== null ? row.stockQuantity : "—"),
    },
    {
      key: "reserved",
      header: "Reserved",
      align: "right",
      render: (row) => row.reservedQuantity,
    },
    {
      key: "available",
      header: "Available",
      align: "right",
      render: (row) => (
        <strong style={{ fontVariantNumeric: "tabular-nums" }}>
          {row.availableQuantity !== null ? row.availableQuantity : "—"}
        </strong>
      ),
    },
    {
      key: "threshold",
      header: "Low Threshold",
      align: "right",
      render: (row) => (row.lowStockThreshold !== null ? row.lowStockThreshold : "—"),
    },
    {
      key: "status",
      header: "Stock Status",
      render: (row) => <AdminStatusBadge tone={statusTone(row.stockStatus)}>{row.stockStatus}</AdminStatusBadge>,
    },
    {
      key: "actions",
      header: "Adjust",
      align: "right",
      render: (row) =>
        canAdjust ? (
          <AdminButton size="sm" variant="secondary" onClick={() => openAdjust(row)}>
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Adjust</span>
          </AdminButton>
        ) : null,
    },
  ];

  const movementColumns: AdminTableColumn<AdminInventoryMovementDto>[] = [
    {
      key: "createdAt",
      header: "Timestamp",
      render: (row) => new Date(row.createdAt).toLocaleString("en-IN"),
    },
    {
      key: "sku",
      header: "SKU / Product",
      render: (row) => (
        <div>
          <strong style={{ fontFamily: "ui-monospace, monospace" }}>{row.sku}</strong>
          <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>{row.productName}</div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (row) => <AdminStatusBadge tone="info">{row.type}</AdminStatusBadge>,
    },
    {
      key: "delta",
      header: "Delta",
      align: "right",
      render: (row) => (
        <strong style={{ color: row.quantityDelta >= 0 ? "var(--admin-success)" : "var(--admin-danger)" }}>
          {row.quantityDelta >= 0 ? `+${row.quantityDelta}` : row.quantityDelta}
        </strong>
      ),
    },
    {
      key: "after",
      header: "Stock After",
      align: "right",
      render: (row) => row.quantityAfter,
    },
    {
      key: "reason",
      header: "Reason & Notes",
      render: (row) => (
        <div>
          <span>{row.reason || row.reference || "—"}</span>
          {row.notes ? <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)" }}>{row.notes}</div> : null}
        </div>
      ),
    },
    {
      key: "actor",
      header: "Administrator",
      render: (row) => row.actorEmail || "System",
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Inventory Management"
        description="Monitor per-SKU physical stock, active payment reservations, available sellable stock, and audited movement history."
      />

      <div className="admin-tabs-bar" role="tablist" aria-label="Inventory views">
        <button type="button" role="tab" aria-selected={tab === "stock"} className="admin-tab-btn" onClick={() => setTab("stock")}>
          <Boxes size={15} aria-hidden="true" />
          <span>SKU Stock Levels</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "movements"} className="admin-tab-btn" onClick={() => setTab("movements")}>
          <History size={15} aria-hidden="true" />
          <span>Stock Movement History ({movements.length})</span>
        </button>
      </div>

      {tab === "stock" ? (
        <AdminSectionPanel>
          <AdminToolbar
            left={
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", flex: 1 }}>
                <div style={{ position: "relative", minWidth: "220px", flex: "1 1 240px" }}>
                  <Search size={15} style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search SKU or product"
                    placeholder="Search SKU or product name..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      void loadStock(e.target.value, brandId, statusFilter, 1);
                    }}
                    className="admin-input"
                    style={{ paddingLeft: "2.2rem", minHeight: "2.3rem", fontSize: "0.86rem" }}
                  />
                </div>
                <select
                  aria-label="Filter by brand"
                  value={brandId}
                  onChange={(e) => {
                    setBrandId(e.target.value);
                    void loadStock(search, e.target.value, statusFilter, 1);
                  }}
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
                  aria-label="Filter by stock status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    void loadStock(search, brandId, e.target.value, 1);
                  }}
                  className="admin-input"
                  style={{ width: "auto", minHeight: "2.3rem", fontSize: "0.84rem" }}
                >
                  <option value="">All statuses</option>
                  <option value="IN_STOCK">In stock</option>
                  <option value="LOW_STOCK">Low stock</option>
                  <option value="OUT_OF_STOCK">Out of stock</option>
                  <option value="UNCONFIGURED">Unconfigured</option>
                </select>
              </div>
            }
          />

          {loading ? (
            <p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading SKU inventory...</p>
          ) : items.length === 0 ? (
            <AdminEmptyState
              icon={<Boxes size={20} />}
              title={search.trim() || brandId || statusFilter ? "No matching SKUs" : "No SKUs in inventory"}
              description={search.trim() || brandId || statusFilter
                ? "Adjust your search or stock filter."
                : "Product variants will appear here once they are added to the catalogue."}
            />
          ) : (
            <>
              <AdminDataTable columns={stockColumns} rows={items} rowKey={(r) => r.variantId} caption="SKU inventory table" />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.85rem", fontSize: "0.82rem", color: "var(--admin-muted)" }}>
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} SKUs)
                </span>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <AdminButton size="sm" variant="secondary" disabled={pagination.page <= 1} onClick={() => void loadStock(search, brandId, statusFilter, pagination.page - 1)}>
                    Previous
                  </AdminButton>
                  <AdminButton size="sm" variant="secondary" disabled={pagination.page >= pagination.totalPages} onClick={() => void loadStock(search, brandId, statusFilter, pagination.page + 1)}>
                    Next
                  </AdminButton>
                </div>
              </div>
            </>
          )}
        </AdminSectionPanel>
      ) : (
        <AdminSectionPanel title="Audited Inventory Movement Ledger">
          {movements.length === 0 ? (
            <AdminEmptyState icon={<History size={20} />} title="No inventory movements recorded yet" description="Stock increases, decreases, recounts, and order allocations appear here." />
          ) : (
            <AdminDataTable columns={movementColumns} rows={movements} rowKey={(r) => r.id} caption="Inventory movement history table" />
          )}
        </AdminSectionPanel>
      )}

      <AdminModalDialog
        open={adjustTarget !== null}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.sku ?? ""}`}
        description={`Active checkout reservations: ${adjustTarget?.reservedQuantity ?? 0} unit(s). Stock cannot be reduced below active reservations.`}
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </AdminButton>
            <AdminButton variant="primary" disabled={saving} onClick={() => void submitAdjust()}>
              {saving ? "Recording..." : "Save adjustment"}
            </AdminButton>
          </>
        }
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminSelect
            id="inv-modal-mode"
            label="Adjustment action"
            value={mode}
            onChange={(e) => setMode(e.target.value as AdminInventoryAdjustmentMode)}
            options={[
              { value: "INCREASE", label: "Increase stock (+ units)" },
              { value: "DECREASE", label: "Decrease stock (- units)" },
              { value: "SET_COUNT", label: "Set physical stock count (reconciliation)" },
            ]}
          />
          <div className="admin-form-grid-2">
            <AdminNumberInput
              id="inv-modal-qty"
              label={mode === "SET_COUNT" ? "Physical count" : "Units"}
              min={mode === "SET_COUNT" ? "0" : "1"}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <AdminNumberInput
              id="inv-modal-threshold"
              label="Low-stock threshold (optional)"
              min="0"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </div>
          <AdminSelect
            id="inv-modal-reason"
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as AdminInventoryReasonCode)}
            options={adminInventoryReasons.map((r) => ({ value: r.value, label: r.label }))}
          />
          <AdminSwitch
            id="inv-modal-manage"
            label="Enable tracked stock management for this SKU"
            checked={enableManage}
            onChange={setEnableManage}
          />
          <AdminTextarea id="inv-modal-notes" label="Notes (optional)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </AdminModalDialog>
    </div>
  );
}
