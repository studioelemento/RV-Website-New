"use client";

import { normalizeCatalogueSlug, type AdminCategoryDto } from "@shared/admin-catalogue";
import { Archive, Edit3, FolderTree, Plus, RotateCcw, Search } from "lucide-react";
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
  AdminTextInput,
  AdminTextarea,
  AdminToolbar,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";

type CategoriesViewProps = {
  initialItems: AdminCategoryDto[];
  canManage: boolean;
};

export function CategoriesView({ initialItems, canManage }: CategoriesViewProps) {
  const { pushToast } = useAdminToast();
  const [items, setItems] = useState<AdminCategoryDto[]>(initialItems);
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategoryDto | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AdminCategoryDto | null>(null);
  const [reassignId, setReassignId] = useState("");

  const reload = useCallback(async (q = search, showArch = includeArchived) => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("search", q.trim());
    if (showArch) qs.set("includeArchived", "1");
    const res = await fetch(`/api/catalogue/categories?${qs.toString()}`, { cache: "no-store" });
    const body = (await res.json()) as { ok?: boolean; data?: { items?: AdminCategoryDto[] } };
    if (res.ok && body.ok && body.data?.items) {
      setItems(body.data.items);
    }
  }, [search, includeArchived]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSlug("");
    setDescription("");
    setParentId("");
    setDisplayOrder("0");
    setModalOpen(true);
  }

  function openEdit(cat: AdminCategoryDto) {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description);
    setParentId(cat.parentId ?? "");
    setDisplayOrder(String(cat.displayOrder));
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const endpoint = editing ? `/api/catalogue/categories/${encodeURIComponent(editing.id)}` : "/api/catalogue/categories";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          description,
          parentId: parentId || null,
          displayOrder: Number(displayOrder || 0),
          isActive: editing?.isActive ?? true,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Failed to save category", tone: "danger" });
        return;
      }
      pushToast({ title: editing ? "Category updated" : "Category created", tone: "success" });
      setModalOpen(false);
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusAction(cat: AdminCategoryDto, action: "archive" | "restore", reassignTargetId?: string) {
    setSaving(true);
    try {
      const res = await fetch(`/api/catalogue/categories/${encodeURIComponent(cat.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reassignToCategoryId: reassignTargetId || null }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Status update failed", tone: "danger" });
        return;
      }
      pushToast({ title: action === "archive" ? `Archived ${cat.name}` : `Restored ${cat.name}`, tone: "success" });
      setArchiveTarget(null);
      await reload();
    } finally {
      setSaving(false);
    }
  }

  const columns: AdminTableColumn<AdminCategoryDto>[] = [
    {
      key: "name",
      header: "Category",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--admin-navy)" }}>
            {row.parentName ? `${row.parentName} › ` : ""}
            {row.name}
          </strong>
          <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>/{row.slug}</div>
        </div>
      ),
    },
    {
      key: "order",
      header: "Order",
      align: "right",
      render: (row) => row.displayOrder,
    },
    {
      key: "products",
      header: "Products",
      align: "right",
      render: (row) => row.productCount,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <AdminStatusBadge tone={row.isActive ? "success" : "neutral"}>
          {row.isActive ? "Active" : "Archived"}
        </AdminStatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) =>
        canManage ? (
          <div style={{ display: "inline-flex", gap: "0.25rem" }}>
            <AdminButton size="sm" variant="ghost" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)}>
              <Edit3 size={15} aria-hidden="true" />
            </AdminButton>
            {row.isActive ? (
              row.slug !== "fmcg" ? (
                <AdminButton
                  size="sm"
                  variant="ghost"
                  aria-label={`Archive ${row.name}`}
                  onClick={() => {
                    setArchiveTarget(row);
                    setReassignId("");
                  }}
                >
                  <Archive size={15} aria-hidden="true" />
                </AdminButton>
              ) : null
            ) : (
              <AdminButton size="sm" variant="ghost" aria-label={`Restore ${row.name}`} onClick={() => void handleStatusAction(row, "restore")}>
                <RotateCcw size={15} aria-hidden="true" />
              </AdminButton>
            )}
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Categories"
        description="Manage store taxonomy, parent/child hierarchy, display ordering, and safe product reassignment."
        actions={
          canManage ? (
            <AdminButton variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              <span>Add Category</span>
            </AdminButton>
          ) : null
        }
      />

      <AdminSectionPanel>
        <AdminToolbar
          left={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", alignItems: "center", flex: 1 }}>
              <div style={{ position: "relative", minWidth: "220px", flex: "1 1 240px" }}>
                <Search size={15} style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search categories"
                  placeholder="Search category name or slug..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    void reload(e.target.value, includeArchived);
                  }}
                  className="admin-input"
                  style={{ paddingLeft: "2.2rem", minHeight: "2.3rem", fontSize: "0.86rem" }}
                />
              </div>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.84rem" }}>
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => {
                    setIncludeArchived(e.target.checked);
                    void reload(search, e.target.checked);
                  }}
                />
                Show archived
              </label>
            </div>
          }
        />

        {items.length === 0 ? (
          <AdminEmptyState icon={<FolderTree size={20} />} title="No categories found" description="Create a category or clear your search filter." />
        ) : (
          <AdminDataTable columns={columns} rows={items} rowKey={(r) => r.id} caption="Product categories table" />
        )}
      </AdminSectionPanel>

      <AdminModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Category — ${editing.name}` : "Add Category"}
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton variant="primary" disabled={saving} onClick={() => void handleSave()}>
              {saving ? "Saving..." : "Save category"}
            </AdminButton>
          </>
        }
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminTextInput
            id="cat-name"
            label="Category name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!editing) setSlug(normalizeCatalogueSlug(e.target.value));
            }}
          />
          <AdminTextInput id="cat-slug" label="Slug" required value={slug} onChange={(e) => setSlug(e.target.value)} />
          <div className="admin-form-grid-2">
            <AdminSelect
              id="cat-parent"
              label="Parent category (optional)"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              options={[
                { value: "", label: "Top-level category" },
                ...items
                  .filter((c) => c.id !== editing?.id && c.isActive)
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            <AdminNumberInput id="cat-order" label="Display order" min="0" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </div>
          <AdminTextarea id="cat-desc" label="Description (optional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </AdminModalDialog>

      <AdminModalDialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title={`Archive category "${archiveTarget?.name ?? ""}"?`}
        description={
          archiveTarget && archiveTarget.productCount > 0
            ? `${archiveTarget.productCount} product(s) currently link here. Optionally reassign them to another active category below, or archive while preserving historical links.`
            : "Archived categories remain preserved in the database and hidden from public navigation."
        }
        size="sm"
        footer={
          <>
            <AdminButton variant="secondary" size="sm" onClick={() => setArchiveTarget(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="destructive"
              size="sm"
              loading={saving}
              onClick={() => archiveTarget && void handleStatusAction(archiveTarget, "archive", reassignId)}
            >
              Archive category
            </AdminButton>
          </>
        }
      >
        {archiveTarget && archiveTarget.productCount > 0 ? (
          <AdminSelect
            id="cat-reassign-target"
            label="Reassign linked products to (optional)"
            value={reassignId}
            onChange={(e) => setReassignId(e.target.value)}
            options={[
              { value: "", label: "Keep existing product links (archive only)" },
              ...items
                .filter((c) => c.id !== archiveTarget.id && c.isActive)
                .map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        ) : (
          <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--admin-text)" }}>
            Confirm archiving this category. You can restore it at any time.
          </p>
        )}
      </AdminModalDialog>
    </div>
  );
}
