"use client";

import { useEffect, useState } from "react";
import { CalendarClock, FileText, Plus, RefreshCw, Save, Search } from "lucide-react";
import type { AdminArticleListItemDto } from "@shared/cms";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Props = { canEdit?: boolean; canPublish?: boolean };

export function ArticlesManagementView({ canEdit = true, canPublish = true }: Props) {
  const [items, setItems] = useState<AdminArticleListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [editing, setEditing] = useState<{
    id?: string;
    title: string;
    slug: string;
    excerpt: string;
    contentHtml: string;
    status: "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
    isFeatured: boolean;
    scheduledAt: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  async function load(q = search, s = statusFilter) {
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams();
    if (s && s !== "ALL") sp.set("status", s);
    if (q.trim()) sp.set("search", q.trim());
    try {
      const res = await fetch(`/api/articles?${sp.toString()}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { items?: AdminArticleListItemDto[] }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Unable to load articles.");
        return;
      }
      setItems(json.data?.items ?? []);
    } catch {
      setError("Network error loading articles.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/articles", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: { items?: AdminArticleListItemDto[] }; error?: { message?: string } };
        if (!ok || !p.ok) setError(p.error?.message ?? "Unable to load articles.");
        else setItems(p.data?.items ?? []);
      })
      .catch(() => { if (active) setError("Network error loading articles."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/articles", {
        method: editing.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editing,
          scheduledAt: editing.status === "SCHEDULED" && editing.scheduledAt ? new Date(editing.scheduledAt).toISOString() : null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Could not save article.");
        return;
      }
      setNotice("Article saved with revision history and slug redirect tracking.");
      setEditing(null);
      await load();
    } catch {
      setError("Network error saving article.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Insights & Articles"
        description="Manage corporate editorial articles, revisions, scheduled publishing, and slug redirects."
        actions={
          <div className="flex items-center gap-2">
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => load()} disabled={loading}>
              Refresh
            </AdminButton>
            {canEdit ? (
              <AdminButton
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setEditing({
                    title: "",
                    slug: "",
                    excerpt: "",
                    contentHtml: "<p></p>",
                    status: "DRAFT",
                    isFeatured: false,
                    scheduledAt: "",
                  })
                }
              >
                New Article
              </AdminButton>
            ) : null}
          </div>
        }
      />

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div> : null}

      {editing ? (
        <AdminSectionPanel title={editing.id ? "Edit Article" : "Create Article"} description="HTML scripts are stripped server-side. Scheduled drafts publish via Hostinger Cron.">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-[#334155]">
                Title
                <input
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#334155]">
                URL Slug
                <input
                  required
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="company-update-2026"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[#334155]">
              Excerpt
              <input
                value={editing.excerpt}
                onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#334155]">
              Article Body (HTML)
              <textarea
                rows={8}
                value={editing.contentHtml}
                onChange={(e) => setEditing({ ...editing, contentHtml: e.target.value })}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono text-xs text-[#171B1E]"
              />
            </label>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="space-y-1 text-xs font-medium text-[#334155]">
                Status
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as typeof editing.status })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                >
                  <option value="DRAFT">Draft</option>
                  <option value="SCHEDULED">Scheduled</option>
                  {canPublish ? <option value="PUBLISHED">Published</option> : null}
                  <option value="ARCHIVED">Archived</option>
                </select>
              </label>
              {editing.status === "SCHEDULED" ? (
                <label className="space-y-1 text-xs font-medium text-[#334155]">
                  Schedule Publish Date/Time
                  <input
                    type="datetime-local"
                    value={editing.scheduledAt}
                    onChange={(e) => setEditing({ ...editing, scheduledAt: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                  />
                </label>
              ) : null}
              <label className="flex items-end gap-2 pb-2 text-xs font-medium text-[#334155]">
                <input
                  type="checkbox"
                  checked={editing.isFeatured}
                  onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })}
                />
                Featured insight
              </label>
            </div>
            <div className="flex items-center gap-2">
              <AdminButton type="submit" variant="primary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} disabled={saving}>
                {saving ? "Saving..." : "Save Article"}
              </AdminButton>
              <AdminButton type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>
                Cancel
              </AdminButton>
            </div>
          </form>
        </AdminSectionPanel>
      ) : null}

      <AdminSectionPanel title="Editorial Catalogue" description={`${items.length} article(s)`}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") load(search, statusFilter); }}
              placeholder="Search title or slug..."
              className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-8 pr-3 text-xs text-[#171B1E]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); load(search, e.target.value); }}
            className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <AdminButton variant="secondary" size="sm" onClick={() => load(search, statusFilter)}>Apply</AdminButton>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-[#64748B]">Loading articles...</p>
        ) : items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] py-10 text-center text-sm text-[#64748B]">
            <FileText className="mx-auto mb-2 h-6 w-6 text-[#94A3B8]" />
            No articles found yet. Create a genuine editorial article when ready.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[#E2E6EB] text-[11px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="py-2.5 pr-3">Title</th>
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Updated</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#171B1E]">{item.title}</div>
                      <div className="text-[11px] text-[#64748B]">/{item.slug}</div>
                    </td>
                    <td className="py-3 pr-3 text-[#475569]">{item.categoryName ?? "—"}</td>
                    <td className="py-3 pr-3">
                      <AdminStatusBadge
                        tone={
                          item.status === "PUBLISHED"
                            ? "success"
                            : item.status === "SCHEDULED"
                              ? "info"
                              : item.status === "DRAFT"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {item.status === "SCHEDULED" ? (
                          <span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" /> Scheduled</span>
                        ) : (
                          item.status
                        )}
                      </AdminStatusBadge>
                    </td>
                    <td className="py-3 pr-3 text-[#64748B]">{new Date(item.updatedAt).toLocaleDateString("en-IN")}</td>
                    <td className="py-3 text-right">
                      {canEdit ? (
                        <AdminButton
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setEditing({
                              id: item.id,
                              title: item.title,
                              slug: item.slug,
                              excerpt: item.excerpt,
                              contentHtml: item.contentHtml,
                              status: item.status,
                              isFeatured: item.isFeatured,
                              scheduledAt: item.scheduledAt ? item.scheduledAt.slice(0, 16) : "",
                            })
                          }
                        >
                          Edit
                        </AdminButton>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSectionPanel>
    </div>
  );
}
