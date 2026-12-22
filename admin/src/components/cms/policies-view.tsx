"use client";

import { useEffect, useState } from "react";
import { Lock, RefreshCw, Save, Send, ShieldCheck } from "lucide-react";
import type { AdminPolicyListItemDto } from "@shared/cms";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Props = { canEdit?: boolean; canPublish?: boolean };

export function PoliciesManagementView({ canEdit = true, canPublish = true }: Props) {
  const [items, setItems] = useState<AdminPolicyListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [draftForm, setDraftForm] = useState<{
    versionId: string;
    title: string;
    summary: string;
    contentHtml: string;
    effectiveAt: string;
    isCompleteLegalText: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/policies", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { items?: AdminPolicyListItemDto[] }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Unable to load website policies.");
        return;
      }
      const next = json.data?.items ?? [];
      setItems(next);
      const target = next.find((p) => p.id === selectedId) ?? next[0];
      if (target) {
        setSelectedId(target.id);
        const draft = target.versions.find((v) => v.status === "DRAFT");
        setDraftForm(
          draft
            ? {
                versionId: draft.id,
                title: draft.title,
                summary: draft.summary,
                contentHtml: draft.contentHtml,
                effectiveAt: draft.effectiveAt ? draft.effectiveAt.slice(0, 10) : "",
                isCompleteLegalText: draft.isCompleteLegalText,
              }
            : null,
        );
      }
    } catch {
      setError("Network error loading website policies.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/policies", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: { items?: AdminPolicyListItemDto[] }; error?: { message?: string } };
        if (!ok || !p.ok) {
          setError(p.error?.message ?? "Unable to load website policies.");
          return;
        }
        const next = p.data?.items ?? [];
        setItems(next);
        const first = next[0];
        if (first) {
          setSelectedId(first.id);
          const draft = first.versions.find((v) => v.status === "DRAFT");
          if (draft) {
            setDraftForm({
              versionId: draft.id,
              title: draft.title,
              summary: draft.summary,
              contentHtml: draft.contentHtml,
              effectiveAt: draft.effectiveAt ? draft.effectiveAt.slice(0, 10) : "",
              isCompleteLegalText: draft.isCompleteLegalText,
            });
          }
        }
      })
      .catch(() => { if (active) setError("Network error loading website policies."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const activePolicy = items.find((p) => p.id === selectedId) ?? null;

  function choosePolicy(p: AdminPolicyListItemDto) {
    setSelectedId(p.id);
    setError(null);
    setNotice(null);
    const draft = p.versions.find((v) => v.status === "DRAFT");
    setDraftForm(
      draft
        ? {
            versionId: draft.id,
            title: draft.title,
            summary: draft.summary,
            contentHtml: draft.contentHtml,
            effectiveAt: draft.effectiveAt ? draft.effectiveAt.slice(0, 10) : "",
            isCompleteLegalText: draft.isCompleteLegalText,
          }
        : null,
    );
  }

  async function handleSaveDraft() {
    if (!draftForm) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draftForm,
          effectiveAt: draftForm.effectiveAt ? new Date(`${draftForm.effectiveAt}T00:00:00.000Z`).toISOString() : null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Failed to update policy draft.");
        return;
      }
      setNotice("Policy draft updated and logged.");
      await load();
    } catch {
      setError("Network error saving policy draft.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish(versionId: string) {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/policies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) {
      setError(json.error?.message ?? "Cannot publish this policy version.");
      return;
    }
    setNotice("Policy version published immutably.");
    await load();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Website Policies"
        description="Versioned legal policy governance. Published versions are immutable; incomplete drafts cannot be published."
        actions={
          <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={load} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div> : null}

      {loading ? (
        <div className="rounded-xl border border-[#E2E6EB] bg-white p-10 text-center text-sm text-[#64748B]">Loading policies...</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <AdminSectionPanel title="Legal Policies" description="All 4 approved policy documents">
            <div className="space-y-2">
              {items.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => choosePolicy(p)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    p.id === selectedId ? "border-[#102B3F] bg-[#F4F6F9]" : "border-[#E2E6EB] bg-white hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="text-xs font-semibold text-[#171B1E]">{p.title}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {p.publishedVersionNumber ? (
                      <AdminStatusBadge tone="success">Published v{p.publishedVersionNumber}</AdminStatusBadge>
                    ) : (
                      <AdminStatusBadge tone="neutral">Unpublished</AdminStatusBadge>
                    )}
                    {p.draftVersionNumber ? <AdminStatusBadge tone="warning">Draft v{p.draftVersionNumber}</AdminStatusBadge> : null}
                  </div>
                </button>
              ))}
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel title={activePolicy?.title ?? "Policy Details"} description="Incomplete drafts remain locked from publication until reviewed and dated.">
            {draftForm ? (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-1 text-xs font-medium text-[#334155]">
                    Title
                    <input
                      value={draftForm.title}
                      disabled={!canEdit}
                      onChange={(e) => setDraftForm({ ...draftForm, title: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-[#334155]">
                    Effective Date
                    <input
                      type="date"
                      value={draftForm.effectiveAt}
                      disabled={!canEdit}
                      onChange={(e) => setDraftForm({ ...draftForm, effectiveAt: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-xs font-medium text-[#334155]">
                  Summary
                  <input
                    value={draftForm.summary}
                    disabled={!canEdit}
                    onChange={(e) => setDraftForm({ ...draftForm, summary: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#334155]">
                  Policy Legal Text (HTML)
                  <textarea
                    rows={10}
                    value={draftForm.contentHtml}
                    disabled={!canEdit}
                    onChange={(e) => setDraftForm({ ...draftForm, contentHtml: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono text-xs text-[#171B1E]"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                  <input
                    type="checkbox"
                    checked={draftForm.isCompleteLegalText}
                    disabled={!canEdit}
                    onChange={(e) => setDraftForm({ ...draftForm, isCompleteLegalText: e.target.checked })}
                  />
                  Confirm legal review is complete (required before publishing)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit ? (
                    <AdminButton variant="secondary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={handleSaveDraft} disabled={saving}>
                      {saving ? "Saving..." : "Save Draft"}
                    </AdminButton>
                  ) : null}
                  {canPublish ? (
                    <AdminButton variant="primary" size="sm" leftIcon={<Send className="h-3.5 w-3.5" />} onClick={() => handlePublish(draftForm.versionId)}>
                      Publish Version
                    </AdminButton>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-[#E2E6EB] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
                <ShieldCheck className="h-4 w-4 text-[#16835F]" />
                No active draft version exists for this policy.
              </div>
            )}

            {activePolicy ? (
              <div className="mt-6 border-t border-[#E2E6EB] pt-4">
                <h4 className="mb-2 text-xs font-semibold text-[#171B1E]">Version Archive</h4>
                <div className="space-y-2">
                  {activePolicy.versions.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E6EB] px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        {v.status === "PUBLISHED" ? <Lock className="h-3.5 w-3.5 text-[#16835F]" /> : null}
                        <span className="font-medium text-[#171B1E]">v{v.versionNumber} ({v.versionCode})</span>
                        <AdminStatusBadge tone={v.status === "PUBLISHED" ? "success" : v.status === "DRAFT" ? "warning" : "neutral"}>
                          {v.status}
                        </AdminStatusBadge>
                      </div>
                      <span className="text-[11px] text-[#64748B]">
                        {v.effectiveAt ? `Effective ${new Date(v.effectiveAt).toLocaleDateString("en-IN")}` : "No effective date"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </AdminSectionPanel>
        </div>
      )}
    </div>
  );
}
