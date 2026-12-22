"use client";

import { normalizeCatalogueSlug, type AdminCatalogueAttributeDto } from "@shared/admin-catalogue";
import { ArrowDown, ArrowUp, Edit3, Plus, Sliders, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminModalDialog,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminSwitch,
  AdminTextInput,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";

type AttributesViewProps = {
  initialItems: AdminCatalogueAttributeDto[];
  canManage: boolean;
};

export function AttributesView({ initialItems, canManage }: AttributesViewProps) {
  const { pushToast } = useAdminToast();
  const [items, setItems] = useState<AdminCatalogueAttributeDto[]>(initialItems);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCatalogueAttributeDto | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [values, setValues] = useState<{ id?: string; label: string; slug: string; isActive: boolean; inUseCount?: number }[]>([]);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const res = await fetch("/api/catalogue/attributes?includeArchived=1", { cache: "no-store" });
    const body = (await res.json()) as { ok?: boolean; data?: { items?: AdminCatalogueAttributeDto[] } };
    if (res.ok && body.ok && body.data?.items) {
      setItems(body.data.items);
    }
  }, []);

  function openCreate() {
    setEditing(null);
    setName("");
    setSlug("");
    setIsActive(true);
    setValues([{ label: "", slug: "", isActive: true, inUseCount: 0 }]);
    setModalOpen(true);
  }

  function openEdit(attr: AdminCatalogueAttributeDto) {
    setEditing(attr);
    setName(attr.name);
    setSlug(attr.slug);
    setIsActive(attr.isActive);
    setValues(
      attr.values.map((v) => ({
        id: v.id,
        label: v.label,
        slug: v.slug,
        isActive: v.isActive,
        inUseCount: v.inUseCount,
      })),
    );
    setModalOpen(true);
  }

  function moveValue(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= values.length) return;
    setValues((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const endpoint = editing ? `/api/catalogue/attributes/${encodeURIComponent(editing.id)}` : "/api/catalogue/attributes";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, isActive, values }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Failed to save attribute", tone: "danger" });
        return;
      }
      pushToast({ title: editing ? "Attribute updated" : "Attribute created", tone: "success" });
      setModalOpen(false);
      await reload();
    } finally {
      setSaving(false);
    }
  }

  const columns: AdminTableColumn<AdminCatalogueAttributeDto>[] = [
    {
      key: "name",
      header: "Attribute",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--admin-navy)" }}>{row.name}</strong>
          <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>key: {row.slug}</div>
        </div>
      ),
    },
    {
      key: "values",
      header: "Option Values",
      render: (row) => (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
          {row.values.map((v) => (
            <AdminStatusBadge key={v.id} tone={v.isActive ? "info" : "neutral"}>
              {v.label}
              {v.inUseCount > 0 ? ` (${v.inUseCount})` : ""}
            </AdminStatusBadge>
          ))}
        </div>
      ),
    },
    {
      key: "usage",
      header: "Products Using",
      align: "right",
      render: (row) => row.inUseProductCount,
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
          <AdminButton size="sm" variant="ghost" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)}>
            <Edit3 size={15} aria-hidden="true" />
          </AdminButton>
        ) : null,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Product Attributes"
        description="Define reusable variation dimensions and ordered option values. Values referenced by existing SKUs are protected from accidental deletion."
        actions={
          canManage ? (
            <AdminButton variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              <span>Add Attribute</span>
            </AdminButton>
          ) : null
        }
      />

      <AdminSectionPanel>
        {items.length === 0 ? (
          <AdminEmptyState icon={<Sliders size={20} />} title="No attributes defined" description="Create an attribute like Pack Size to use on variable products." />
        ) : (
          <AdminDataTable columns={columns} rows={items} rowKey={(r) => r.id} caption="Reusable product attributes" />
        )}
      </AdminSectionPanel>

      <AdminModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Attribute — ${editing.name}` : "Add Reusable Attribute"}
        size="lg"
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton variant="primary" disabled={saving} onClick={() => void handleSave()}>
              {saving ? "Saving..." : "Save attribute"}
            </AdminButton>
          </>
        }
      >
        <div style={{ display: "grid", gap: "0.9rem" }}>
          <div className="admin-form-grid-2">
            <AdminTextInput
              id="attr-name"
              label="Attribute name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editing) setSlug(normalizeCatalogueSlug(e.target.value));
              }}
            />
            <AdminTextInput
              id="attr-slug"
              label="Attribute key / slug"
              required
              disabled={Boolean(editing && editing.inUseProductCount > 0)}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
          </div>

          <AdminSwitch id="attr-active" label="Active for variable products" checked={isActive} onChange={setIsActive} />

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <strong style={{ fontSize: "0.86rem", color: "var(--admin-navy)" }}>Ordered option values</strong>
            <AdminButton
              size="sm"
              variant="secondary"
              onClick={() => setValues((p) => [...p, { label: "", slug: "", isActive: true, inUseCount: 0 }])}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add option</span>
            </AdminButton>
          </div>

          <div style={{ display: "grid", gap: "0.5rem" }}>
            {values.map((val, idx) => (
              <div
                key={idx}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) auto",
                  gap: "0.45rem",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  aria-label={`Value label ${idx + 1}`}
                  placeholder="Label (e.g. Pack of 10 cans)"
                  value={val.label}
                  onChange={(e) => {
                    const nextLabel = e.target.value;
                    setValues((prev) => {
                      const next = [...prev];
                      next[idx] = {
                        ...next[idx],
                        label: nextLabel,
                        slug: val.inUseCount ? next[idx].slug : normalizeCatalogueSlug(nextLabel),
                      };
                      return next;
                    });
                  }}
                  className="admin-input"
                />
                <input
                  type="text"
                  aria-label={`Value slug ${idx + 1}`}
                  placeholder="slug"
                  disabled={Boolean(val.inUseCount && val.inUseCount > 0)}
                  value={val.slug}
                  onChange={(e) => {
                    const nextSlug = e.target.value;
                    setValues((prev) => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], slug: nextSlug };
                      return next;
                    });
                  }}
                  className="admin-input"
                />
                <div style={{ display: "inline-flex", gap: "0.2rem", alignItems: "center" }}>
                  <AdminButton size="sm" variant="ghost" disabled={idx === 0} onClick={() => moveValue(idx, -1)} aria-label="Move value up">
                    <ArrowUp size={14} aria-hidden="true" />
                  </AdminButton>
                  <AdminButton size="sm" variant="ghost" disabled={idx === values.length - 1} onClick={() => moveValue(idx, 1)} aria-label="Move value down">
                    <ArrowDown size={14} aria-hidden="true" />
                  </AdminButton>
                  {val.inUseCount && val.inUseCount > 0 ? (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      title={val.isActive ? "In use — click to archive/unarchive" : "Archived"}
                      onClick={() =>
                        setValues((prev) => {
                          const next = [...prev];
                          next[idx] = { ...next[idx], isActive: !next[idx].isActive };
                          return next;
                        })
                      }
                    >
                      {val.isActive ? "Archive" : "Restore"}
                    </AdminButton>
                  ) : (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={values.length <= 1}
                      aria-label={`Remove option ${idx + 1}`}
                      onClick={() => setValues((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </AdminButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
}
