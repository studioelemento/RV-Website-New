"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Smartphone,
} from "lucide-react";
import type { CmsPageAdminDto, CmsPageSlug, CmsSectionDto, MediaLibraryAssetDto } from "@shared/cms";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

const CORPORATE_TABS: { slug: CmsPageSlug; label: string }[] = [
  { slug: "about", label: "About Us" },
  { slug: "businesses", label: "Businesses Overview" },
  { slug: "business-industrial", label: "Industrial Fasteners" },
  { slug: "business-toys", label: "Educational Toys" },
  { slug: "business-fmcg", label: "FMCG & Health" },
];

type Props = {
  mode: "homepage" | "corporate";
  canEdit?: boolean;
  websiteUrl?: string;
};

export function CmsPageEditorView({
  mode,
  canEdit = true,
  websiteUrl = "http://127.0.0.1:3000",
}: Props) {
  const [activeSlug, setActiveSlug] = useState<CmsPageSlug>(mode === "homepage" ? "home" : "about");
  const [page, setPage] = useState<CmsPageAdminDto | null>(null);
  const [sections, setSections] = useState<CmsSectionDto[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [previewInfo, setPreviewInfo] = useState<{ token: string; expiresAt: string; device: "desktop" | "mobile" } | null>(null);
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [rawJsonDraft, setRawJsonDraft] = useState("");
  const [mediaTargetField, setMediaTargetField] = useState<string | null>(null);
  const [mediaAssets, setMediaAssets] = useState<MediaLibraryAssetDto[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const payload = j as { ok?: boolean; data?: { page?: CmsPageAdminDto }; error?: { message?: string } };
        if (!ok || !payload.ok || !payload.data?.page) {
          setError(payload.error?.message ?? "Unable to load CMS page.");
          return;
        }
        setPage(payload.data.page);
        const sorted = [...payload.data.page.sections].sort((a, b) => a.displayOrder - b.displayOrder);
        setSections(sorted);
        const firstKey = sorted[0]?.sectionKey ?? "";
        setSelectedKey(firstKey);
        setRawJsonDraft(JSON.stringify(sorted[0]?.draftJson ?? {}, null, 2));
      })
      .catch(() => { if (active) setError("Network error loading CMS page."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [activeSlug]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const selected = sections.find((s) => s.sectionKey === selectedKey) ?? null;

  function applyHydratedPage(nextPage: CmsPageAdminDto) {
    setPage(nextPage);
    const sorted = [...nextPage.sections].sort((a, b) => a.displayOrder - b.displayOrder);
    setSections(sorted);
    const activeSec = sorted.find((s) => s.sectionKey === selectedKey) ?? sorted[0];
    if (activeSec) {
      setSelectedKey(activeSec.sectionKey);
      setRawJsonDraft(JSON.stringify(activeSec.draftJson, null, 2));
    }
    setDirty(false);
  }

  async function reloadPage() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { page?: CmsPageAdminDto }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.page) {
        setError(json.error?.message ?? "Unable to refresh page.");
        return;
      }
      applyHydratedPage(json.data.page);
    } catch {
      setError("Network error refreshing CMS page.");
    } finally {
      setLoading(false);
    }
  }

  function updateSectionField(sectionKey: string, field: string, value: unknown) {
    setSections((prev) =>
      prev.map((s) =>
        s.sectionKey === sectionKey ? { ...s, draftJson: { ...s.draftJson, [field]: value } } : s,
      ),
    );
    setDirty(true);
    setNotice(null);
  }

  function moveSection(index: number, delta: -1 | 1) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= sections.length) return;
    setSections((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy.map((s, idx) => ({ ...s, displayOrder: idx }));
    });
    setDirty(true);
    setNotice(null);
  }

  function toggleVisibility(sectionKey: string) {
    setSections((prev) =>
      prev.map((s) => (s.sectionKey === sectionKey ? { ...s, isVisible: !s.isVisible } : s)),
    );
    setDirty(true);
    setNotice(null);
  }

  function selectSection(sec: CmsSectionDto) {
    setSelectedKey(sec.sectionKey);
    setRawJsonDraft(JSON.stringify(sec.draftJson, null, 2));
    setError(null);
  }

  function applyRawJson() {
    if (!selected) return;
    try {
      const parsed = JSON.parse(rawJsonDraft) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setError("Structured JSON must be an object.");
        return;
      }
      setSections((prev) =>
        prev.map((s) =>
          s.sectionKey === selected.sectionKey ? { ...s, draftJson: parsed as Record<string, unknown> } : s,
        ),
      );
      setDirty(true);
      setError(null);
      setNotice("Structured section JSON applied to local draft. Click Save Draft to persist.");
    } catch {
      setError("Invalid JSON syntax. Fix syntax errors before applying.");
    }
  }

  async function openMediaPicker(fieldKey: string) {
    setMediaTargetField(fieldKey);
    try {
      const res = await fetch("/api/cms/media", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { items?: MediaLibraryAssetDto[] } };
      if (res.ok && json.ok) setMediaAssets(json.data?.items ?? []);
    } catch {
      setMediaAssets([]);
    }
  }

  async function handleSaveDraft() {
    if (!page) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedUpdatedAt: page.updatedAt,
          sections: sections.map((s, idx) => ({
            sectionKey: s.sectionKey,
            displayOrder: idx,
            isVisible: s.isVisible,
            draftJson: s.draftJson,
          })),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { page?: CmsPageAdminDto }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.page) {
        setError(json.error?.message ?? "Failed to save draft.");
        return;
      }
      applyHydratedPage(json.data.page);
      setNotice("Draft saved safely. Public website remains unchanged until published.");
    } catch {
      setError("Network error saving draft.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    if (!page) return;
    if (dirty) {
      setError("Save your pending draft changes before publishing.");
      return;
    }
    setPublishing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", note: publishNote || undefined }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { page?: CmsPageAdminDto }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.page) {
        setError(json.error?.message ?? "Failed to publish page.");
        return;
      }
      applyHydratedPage(json.data.page);
      setPublishNote("");
      setNotice(`Published version v${json.data.page.publishedVersion}. Live website now serves updated content without rebuilding.`);
    } catch {
      setError("Network error publishing page.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleRestoreVersion(version: number) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore", version }),
    });
    const json = (await res.json()) as { ok?: boolean; data?: { page?: CmsPageAdminDto }; error?: { message?: string } };
    if (!res.ok || !json.ok || !json.data?.page) {
      setError(json.error?.message ?? "Could not restore version.");
      return;
    }
    applyHydratedPage(json.data.page);
    setShowVersions(false);
    setNotice(`Restored v${version} into a new draft. Review and publish when ready.`);
  }

  async function handlePreview() {
    if (dirty) {
      setError("Save your draft before opening the rendered preview so the preview shows your latest edits.");
      return;
    }
    setError(null);
    const res = await fetch(`/api/cms/pages/${encodeURIComponent(activeSlug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview" }),
    });
    const json = (await res.json()) as { ok?: boolean; data?: { token?: string; expiresAt?: string }; error?: { message?: string } };
    if (!res.ok || !json.ok || !json.data?.token) {
      setError(json.error?.message ?? "Unable to generate preview link.");
      return;
    }
    setPreviewInfo({
      token: json.data.token,
      expiresAt: json.data.expiresAt ?? "",
      device: "desktop",
    });
  }

  const headerTitle = mode === "homepage" ? "Homepage Content" : "Corporate Pages";
  const headerDesc =
    mode === "homepage"
      ? "Structured section editor for all 8 approved homepage bands with draft/publish isolation and version history."
      : "Manage About Us, Businesses Overview, and all three division pages without source-code edits or rebuilds.";
  const previewUrl = previewInfo ? `${websiteUrl.replace(/\/+$/, "")}/cms-preview/${encodeURIComponent(previewInfo.token)}` : "";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={headerTitle}
        description={headerDesc}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dirty ? <AdminStatusBadge tone="warning">Unsaved Draft</AdminStatusBadge> : null}
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={reloadPage} disabled={loading}>
              Refresh
            </AdminButton>
            <AdminButton variant="secondary" size="sm" leftIcon={<History className="h-3.5 w-3.5" />} onClick={() => setShowVersions((v) => !v)} disabled={!page}>
              History ({page?.versions.length ?? 0})
            </AdminButton>
            <AdminButton variant="secondary" size="sm" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={handlePreview} disabled={!page}>
              Preview
            </AdminButton>
            {canEdit ? (
              <>
                <AdminButton variant="secondary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={handleSaveDraft} disabled={saving || !dirty}>
                  {saving ? "Saving..." : "Save Draft"}
                </AdminButton>
                <AdminButton variant="primary" size="sm" leftIcon={<Send className="h-3.5 w-3.5" />} onClick={handlePublish} disabled={publishing || !page || dirty}>
                  {publishing ? "Publishing..." : "Publish Live"}
                </AdminButton>
              </>
            ) : null}
          </div>
        }
      />

      {mode === "corporate" ? (
        <div className="flex flex-wrap gap-2 border-b border-[#E2E6EB] pb-3">
          {CORPORATE_TABS.map((tab) => {
            const active = activeSlug === tab.slug;
            return (
              <button
                key={tab.slug}
                type="button"
                onClick={() => {
                  if (dirty && !window.confirm("Discard unsaved draft changes before switching pages?")) return;
                  setLoading(true);
                  setError(null);
                  setNotice(null);
                  setDirty(false);
                  setPreviewInfo(null);
                  setActiveSlug(tab.slug);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#102B3F] text-white"
                    : "border border-[#E2E6EB] bg-white text-[#475569] hover:bg-[#F4F6F9]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {page ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E6EB] bg-white px-4 py-3 text-xs text-[#64748B]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-[#171B1E]">{page.title}</span>
            <AdminStatusBadge tone="success">Published v{page.publishedVersion}</AdminStatusBadge>
            <AdminStatusBadge tone={page.draftVersion > page.publishedVersion ? "warning" : "neutral"}>
              Draft v{page.draftVersion}
            </AdminStatusBadge>
            <span>Last edited by {page.updatedByEmail ?? "Initial Seed"}</span>
          </div>
          {canEdit ? (
            <input
              type="text"
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
              placeholder="Optional publish note..."
              className="w-60 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#171B1E] focus:border-[#102B3F] focus:outline-none"
            />
          ) : null}
        </div>
      ) : null}

      {showVersions && page ? (
        <AdminSectionPanel title="Version History" description="Restore any historical snapshot into a new draft without overwriting published content.">
          <div className="divide-y divide-[#E2E6EB]">
            {page.versions.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#171B1E]">Version {v.version}</span>
                    <AdminStatusBadge tone={v.status === "PUBLISHED" ? "success" : "neutral"}>{v.status}</AdminStatusBadge>
                  </div>
                  <p className="text-[#64748B]">{v.note ?? "Snapshot"} · {v.createdByEmail ?? "System"} · {new Date(v.createdAt).toLocaleString("en-IN")}</p>
                </div>
                {canEdit ? (
                  <AdminButton variant="secondary" size="sm" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => handleRestoreVersion(v.version)}>
                    Restore to Draft
                  </AdminButton>
                ) : null}
              </div>
            ))}
          </div>
        </AdminSectionPanel>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-[#E2E6EB] bg-white p-10 text-center text-sm text-[#64748B]">
          Loading structured CMS content...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <AdminSectionPanel title="Page Sections" description="Reorder or toggle visibility of structured content bands.">
            <div className="space-y-2">
              {sections.map((sec, idx) => {
                const isSelected = sec.sectionKey === selectedKey;
                return (
                  <div
                    key={sec.sectionKey}
                    className={`rounded-lg border p-2.5 transition-colors ${
                      isSelected ? "border-[#102B3F] bg-[#F4F6F9]" : "border-[#E2E6EB] bg-white hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectSection(sec)}
                      className="flex w-full items-center justify-between text-left"
                    >
                      <span className="text-xs font-semibold text-[#171B1E]">{idx + 1}. {sec.label.replace(/^\d+\.\s*/, "")}</span>
                      {sec.isVisible ? (
                        <Eye className="h-3.5 w-3.5 text-[#16835F]" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-[#94A3B8]" />
                      )}
                    </button>
                    {canEdit ? (
                      <div className="mt-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          disabled={idx === 0}
                          className="rounded border border-[#E2E6EB] bg-white p-1 text-[#475569] disabled:opacity-40"
                          title="Move up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          disabled={idx === sections.length - 1}
                          className="rounded border border-[#E2E6EB] bg-white p-1 text-[#475569] disabled:opacity-40"
                          title="Move down"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVisibility(sec.sectionKey)}
                          className="ml-auto rounded border border-[#E2E6EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                        >
                          {sec.isVisible ? "Visible" : "Hidden"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel
            title={selected ? `Editing: ${selected.label.replace(/^\d+\.\s*/, "")}` : "Select a Section"}
            description="Safe typed fields automatically sanitize HTML and reject unsafe URLs on save."
            actions={
              <AdminButton variant="secondary" size="sm" onClick={() => {
                if (!rawJsonMode && selected) setRawJsonDraft(JSON.stringify(selected.draftJson, null, 2));
                setRawJsonMode((m) => !m);
              }}>
                {rawJsonMode ? "Field View" : "Structured JSON"}
              </AdminButton>
            }
          >
            {selected ? (
              rawJsonMode ? (
                <div className="space-y-3">
                  <textarea
                    value={rawJsonDraft}
                    onChange={(e) => setRawJsonDraft(e.target.value)}
                    rows={18}
                    disabled={!canEdit}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#0F172A] p-3 font-mono text-xs text-slate-100 focus:outline-none"
                  />
                  {canEdit ? (
                    <AdminButton variant="secondary" size="sm" onClick={applyRawJson}>
                      Apply JSON to Draft
                    </AdminButton>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(selected.draftJson).map(([key, val]) => {
                    if (typeof val === "string") {
                      const isLong = val.length > 90 || key.toLowerCase().includes("description") || key.toLowerCase().includes("body");
                      const isImageField = key.toLowerCase().includes("image") && !key.toLowerCase().includes("alt") && !key.toLowerCase().includes("caption");
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-medium capitalize text-[#334155]">
                              {key.replace(/([A-Z])/g, " $1")}
                            </label>
                            {isImageField && canEdit ? (
                              <button
                                type="button"
                                onClick={() => openMediaPicker(key)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#102B3F] hover:underline"
                              >
                                <ImageIcon className="h-3 w-3" /> Choose from Media Library
                              </button>
                            ) : null}
                          </div>
                          {isLong ? (
                            <textarea
                              rows={3}
                              value={val}
                              disabled={!canEdit}
                              onChange={(e) => updateSectionField(selected.sectionKey, key, e.target.value)}
                              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E] focus:border-[#102B3F] focus:outline-none"
                            />
                          ) : (
                            <input
                              type="text"
                              value={val}
                              disabled={!canEdit}
                              onChange={(e) => updateSectionField(selected.sectionKey, key, e.target.value)}
                              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E] focus:border-[#102B3F] focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    }
                    if (typeof val === "boolean") {
                      return (
                        <label key={key} className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                          <input
                            type="checkbox"
                            checked={val}
                            disabled={!canEdit}
                            onChange={(e) => updateSectionField(selected.sectionKey, key, e.target.checked)}
                          />
                          {key.replace(/([A-Z])/g, " $1")}
                        </label>
                      );
                    }
                    return (
                      <div key={key} className="rounded-lg border border-[#E2E6EB] bg-[#F8FAFC] p-3">
                        <div className="mb-1 text-xs font-medium capitalize text-[#334155]">
                          {key.replace(/([A-Z])/g, " $1")} (Repeatable / Nested Block)
                        </div>
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-[11px] text-[#475569]">
                          {JSON.stringify(val, null, 2)}
                        </pre>
                        <p className="mt-1.5 text-[11px] text-[#64748B]">
                          Switch to &ldquo;Structured JSON&rdquo; above to edit repeatable items safely.
                        </p>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <p className="text-sm text-[#64748B]">Select a section from the left panel to begin editing.</p>
            )}
          </AdminSectionPanel>
        </div>
      )}

      {mediaTargetField && selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E6EB] px-5 py-3">
              <h3 className="text-sm font-semibold text-[#171B1E]">Select Media Asset</h3>
              <AdminButton variant="secondary" size="sm" onClick={() => setMediaTargetField(null)}>Close</AdminButton>
            </div>
            <div className="overflow-y-auto p-5">
              {mediaAssets.length === 0 ? (
                <p className="text-center text-xs text-[#64748B]">No uploaded Media Library assets found. Upload images under Website → Media Library first.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {mediaAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        updateSectionField(selected.sectionKey, mediaTargetField, `/media/catalogue/${encodeURIComponent(asset.storageKey)}`);
                        setMediaTargetField(null);
                      }}
                      className="rounded-xl border border-[#E2E6EB] p-3 text-left text-xs hover:border-[#102B3F] hover:bg-[#F8FAFC]"
                    >
                      <div className="truncate font-semibold text-[#171B1E]">{asset.originalName}</div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">{asset.width}×{asset.height} · {asset.scope}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {previewInfo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E6EB] px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[#171B1E]">Live Rendered Draft Preview</h3>
                <p className="text-[11px] text-[#64748B]">
                  Noindex token generated · expires {previewInfo.expiresAt ? new Date(previewInfo.expiresAt).toLocaleTimeString("en-IN") : "soon"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171B1E] hover:bg-[#F4F6F9]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open in Tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewInfo({ ...previewInfo, device: "desktop" })}
                  className={`rounded-lg p-1.5 ${previewInfo.device === "desktop" ? "bg-[#102B3F] text-white" : "bg-[#F4F6F9] text-[#475569]"}`}
                  title="Desktop preview"
                >
                  <Monitor className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInfo({ ...previewInfo, device: "mobile" })}
                  className={`rounded-lg p-1.5 ${previewInfo.device === "mobile" ? "bg-[#102B3F] text-white" : "bg-[#F4F6F9] text-[#475569]"}`}
                  title="Mobile preview"
                >
                  <Smartphone className="h-4 w-4" />
                </button>
                <AdminButton variant="secondary" size="sm" onClick={() => setPreviewInfo(null)}>Close</AdminButton>
              </div>
            </div>
            <div className="flex flex-1 justify-center overflow-auto bg-[#E2E8F0] p-4">
              <iframe
                title="Draft Page Preview"
                src={previewUrl}
                className={`h-full rounded-lg border border-[#CBD5E1] bg-white shadow-lg transition-all ${previewInfo.device === "mobile" ? "w-[390px]" : "w-full"}`}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
