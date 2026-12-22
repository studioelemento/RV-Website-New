"use client";

import { normalizeCatalogueSlug, type AdminBrandDto, type AdminMediaSourceType } from "@shared/admin-catalogue";
import { Archive, Edit3, ImagePlus, Plus, RotateCcw, Search, Tag } from "lucide-react";
import { useCallback, useState } from "react";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminDataTable,
  AdminEmptyState,
  AdminModalDialog,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminTextInput,
  AdminTextarea,
  AdminToolbar,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";
import { MediaPickerModal } from "./media-picker-modal";

type BrandsViewProps = {
  initialItems: AdminBrandDto[];
  canManage: boolean;
  canUploadMedia: boolean;
};

export function BrandsView({ initialItems, canManage, canUploadMedia }: BrandsViewProps) {
  const { pushToast } = useAdminToast();
  const [items, setItems] = useState<AdminBrandDto[]>(initialItems);
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBrandDto | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [logoSource, setLogoSource] = useState<AdminMediaSourceType | null>(null);
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [logoAlt, setLogoAlt] = useState("");
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AdminBrandDto | null>(null);

  const reload = useCallback(async (q = search, showArch = includeArchived) => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("search", q.trim());
    if (showArch) qs.set("includeArchived", "1");
    const res = await fetch(`/api/catalogue/brands?${qs.toString()}`, { cache: "no-store" });
    const body = (await res.json()) as { ok?: boolean; data?: { items?: AdminBrandDto[] } };
    if (res.ok && body.ok && body.data?.items) {
      setItems(body.data.items);
    }
  }, [search, includeArchived]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSlug("");
    setDescription("");
    setLogoSource(null);
    setLogoKey(null);
    setLogoAlt("");
    setModalOpen(true);
  }

  function openEdit(brand: AdminBrandDto) {
    setEditing(brand);
    setName(brand.name);
    setSlug(brand.slug);
    setDescription(brand.description);
    setLogoSource(brand.logoSource);
    setLogoKey(brand.logoKey);
    setLogoAlt(brand.logoAlt);
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const endpoint = editing ? `/api/catalogue/brands/${encodeURIComponent(editing.id)}` : "/api/catalogue/brands";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          description,
          logoSource,
          logoKey,
          logoAlt,
          isActive: editing?.isActive ?? true,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Failed to save brand", tone: "danger" });
        return;
      }
      pushToast({ title: editing ? "Brand updated" : "Brand created", tone: "success" });
      setModalOpen(false);
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusAction(brand: AdminBrandDto, action: "archive" | "restore") {
    setSaving(true);
    try {
      const res = await fetch(`/api/catalogue/brands/${encodeURIComponent(brand.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        pushToast({ title: body.error?.message || "Status update failed", tone: "danger" });
        return;
      }
      pushToast({ title: action === "archive" ? `Archived ${brand.name}` : `Restored ${brand.name}`, tone: "success" });
      setArchiveTarget(null);
      await reload();
    } finally {
      setSaving(false);
    }
  }

  const columns: AdminTableColumn<AdminBrandDto>[] = [
    {
      key: "name",
      header: "Brand",
      render: (row) => {
        const preview = resolveAdminAssetPreviewUrl(row.logoUrl);
        return (
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                border: "1px solid var(--admin-border)",
                background: "var(--admin-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={row.logoAlt || row.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
              ) : (
                <Tag size={15} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
              )}
            </div>
            <div>
              <strong style={{ color: "var(--admin-navy)" }}>{row.name}</strong>
              <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>/{row.slug}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: "products",
      header: "Linked Products",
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
              <AdminButton size="sm" variant="ghost" aria-label={`Archive ${row.name}`} onClick={() => setArchiveTarget(row)}>
                <Archive size={15} aria-hidden="true" />
              </AdminButton>
            ) : (
              <AdminButton size="sm" variant="ghost" aria-label={`Restore ${row.name}`} onClick={() => void handleStatusAction(row, "restore")}>
                <RotateCcw size={15} aria-hidden="true" />
              </AdminButton>
            )}
          </div>
        ) : null,
    },
  ];

  const modalLogoPreview = resolveAdminAssetPreviewUrl(
    logoSource === "BACKEND_MEDIA" && logoKey ? `/media/catalogue/${logoKey}` : logoKey,
  );

  return (
    <div>
      <AdminPageHeader
        title="Brands"
        description="Manage verified RV Brothers consumer brands, logos, descriptions, and product counts."
        actions={
          canManage ? (
            <AdminButton variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              <span>Add Brand</span>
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
                  aria-label="Search brands"
                  placeholder="Search brand name or slug..."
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
          <AdminEmptyState icon={<Tag size={20} />} title="No brands found" description="Create a brand or adjust your filter." />
        ) : (
          <AdminDataTable columns={columns} rows={items} rowKey={(r) => r.id} caption="Product brands table" />
        )}
      </AdminSectionPanel>

      <AdminModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Brand — ${editing.name}` : "Add Brand"}
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton variant="primary" disabled={saving} onClick={() => void handleSave()}>
              {saving ? "Saving..." : "Save brand"}
            </AdminButton>
          </>
        }
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminTextInput
            id="brand-name"
            label="Brand name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!editing) setSlug(normalizeCatalogueSlug(e.target.value));
            }}
          />
          <AdminTextInput id="brand-slug" label="Slug" required value={slug} onChange={(e) => setSlug(e.target.value)} />
          <AdminTextarea id="brand-desc" label="Description (optional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.65rem" }}>
            {modalLogoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={modalLogoPreview} alt={logoAlt || name} style={{ width: "52px", height: "52px", objectFit: "contain", borderRadius: "8px", border: "1px solid var(--admin-border)" }} />
            ) : null}
            <AdminButton variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
              <ImagePlus size={14} aria-hidden="true" />
              <span>{modalLogoPreview ? "Change brand logo" : "Select / upload brand logo"}</span>
            </AdminButton>
            {logoKey ? (
              <AdminButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLogoSource(null);
                  setLogoKey(null);
                  setLogoAlt("");
                }}
              >
                Clear logo
              </AdminButton>
            ) : null}
          </div>
          {logoKey ? (
            <AdminTextInput id="brand-logo-alt" label="Logo alternative text" value={logoAlt} onChange={(e) => setLogoAlt(e.target.value)} />
          ) : null}
        </div>
      </AdminModalDialog>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Select brand logo"
        canUpload={canUploadMedia}
        onSelect={(asset) => {
          setLogoSource(asset.source);
          setLogoKey(asset.storageKey);
          setLogoAlt(logoAlt || asset.alt);
        }}
      />

      <AdminConfirmationDialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && void handleStatusAction(archiveTarget, "archive")}
        title={`Archive brand "${archiveTarget?.name ?? ""}"?`}
        message="Brands with currently published products cannot be archived. Existing draft/archived relationships remain intact."
        confirmLabel="Archive brand"
        confirmTone="destructive"
        loading={saving}
      />
    </div>
  );
}
