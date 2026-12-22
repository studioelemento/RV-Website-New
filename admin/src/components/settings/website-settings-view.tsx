"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Globe, Image as ImageIcon, Layout, RefreshCw, Save, ShieldCheck } from "lucide-react";
import type { MediaLibraryAssetDto } from "@shared/cms";
import type { AdminWebsiteSettingsDto, HeaderNavItem } from "@shared/website-settings";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Tab = "general" | "branding" | "navigation" | "cookies";
type Props = { canEdit?: boolean };

export function WebsiteSettingsView({ canEdit = true }: Props) {
  const [tab, setTab] = useState<Tab>("general");
  const [data, setData] = useState<AdminWebsiteSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mediaAssets, setMediaAssets] = useState<MediaLibraryAssetDto[]>([]);
  const [mediaField, setMediaField] = useState<null | keyof AdminWebsiteSettingsDto["branding"]>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/website", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: { settings?: AdminWebsiteSettingsDto }; error?: { message?: string } };
        if (!ok || !p.ok || !p.data?.settings) setError(p.error?.message ?? "Unable to load website settings.");
        else setData(p.data.settings);
      })
      .catch(() => { if (active) setError("Network error loading website settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/website", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { settings?: AdminWebsiteSettingsDto }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.settings) setError(json.error?.message ?? "Failed to reload settings.");
      else { setData(json.data.settings); setDirty(false); }
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!data) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/settings/website", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteDisplayName: data.websiteDisplayName,
          companyDisplayName: data.companyDisplayName,
          websiteDescription: data.websiteDescription,
          businessEmail: data.businessEmail,
          supportEmail: data.supportEmail,
          phonePrimary: data.phonePrimary,
          phoneSecondary: data.phoneSecondary,
          whatsappNumber: data.whatsappNumber,
          whatsappMessage: data.whatsappMessage,
          registeredAddress: data.registeredAddress,
          businessAddress: data.businessAddress,
          businessHours: data.businessHours,
          googleMapsUrl: data.googleMapsUrl,
          socialLinks: data.socialLinks,
          branding: data.branding,
          headerNav: data.headerNav,
          footer: data.footer,
          cookieConsent: data.cookieConsent,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { settings?: AdminWebsiteSettingsDto }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.settings) {
        setError(json.error?.message ?? "Unable to save settings.");
        return;
      }
      setData(json.data.settings);
      setDirty(false);
      setNotice("Website settings saved. Public pages, header, and footer now reflect updated values dynamically without rebuilding.");
    } catch {
      setError("Network error saving website settings.");
    } finally {
      setSaving(false);
    }
  }

  async function openMedia(field: keyof AdminWebsiteSettingsDto["branding"]) {
    setMediaField(field);
    const res = await fetch("/api/cms/media", { cache: "no-store" });
    const json = (await res.json()) as { ok?: boolean; data?: { items?: MediaLibraryAssetDto[] } };
    if (res.ok && json.ok) setMediaAssets(json.data?.items ?? []);
  }

  function updateField<K extends keyof AdminWebsiteSettingsDto>(key: K, value: AdminWebsiteSettingsDto[K]) {
    if (!data) return;
    setData({ ...data, [key]: value });
    setDirty(true);
    setNotice(null);
  }

  function updateNav(idx: number, patch: Partial<HeaderNavItem>) {
    if (!data) return;
    const next = data.headerNav.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateField("headerNav", next);
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "general", label: "General & Contact", icon: <Globe className="h-3.5 w-3.5" /> },
    { id: "branding", label: "Branding", icon: <ImageIcon className="h-3.5 w-3.5" /> },
    { id: "navigation", label: "Header & Footer", icon: <Layout className="h-3.5 w-3.5" /> },
    { id: "cookies", label: "Cookie Consent", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Website Settings"
        description="Manage public website identity, branding, navigation, contact details, and cookie consent banner without source-code edits or rebuilds."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dirty ? <AdminStatusBadge tone="warning">Unsaved Changes</AdminStatusBadge> : null}
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={reload} disabled={loading}>
              Refresh
            </AdminButton>
            {canEdit ? (
              <AdminButton variant="primary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={save} disabled={saving || !dirty || !data}>
                {saving ? "Saving..." : "Save Settings"}
              </AdminButton>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E2E6EB] pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
              tab === t.id ? "bg-[#102B3F] text-white" : "border border-[#E2E6EB] bg-white text-[#475569] hover:bg-[#F4F6F9]"
            }`}
          >
            {t.icon} {t.label}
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

      {loading || !data ? (
        <div className="rounded-xl border border-[#E2E6EB] bg-white p-10 text-center text-sm text-[#64748B]">
          Loading website settings...
        </div>
      ) : tab === "general" ? (
        <AdminSectionPanel
          title="Public Company & Contact Information"
          description="Changes here update public pages, header, footer, and contact page only. Historical orders, GST identity, and invoices remain protected under Settings → Invoicing."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["websiteDisplayName", "Website Display Name"],
                ["companyDisplayName", "Company Display Name"],
                ["businessEmail", "Business Email"],
                ["supportEmail", "Support Email"],
                ["phonePrimary", "Primary Phone"],
                ["phoneSecondary", "Secondary Phone (optional)"],
                ["whatsappNumber", "WhatsApp Number (optional)"],
                ["whatsappMessage", "WhatsApp Prefill Message (optional)"],
                ["businessHours", "Business Hours"],
                ["googleMapsUrl", "Google Maps HTTPS Link (optional)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 text-xs font-medium text-[#334155]">
                {label}
                <input
                  value={(data[key] as string | null) ?? ""}
                  disabled={!canEdit}
                  onChange={(e) => updateField(key, (e.target.value || null) as never)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-[#334155]">
              Website Description
              <textarea
                rows={3}
                value={data.websiteDescription}
                disabled={!canEdit}
                onChange={(e) => updateField("websiteDescription", e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#334155]">
              Registered Office / Public Address
              <textarea
                rows={3}
                value={data.registeredAddress ?? ""}
                disabled={!canEdit}
                onChange={(e) => updateField("registeredAddress", e.target.value || null)}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
              />
            </label>
          </div>
        </AdminSectionPanel>
      ) : tab === "branding" ? (
        <AdminSectionPanel
          title="Logos, Favicon & Social Sharing Image"
          description="Reuses existing verified assets and Media Library uploads. Colours, fonts, and layout system remain protected."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["primaryLogoUrl", "Primary Logo URL", "primaryLogoAlt"],
                ["whiteLogoUrl", "White / Alternate Logo URL", "whiteLogoAlt"],
                ["footerLogoUrl", "Footer Logo URL", "footerLogoAlt"],
                ["faviconUrl", "Favicon URL", null],
                ["defaultOgImageUrl", "Default Social Share Image URL", "defaultOgImageAlt"],
              ] as const
            ).map(([urlKey, label, altKey]) => (
              <div key={urlKey} className="space-y-2 rounded-lg border border-[#E2E6EB] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#171B1E]">{label}</span>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => openMedia(urlKey)}
                      className="text-[11px] font-medium text-[#102B3F] hover:underline"
                    >
                      Pick from Media
                    </button>
                  ) : null}
                </div>
                <input
                  value={(data.branding[urlKey] as string | null) ?? ""}
                  disabled={!canEdit}
                  onChange={(e) => {
                    updateField("branding", { ...data.branding, [urlKey]: e.target.value });
                  }}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#171B1E]"
                />
                {altKey ? (
                  <input
                    placeholder="Alternative text"
                    value={(data.branding[altKey] as string | null) ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => {
                      updateField("branding", { ...data.branding, [altKey]: e.target.value });
                    }}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#171B1E]"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </AdminSectionPanel>
      ) : tab === "navigation" ? (
        <div className="space-y-6">
          <AdminSectionPanel
            title="Header Navigation"
            description="Products dropdown stays dynamically connected to the catalogue. Search, Cart, and Track Order remain preserved."
          >
            <div className="space-y-2">
              {data.headerNav.map((item, idx) => (
                <div key={item.id} className="grid gap-2 rounded-lg border border-[#E2E6EB] p-3 md:grid-cols-[1fr_1fr_140px_100px] text-xs items-center">
                  <input
                    value={item.label}
                    disabled={!canEdit}
                    onChange={(e) => updateNav(idx, { label: e.target.value })}
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                  <input
                    value={item.href}
                    disabled={!canEdit || item.kind !== "link"}
                    onChange={(e) => updateNav(idx, { href: e.target.value })}
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5 disabled:bg-[#F1F5F9]"
                  />
                  <span className="text-[11px] text-[#64748B]">{item.kind.replaceAll("_", " ")}</span>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={item.isVisible}
                      disabled={!canEdit}
                      onChange={(e) => updateNav(idx, { isVisible: e.target.checked })}
                    />
                    Visible
                  </label>
                </div>
              ))}
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel
            title="Footer Content"
            description="Essential policy links and the persistent Cookie Preferences trigger remain preserved automatically."
          >
            <div className="space-y-4">
              <label className="block space-y-1 text-xs font-medium text-[#334155]">
                Footer Company Summary
                <textarea
                  rows={2}
                  value={data.footer.summary}
                  disabled={!canEdit}
                  onChange={(e) => updateField("footer", { ...data.footer, summary: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#334155]">
                Copyright Display Name
                <input
                  value={data.footer.copyrightText}
                  disabled={!canEdit}
                  onChange={(e) => updateField("footer", { ...data.footer, copyrightText: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
            </div>
          </AdminSectionPanel>
        </div>
      ) : (
        <AdminSectionPanel
          title="Cookie Consent Banner"
          description="Optional analytics remain disabled until explicit visitor consent. Separate checkout marketing consent remains unchanged."
        >
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#171B1E]">
              <input
                type="checkbox"
                checked={data.cookieConsent.enabled}
                disabled={!canEdit}
                onChange={(e) => updateField("cookieConsent", { ...data.cookieConsent, enabled: e.target.checked })}
              />
              Display cookie consent banner to visitors without a saved preference
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-[#334155]">
                Banner Heading
                <input
                  value={data.cookieConsent.heading}
                  disabled={!canEdit}
                  onChange={(e) => updateField("cookieConsent", { ...data.cookieConsent, heading: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#334155]">
                Policy Version (bump to re-prompt visitors)
                <input
                  value={data.cookieConsent.policyVersion}
                  disabled={!canEdit}
                  onChange={(e) => updateField("cookieConsent", { ...data.cookieConsent, policyVersion: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[#334155]">
              Banner Body Copy
              <textarea
                rows={3}
                value={data.cookieConsent.body}
                disabled={!canEdit}
                onChange={(e) => updateField("cookieConsent", { ...data.cookieConsent, body: e.target.value })}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
              />
            </label>
            <label className="block max-w-[200px] space-y-1 text-xs font-medium text-[#334155]">
              Consent Expiry (days, 30–365)
              <input
                type="number"
                min={30}
                max={365}
                value={data.cookieConsent.expiryDays}
                disabled={!canEdit}
                onChange={(e) => updateField("cookieConsent", { ...data.cookieConsent, expiryDays: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#171B1E]"
              />
            </label>
          </div>
        </AdminSectionPanel>
      )}

      {mediaField && data ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E6EB] px-5 py-3">
              <h3 className="text-sm font-semibold text-[#171B1E]">Choose Media Asset</h3>
              <AdminButton variant="secondary" size="sm" onClick={() => setMediaField(null)}>Close</AdminButton>
            </div>
            <div className="overflow-y-auto p-5">
              {mediaAssets.length === 0 ? (
                <p className="text-center text-xs text-[#64748B]">No uploaded media assets yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {mediaAssets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        updateField("branding", { ...data.branding, [mediaField]: `/media/catalogue/${encodeURIComponent(a.storageKey)}` });
                        setMediaField(null);
                      }}
                      className="rounded-xl border border-[#E2E6EB] p-3 text-left text-xs hover:border-[#102B3F]"
                    >
                      <div className="truncate font-semibold text-[#171B1E]">{a.originalName}</div>
                      <div className="text-[11px] text-[#64748B]">{a.width}×{a.height}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
