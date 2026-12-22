"use client";

import type { AdminMediaAssetDto } from "@shared/admin-catalogue";
import { Check, ImagePlus, Trash2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import {
  AdminButton,
  AdminEmptyState,
  AdminModalDialog,
  AdminStatusBadge,
  AdminTextInput,
  useAdminToast,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";

type MediaPickerModalProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  canUpload?: boolean;
  canDelete?: boolean;
  onSelect: (asset: AdminMediaAssetDto) => void;
};

export function MediaPickerModal({
  open,
  onClose,
  title = "Select or upload product image",
  canUpload = true,
  canDelete = true,
  onSelect,
}: MediaPickerModalProps) {
  const { pushToast } = useAdminToast();
  const [assets, setAssets] = useState<AdminMediaAssetDto[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadAlt, setUploadAlt] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAssets = useCallback(async (q: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = q.trim() ? `?search=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/catalogue/media${qs}`, { cache: "no-store" });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { items?: AdminMediaAssetDto[] };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !Array.isArray(body.data?.items)) {
        setErrorMsg(body.error?.message || "Failed to load media assets.");
        return;
      }
      setAssets(body.data.items);
    } catch {
      setErrorMsg("Unable to reach media library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    fetch(`/api/catalogue/media${qs}`, { cache: "no-store" })
      .then((res) => res.json().then((body) => ({ res, body })))
      .then(({ res, body }: {
        res: Response;
        body: { ok?: boolean; data?: { items?: AdminMediaAssetDto[] }; error?: { message?: string } };
      }) => {
        if (cancelled) return;
        if (!res.ok || body.ok !== true || !Array.isArray(body.data?.items)) {
          setErrorMsg(body.error?.message || "Failed to load media assets.");
          return;
        }
        setAssets(body.data.items);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Unable to reach media library.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, search]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (uploadAlt.trim()) {
        form.append("alt", uploadAlt.trim());
      }
      const res = await fetch("/api/catalogue/media", {
        method: "POST",
        body: form,
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { asset?: AdminMediaAssetDto; deduplicated?: boolean };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !body.data?.asset) {
        setErrorMsg(body.error?.message || "Image upload failed.");
        return;
      }
      pushToast({
        title: body.data.deduplicated ? "Existing identical image reused" : "Image uploaded",
        description: body.data.asset.originalFilename,
        tone: "success",
      });
      setUploadAlt("");
      await loadAssets(search);
      onSelect(body.data.asset);
      onClose();
    } catch {
      setErrorMsg("Network error while uploading image.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteOrArchive(asset: AdminMediaAssetDto) {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/catalogue/media/${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { action?: string };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true) {
        setErrorMsg(body.error?.message || "Could not remove asset.");
        return;
      }
      pushToast({
        title: body.data?.action === "archived" ? "Referenced media archived" : "Unreferenced upload deleted",
        tone: "info",
      });
      await loadAssets(search);
    } catch {
      setErrorMsg("Network error updating media asset.");
    }
  }

  return (
    <AdminModalDialog
      open={open}
      onClose={onClose}
      title={title}
      description="Choose an existing verified packaging image or upload a new JPEG, PNG, WebP, or AVIF asset (max 5 MB, 64–4096 px)."
      size="lg"
      footer={
        <AdminButton variant="secondary" onClick={onClose}>
          Close
        </AdminButton>
      }
    >
      <div style={{ display: "grid", gap: "1rem" }}>
        {errorMsg ? (
          <div role="alert" className="admin-alert admin-alert-error">
            <X size={16} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {canUpload ? (
          <div
            style={{
              padding: "0.85rem",
              border: "1px dashed var(--admin-border)",
              borderRadius: "10px",
              background: "var(--admin-bg)",
              display: "grid",
              gap: "0.65rem",
            }}
          >
            <div className="admin-form-grid-2">
              <AdminTextInput
                id="media-upload-alt"
                label="Alternative text (optional)"
                placeholder="Descriptive alt text for uploaded image"
                value={uploadAlt}
                onChange={(e) => setUploadAlt(e.target.value)}
                disabled={uploading}
              />
              <div className="admin-field">
                <label className="admin-label" htmlFor="media-upload-file">
                  Upload image file
                </label>
                <label
                  htmlFor="media-upload-file"
                  className="admin-btn admin-btn-primary admin-btn-sm"
                  style={{ cursor: uploading ? "wait" : "pointer", width: "fit-content" }}
                >
                  <Upload size={15} aria-hidden="true" />
                  <span>{uploading ? "Uploading & validating..." : "Choose image file"}</span>
                </label>
                <input
                  id="media-upload-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => void handleFileChange(e)}
                  disabled={uploading}
                  className="sr-only"
                />
              </div>
            </div>
          </div>
        ) : null}

        <AdminTextInput
          id="media-library-search"
          label="Search media assets"
          placeholder="Search filename or alt text..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {loading ? (
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--admin-muted)" }}>
            Loading media library...
          </p>
        ) : assets.length === 0 ? (
          <AdminEmptyState
            icon={<ImagePlus size={20} />}
            title="No matching images"
            description="Upload a product photograph or clear your search filter."
          />
        ) : (
          <div className="admin-media-grid" style={{ maxHeight: "22rem", overflowY: "auto", paddingRight: "0.2rem" }}>
            {assets.map((asset) => {
              const previewUrl = resolveAdminAssetPreviewUrl(asset.url);
              return (
                <div key={asset.id} className="admin-media-card">
                  <div
                    style={{
                      height: "110px",
                      background: "var(--admin-bg)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      borderBottom: "1px solid var(--admin-border)",
                    }}
                  >
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt={asset.alt}
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                      />
                    ) : null}
                  </div>
                  <div style={{ padding: "0.55rem", display: "grid", gap: "0.35rem", flex: 1 }}>
                    <span
                      style={{
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        color: "var(--admin-navy)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={asset.originalFilename}
                    >
                      {asset.originalFilename}
                    </span>
                    <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap" }}>
                      <AdminStatusBadge tone={asset.source === "WEBSITE_PUBLIC" ? "info" : "neutral"}>
                        {asset.source === "WEBSITE_PUBLIC" ? "Packaging" : "Uploaded"}
                      </AdminStatusBadge>
                      {asset.referenceCount > 0 ? (
                        <AdminStatusBadge tone="success">{asset.referenceCount} ref</AdminStatusBadge>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", gap: "0.35rem", marginTop: "auto", paddingTop: "0.25rem" }}>
                      <AdminButton
                        variant="primary"
                        size="sm"
                        style={{ flex: 1 }}
                        onClick={() => {
                          onSelect(asset);
                          onClose();
                        }}
                      >
                        <Check size={14} aria-hidden="true" />
                        <span>Select</span>
                      </AdminButton>
                      {canDelete && asset.source === "BACKEND_MEDIA" ? (
                        <AdminButton
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${asset.originalFilename}`}
                          onClick={() => void handleDeleteOrArchive(asset)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </AdminButton>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminModalDialog>
  );
}
