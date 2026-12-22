"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Copy, Globe, Link2, Plus, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import type { AdminWebsiteSettingsDto, SeoPageMetadataDto, UrlRedirectDto } from "@shared/website-settings";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Tab = "pages" | "gsc" | "redirects";
type Props = { canEdit?: boolean };

export function SeoManagementView({ canEdit = true }: Props) {
  const [tab, setTab] = useState<Tab>("pages");
  const [settings, setSettings] = useState<AdminWebsiteSettingsDto | null>(null);
  const [pages, setPages] = useState<SeoPageMetadataDto[]>([]);
  const [redirects, setRedirects] = useState<UrlRedirectDto[]>([]);
  const [selectedKey, setSelectedKey] = useState("home");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newRedirect, setNewRedirect] = useState({ sourcePath: "", targetPath: "", statusCode: 308, note: "" });
  const [gscToken, setGscToken] = useState("");
  const [canonicalOrigin, setCanonicalOrigin] = useState("https://rvbrothers.in");
  const [extraDisallow, setExtraDisallow] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/settings/website", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/seo/pages", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/seo/redirects", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([sJson, pJson, rJson]) => {
        if (!active) return;
        const sData = (sJson as { data?: { settings?: AdminWebsiteSettingsDto } }).data?.settings;
        const pData = (pJson as { data?: { pages?: SeoPageMetadataDto[] } }).data?.pages ?? [];
        const rData = (rJson as { data?: { redirects?: UrlRedirectDto[] } }).data?.redirects ?? [];
        if (sData) {
          setSettings(sData);
          setGscToken(sData.seo.gscVerificationToken ?? "");
          setCanonicalOrigin(sData.seo.canonicalOrigin);
          setExtraDisallow(sData.seo.robotsExtraDisallow.join("\n"));
        }
        setPages(pData);
        setRedirects(rData);
      })
      .catch(() => { if (active) setError("Unable to load SEO settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function reloadAll() {
    setLoading(true);
    setError(null);
    try {
      const [sRes, pRes, rRes] = await Promise.all([
        fetch("/api/settings/website", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/seo/pages", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/seo/redirects", { cache: "no-store" }).then((r) => r.json()),
      ]);
      const sData = (sRes as { data?: { settings?: AdminWebsiteSettingsDto } }).data?.settings;
      if (sData) {
        setSettings(sData);
        setGscToken(sData.seo.gscVerificationToken ?? "");
        setCanonicalOrigin(sData.seo.canonicalOrigin);
        setExtraDisallow(sData.seo.robotsExtraDisallow.join("\n"));
      }
      setPages((pRes as { data?: { pages?: SeoPageMetadataDto[] } }).data?.pages ?? []);
      setRedirects((rRes as { data?: { redirects?: UrlRedirectDto[] } }).data?.redirects ?? []);
    } finally {
      setLoading(false);
    }
  }

  const activePage = pages.find((p) => p.pageKey === selectedKey) ?? pages[0] ?? null;

  function patchActivePage(patch: Partial<SeoPageMetadataDto>) {
    if (!activePage) return;
    setPages((prev) => prev.map((p) => (p.pageKey === activePage.pageKey ? { ...p, ...patch } : p)));
    setNotice(null);
  }

  async function saveActivePage() {
    if (!activePage) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/seo/pages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(activePage),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Failed to save page SEO.");
        return;
      }
      setNotice(`Saved SEO metadata for ${activePage.label}. Live site reflects changes without rebuilding.`);
    } finally {
      setSaving(false);
    }
  }

  async function saveGscSettings() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/settings/website", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seo: {
            canonicalOrigin,
            gscVerificationToken: gscToken || null,
            robotsExtraDisallow: extraDisallow.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Could not save Search Console settings.");
        return;
      }
      setNotice("Search Console & technical SEO settings updated.");
      await reloadAll();
    } finally {
      setSaving(false);
    }
  }

  async function addRedirect(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/seo/redirects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRedirect),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Could not create redirect.");
        return;
      }
      setNewRedirect({ sourcePath: "", targetPath: "", statusCode: 308, note: "" });
      setNotice("Safe permanent redirect created.");
      await reloadAll();
    } finally {
      setSaving(false);
    }
  }

  async function removeRedirect(id: string) {
    setError(null);
    const res = await fetch(`/api/seo/redirects?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) setError(json.error?.message ?? "Could not delete redirect.");
    else await reloadAll();
  }

  const origin = canonicalOrigin.replace(/\/+$/, "");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="SEO Settings"
        description="Manage page-specific metadata, Google Search Console verification, robots.txt, and safe redirects. Product and article SEO remain in their dedicated editors."
        actions={
          <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={reloadAll} disabled={loading}>
            Refresh
          </AdminButton>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E2E6EB] pb-3">
        {(
          [
            ["pages", "Page Metadata", <Search key="i1" className="h-3.5 w-3.5" />],
            ["gsc", "Search Console & Technical", <Globe key="i2" className="h-3.5 w-3.5" />],
            ["redirects", `URL Redirects (${redirects.length})`, <Link2 key="i3" className="h-3.5 w-3.5" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
              tab === id ? "bg-[#102B3F] text-white" : "border border-[#E2E6EB] bg-white text-[#475569] hover:bg-[#F4F6F9]"
            }`}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-[#E2E6EB] bg-white p-10 text-center text-sm text-[#64748B]">Loading SEO settings...</div>
      ) : tab === "pages" ? (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <AdminSectionPanel title="Website Pages" description="Precedence: Page → Global → Default">
            <div className="space-y-1.5">
              {pages.map((p) => (
                <button
                  key={p.pageKey}
                  type="button"
                  onClick={() => setSelectedKey(p.pageKey)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs ${
                    p.pageKey === activePage?.pageKey ? "border-[#102B3F] bg-[#F4F6F9] font-semibold text-[#102B3F]" : "border-[#E2E6EB] bg-white text-[#475569]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{p.label}</span>
                    {p.noIndex ? <AdminStatusBadge tone="warning">Noindex</AdminStatusBadge> : null}
                  </div>
                  <div className="truncate text-[10px] text-[#94A3B8]">{p.routePath}</div>
                </button>
              ))}
            </div>
          </AdminSectionPanel>

          {activePage ? (
            <AdminSectionPanel
              title={`SEO: ${activePage.label}`}
              description={`Route: ${activePage.routePath}`}
              actions={
                canEdit ? (
                  <AdminButton variant="primary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={saveActivePage} disabled={saving}>
                    {saving ? "Saving..." : "Save Metadata"}
                  </AdminButton>
                ) : null
              }
            >
              <div className="space-y-4 text-xs">
                <label className="block space-y-1 font-medium text-[#334155]">
                  <span>SEO Title <span className="font-normal text-[#94A3B8]">({(activePage.seoTitle ?? "").length} chars · advisory ~50–60)</span></span>
                  <input
                    value={activePage.seoTitle ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => patchActivePage({ seoTitle: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                  />
                </label>
                <label className="block space-y-1 font-medium text-[#334155]">
                  <span>Meta Description <span className="font-normal text-[#94A3B8]">({(activePage.metaDescription ?? "").length} chars · advisory ~120–160)</span></span>
                  <textarea
                    rows={3}
                    value={activePage.metaDescription ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => patchActivePage({ metaDescription: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-1 font-medium text-[#334155]">
                    Canonical URL Override (optional)
                    <input
                      value={activePage.canonicalUrl ?? ""}
                      disabled={!canEdit}
                      placeholder={`${origin}${activePage.routePath}`}
                      onChange={(e) => patchActivePage({ canonicalUrl: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
                    />
                  </label>
                  <label className="space-y-1 font-medium text-[#334155]">
                    Open Graph Title (optional)
                    <input
                      value={activePage.ogTitle ?? ""}
                      disabled={!canEdit}
                      onChange={(e) => patchActivePage({ ogTitle: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
                    />
                  </label>
                  <label className="space-y-1 font-medium text-[#334155]">
                    Social Sharing Image URL (optional)
                    <input
                      value={activePage.ogImageUrl ?? ""}
                      disabled={!canEdit}
                      onChange={(e) => patchActivePage({ ogImageUrl: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
                    />
                  </label>
                  <label className="flex items-end gap-2 pb-2 font-medium text-[#334155]">
                    <input
                      type="checkbox"
                      checked={activePage.noIndex}
                      disabled={!canEdit}
                      onChange={(e) => patchActivePage({ noIndex: e.target.checked })}
                    />
                    Exclude from search indexing & sitemap (noindex)
                  </label>
                </div>

                <div className="rounded-xl border border-[#E2E6EB] bg-[#F8FAFC] p-4">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Search Result Preview</div>
                  <div className="text-base font-medium text-[#1A0DAB]">
                    {activePage.seoTitle || settings?.seo.defaultSeoTitle || "RV Brothers Business Consortium"}
                  </div>
                  <div className="text-[11px] text-[#006621]">{origin}{activePage.routePath}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    {activePage.metaDescription || settings?.seo.defaultMetaDescription}
                  </p>
                </div>
              </div>
            </AdminSectionPanel>
          ) : null}
        </div>
      ) : tab === "gsc" ? (
        <AdminSectionPanel
          title="Google Search Console & Technical SEO"
          description="Token-only verification (HTML tags/scripts are rejected). DNS TXT verification can also be performed at your domain registrar."
        >
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-lg border border-[#E2E6EB] bg-[#F8FAFC] p-4 md:grid-cols-3">
              {[
                ["Canonical Origin", origin],
                ["XML Sitemap URL", `${origin}/sitemap.xml`],
                ["Robots.txt URL", `${origin}/robots.txt`],
              ].map(([lbl, val]) => (
                <div key={lbl}>
                  <div className="text-[11px] text-[#64748B]">{lbl}</div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] font-semibold text-[#102B3F]">
                    <span className="truncate">{val}</span>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(val)}
                      className="text-[#64748B] hover:text-[#102B3F]"
                      title={`Copy ${lbl}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 font-medium text-[#334155]">
                Canonical Production Origin (https://)
                <input
                  value={canonicalOrigin}
                  disabled={!canEdit}
                  onChange={(e) => setCanonicalOrigin(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
              <label className="space-y-1 font-medium text-[#334155]">
                GSC Meta Verification Token (token only)
                <input
                  value={gscToken}
                  disabled={!canEdit}
                  placeholder="e.g. AbCdEf1234567890_token"
                  onChange={(e) => setGscToken(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
            </div>
            <label className="block space-y-1 font-medium text-[#334155]">
              Extra Robots.txt Disallow Paths (one path per line starting with /)
              <textarea
                rows={4}
                value={extraDisallow}
                disabled={!canEdit}
                placeholder="/internal-path"
                onChange={(e) => setExtraDisallow(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono text-xs text-[#171B1E]"
              />
            </label>
            <div className="flex items-center gap-2">
              <AdminStatusBadge tone={gscToken ? "success" : "neutral"}>
                {gscToken ? "Meta Token Configured (External Ownership Verification Required)" : "Not Configured"}
              </AdminStatusBadge>
              {canEdit ? (
                <AdminButton variant="primary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={saveGscSettings} disabled={saving}>
                  Save Technical SEO
                </AdminButton>
              ) : null}
            </div>
          </div>
        </AdminSectionPanel>
      ) : (
        <div className="space-y-6">
          {canEdit ? (
            <AdminSectionPanel title="Create Safe Redirect" description="Blocks loops, redirect chains, open redirects, and conflicts with core routes.">
              <form onSubmit={addRedirect} className="grid gap-3 md:grid-cols-[1fr_1fr_100px_1fr_auto]">
                <input
                  required
                  placeholder="/old-path"
                  value={newRedirect.sourcePath}
                  onChange={(e) => setNewRedirect({ ...newRedirect, sourcePath: e.target.value })}
                  className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="/new-path or https://..."
                  value={newRedirect.targetPath}
                  onChange={(e) => setNewRedirect({ ...newRedirect, targetPath: e.target.value })}
                  className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs"
                />
                <select
                  value={newRedirect.statusCode}
                  onChange={(e) => setNewRedirect({ ...newRedirect, statusCode: Number(e.target.value) })}
                  className="rounded-lg border border-[#CBD5E1] px-2 py-2 text-xs"
                >
                  <option value={308}>308</option>
                  <option value={301}>301</option>
                </select>
                <input
                  placeholder="Optional note"
                  value={newRedirect.note}
                  onChange={(e) => setNewRedirect({ ...newRedirect, note: e.target.value })}
                  className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs"
                />
                <AdminButton type="submit" variant="primary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={saving}>
                  Add
                </AdminButton>
              </form>
            </AdminSectionPanel>
          ) : null}

          <AdminSectionPanel title="Active Redirect Rules" description={`${redirects.length} rule(s)`}>
            {redirects.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">No custom redirects configured. Product and article slug history remain managed automatically.</p>
            ) : (
              <div className="divide-y divide-[#E2E6EB] text-xs">
                {redirects.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-semibold text-[#102B3F]">{r.sourcePath}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                      <span className="text-[#475569]">{r.targetPath}</span>
                      <AdminStatusBadge tone="neutral">{r.statusCode}</AdminStatusBadge>
                    </div>
                    {canEdit ? (
                      <AdminButton variant="secondary" size="sm" leftIcon={<Trash2 className="h-3 w-3" />} onClick={() => removeRedirect(r.id)}>
                        Remove
                      </AdminButton>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </AdminSectionPanel>
        </div>
      )}
    </div>
  );
}
