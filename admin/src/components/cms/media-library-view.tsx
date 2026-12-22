"use client";

import { useEffect, useState } from "react";
import { Archive, Image as ImageIcon, Lock, RefreshCw, Search, Upload } from "lucide-react";
import type { MediaLibraryAssetDto } from "@shared/cms";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Props = { canManage?: boolean };

export function MediaLibraryView({ canManage = true }: Props) {
  const [items, setItems] = useState<MediaLibraryAssetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [scope, setScope] = useState("ALL");
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [uploadScope, setUploadScope] = useState<"WEBSITE" | "CATALOGUE">("WEBSITE");
  const [file, setFile] = useState<File | null>(null);

  async function load(nextScope = scope, nextSearch = search, nextArchived = includeArchived) {
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams();
    if (nextScope !== "ALL") sp.set("scope", nextScope);
    if (nextSearch.trim()) sp.set("search", nextSearch.trim());
    if (nextArchived) sp.set("includeArchived", "1");
    try {
      const res = await fetch(`/api/cms/media?${sp.toString()}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { items?: MediaLibraryAssetDto[] }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Unable to load media library.");
        return;
      }
      setItems(json.data?.items ?? []);
    } catch {
      setError("Network error loading media library.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/cms/media", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: { items?: MediaLibraryAssetDto[] }; error?: { message?: string } };
        if (!ok || !p.ok) setError(p.error?.message ?? "Unable to load media library.");
        else setItems(p.data?.items ?? []);
      })
      .catch(() => { if (active) setError("Network error loading media library."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a JPEG, PNG, WebP, or AVIF image file first.");
      return;
    }
    setUploading(true);
    setError(null);
    setNotice(null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("alt", alt);
    fd.append("caption", caption);
    fd.append("scope", uploadScope);
    try {
      const res = await fetch("/api/cms/media", { method: "POST", body: fd });
      const json = (await res.json()) as { ok?: boolean; data?: { deduplicated?: boolean }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Upload failed.");
        return;
      }
      setNotice(json.data?.deduplicated ? "Identical file detected (SHA-256 deduplicated)." : "Image verified and stored securely outside build directory.");
      setFile(null);
      setAlt("");
      setCaption("");
      await load();
    } catch {
      setError("Network error uploading media.");
    } finally {
      setUploading(false);
    }
  }

  async function handleArchive(asset: MediaLibraryAssetDto) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/cms/media?id=${encodeURIComponent(asset.id)}`, { method: "DELETE" });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) {
      setError(json.error?.message ?? "Unable to archive media asset.");
      return;
    }
    setNotice(`Archived "${asset.originalName}".`);
    await load();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Media Library"
        description="Unified website and catalogue image storage with magic-byte verification, SHA-256 deduplication, and reference-locked archiving."
        actions={
          <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => load()} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div> : null}

      {canManage ? (
        <AdminSectionPanel title="Upload New Image" description="Permitted formats: JPEG, PNG, WebP, AVIF (max 5 MB). SVG and HTML files are blocked server-side.">
          <form onSubmit={handleUpload} className="grid gap-3 md:grid-cols-4">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs text-[#171B1E]"
            />
            <input
              type="text"
              placeholder="Alt text (accessibility)"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#171B1E]"
            />
            <select
              value={uploadScope}
              onChange={(e) => setUploadScope(e.target.value as "WEBSITE" | "CATALOGUE")}
              className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#171B1E]"
            >
              <option value="WEBSITE">Website Scope</option>
              <option value="CATALOGUE">Catalogue Scope</option>
            </select>
            <AdminButton type="submit" variant="primary" size="sm" leftIcon={<Upload className="h-3.5 w-3.5" />} disabled={uploading}>
              {uploading ? "Uploading..." : "Upload Image"}
            </AdminButton>
          </form>
        </AdminSectionPanel>
      ) : null}

      <AdminSectionPanel title="Stored Assets" description={`${items.length} asset(s)`}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename or alt text..."
              className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-8 pr-3 text-xs text-[#171B1E]"
            />
          </div>
          <select
            value={scope}
            onChange={(e) => { setScope(e.target.value); load(e.target.value, search, includeArchived); }}
            className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
          >
            <option value="ALL">All Scopes</option>
            <option value="WEBSITE">Website</option>
            <option value="CATALOGUE">Catalogue</option>
          </select>
          <label className="flex items-center gap-1.5 px-2 text-xs text-[#475569]">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => { setIncludeArchived(e.target.checked); load(scope, search, e.target.checked); }}
            />
            Show archived
          </label>
          <AdminButton variant="secondary" size="sm" onClick={() => load(scope, search, includeArchived)}>Apply</AdminButton>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-[#64748B]">Loading media assets...</p>
        ) : items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] py-10 text-center text-sm text-[#64748B]">
            <ImageIcon className="mx-auto mb-2 h-6 w-6 text-[#94A3B8]" />
            No stored media assets match this filter.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((asset) => (
              <div key={asset.id} className="rounded-xl border border-[#E2E6EB] bg-white p-3.5 text-xs">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <AdminStatusBadge tone={asset.scope === "WEBSITE" ? "info" : "neutral"}>{asset.scope}</AdminStatusBadge>
                  {asset.archivedAt ? <AdminStatusBadge tone="warning">Archived</AdminStatusBadge> : null}
                </div>
                <div className="truncate font-semibold text-[#171B1E]" title={asset.originalName}>{asset.originalName}</div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
                  {asset.width}×{asset.height} · {(asset.sizeBytes / 1024).toFixed(1)} KB · {asset.mimeType}
                </div>
                <div className="mt-1 truncate text-[11px] text-[#475569]">Alt: {asset.altText || "—"}</div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                    {asset.usageCount > 0 ? <Lock className="h-3 w-3 text-amber-600" /> : null}
                    {asset.usageCount} usage(s)
                  </span>
                  {canManage && !asset.archivedAt ? (
                    <AdminButton
                      variant="secondary"
                      size="sm"
                      leftIcon={<Archive className="h-3 w-3" />}
                      disabled={asset.usageCount > 0}
                      onClick={() => handleArchive(asset)}
                    >
                      Archive
                    </AdminButton>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminSectionPanel>
    </div>
  );
}
