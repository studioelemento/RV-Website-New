"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Calculator, Plus, RefreshCw, Trash2, Truck } from "lucide-react";
import type { ShippingPreviewResultDto, ShippingSettingsOverviewDto } from "@shared/phase10b";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

export function ShippingSettingsView() {
  const [data, setData] = useState<ShippingSettingsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [calcWeight, setCalcWeight] = useState("750");
  const [calcResult, setCalcResult] = useState<ShippingPreviewResultDto | null>(null);
  const [form, setForm] = useState({ id: "", label: "", minWeightGrams: "0", maxWeightGrams: "499", chargeInr: "50", isActive: true });
  const [courierForm, setCourierForm] = useState({ name: "", trackingUrlTemplate: "", websiteUrl: "", supportPhone: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/shipping", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: ShippingSettingsOverviewDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message ?? "Unable to load shipping settings.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error loading shipping settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/shipping", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: ShippingSettingsOverviewDto; error?: { message?: string } };
        if (!ok || !p.ok || !p.data) setError(p.error?.message ?? "Unable to load shipping settings.");
        else setData(p.data);
      })
      .catch(() => { if (active) setError("Network error loading shipping settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function runCalc() {
    const res = await fetch(`/api/settings/shipping/preview?weightGrams=${encodeURIComponent(calcWeight)}`, { cache: "no-store" });
    const json = (await res.json()) as { ok?: boolean; data?: ShippingPreviewResultDto };
    if (res.ok && json.ok && json.data) setCalcResult(json.data);
  }

  async function handleSaveSlab(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/shipping", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          label: form.label || null,
          minWeightGrams: Number(form.minWeightGrams),
          maxWeightGrams: Number(form.maxWeightGrams),
          chargeInr: Number(form.chargeInr),
          isActive: form.isActive,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: ShippingSettingsOverviewDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message ?? "Could not save shipping slab.");
        return;
      }
      setData(json.data);
      setForm({ id: "", label: "", minWeightGrams: "", maxWeightGrams: "", chargeInr: "", isActive: true });
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: string) {
    const res = await fetch(`/api/settings/shipping?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const json = (await res.json()) as { ok?: boolean; data?: ShippingSettingsOverviewDto; error?: { message?: string } };
    if (res.ok && json.ok && json.data) setData(json.data);
    else setError(json.error?.message ?? "Could not archive slab.");
  }

  async function handleSaveCourier(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/settings/shipping/couriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...courierForm, isActive: true }),
    });
    const json = (await res.json()) as { ok?: boolean; data?: ShippingSettingsOverviewDto; error?: { message?: string } };
    if (res.ok && json.ok && json.data) {
      setData(json.data);
      setCourierForm({ name: "", trackingUrlTemplate: "", websiteUrl: "", supportPhone: "" });
    } else {
      setError(json.error?.message ?? "Could not add courier partner.");
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Shipping Settings"
        description="Exclusively weight-based INR shipping slabs (inclusive bounds). No location, PIN, distance, or promotional free shipping."
        actions={
          <AdminButton variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </AdminButton>
        }
      />

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

      {data && (
        <>
          {(data.overlaps.length > 0 || data.gaps.length > 0 || data.missingWeightSkus.length > 0) && (
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                Configuration Diagnostics
              </div>
              {data.overlaps.length > 0 && <p>Overlapping active ranges detected: {data.overlaps.length}</p>}
              {data.gaps.length > 0 && (
                <p>Uncovered weight ranges: {data.gaps.map((g) => `${g.gapStartGrams}–${g.gapEndGrams} g`).join(", ")}</p>
              )}
              {data.missingWeightSkus.length > 0 && (
                <p>{data.missingWeightSkus.length} active SKU(s) are missing shipping weights ({data.missingWeightSkus.slice(0, 6).map((s) => s.sku).join(", ")}).</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <AdminSectionPanel title="Weight-Based Shipping Slabs">
                {data.slabs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#64748B]">No genuine shipping slabs configured yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E6EB] text-xs font-medium uppercase tracking-wide text-[#64748B]">
                          <th className="py-2 pr-3">Range (g)</th>
                          <th className="py-2 pr-3">Charge (INR)</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Orders</th>
                          <th className="py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6EB]">
                        {data.slabs.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 pr-3 font-medium text-[#171B1E]">
                              {s.minWeightGrams}–{s.maxWeightGrams} g
                              {s.label && <div className="text-xs font-normal text-[#64748B]">{s.label}</div>}
                            </td>
                            <td className="py-2.5 pr-3">₹{s.chargeInr}</td>
                            <td className="py-2.5 pr-3">
                              <AdminStatusBadge tone={s.archivedAt ? "neutral" : s.isActive ? "success" : "warning"}>
                                {s.archivedAt ? "Archived" : s.isActive ? "Active" : "Inactive"}
                              </AdminStatusBadge>
                            </td>
                            <td className="py-2.5 pr-3 text-[#64748B]">{s.orderCount}</td>
                            <td className="py-2.5">
                              {data.canManage && !s.archivedAt && (
                                <div className="flex gap-2">
                                  <button type="button" className="text-xs font-medium text-[#102B3F] hover:underline" onClick={() => setForm({ id: s.id, label: s.label ?? "", minWeightGrams: String(s.minWeightGrams), maxWeightGrams: String(s.maxWeightGrams), chargeInr: s.chargeInr, isActive: s.isActive })}>
                                    Edit
                                  </button>
                                  <button type="button" className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline" onClick={() => void handleArchive(s.id)}>
                                    <Trash2 className="h-3 w-3" aria-hidden="true" /> Archive
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {data.canManage && (
                  <form onSubmit={(e) => void handleSaveSlab(e)} className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E6EB] pt-4 sm:grid-cols-2 lg:grid-cols-5">
                    <input type="text" placeholder="Label (optional)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                    <input type="number" min={0} required placeholder="Min (g)" value={form.minWeightGrams} onChange={(e) => setForm({ ...form, minWeightGrams: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                    <input type="number" min={0} required placeholder="Max (g)" value={form.maxWeightGrams} onChange={(e) => setForm({ ...form, maxWeightGrams: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                    <input type="number" min={0} step="0.01" required placeholder="Charge ₹" value={form.chargeInr} onChange={(e) => setForm({ ...form, chargeInr: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                    <AdminButton type="submit" disabled={saving}>
                      <Plus className="h-4 w-4" aria-hidden="true" /> {form.id ? "Update" : "Add Slab"}
                    </AdminButton>
                  </form>
                )}
              </AdminSectionPanel>
            </div>

            <AdminSectionPanel title="Shipping Calculator Preview">
              <div className="space-y-3">
                <p className="text-xs text-[#64748B]">Enter combined packaged shipment weight (SKU weight × quantity) to verify the matching INR charge.</p>
                <div className="flex gap-2">
                  <input type="number" min={0} value={calcWeight} onChange={(e) => setCalcWeight(e.target.value)} className="w-full rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" placeholder="Weight in grams" />
                  <AdminButton variant="secondary" onClick={() => void runCalc()}>
                    <Calculator className="h-4 w-4" aria-hidden="true" /> Check
                  </AdminButton>
                </div>
                {calcResult && (
                  <div className={`rounded-lg border p-3 text-sm ${calcResult.matched ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
                    <div className="font-semibold">{calcResult.matched ? `₹${calcResult.chargeInr}` : "No matching slab"}</div>
                    <div className="text-xs">{calcResult.message}</div>
                  </div>
                )}
              </div>
            </AdminSectionPanel>
          </div>

          <AdminSectionPanel title="Reusable Courier Directory (Manual Tracking)">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.couriers.length === 0 ? (
                <p className="text-sm text-[#64748B]">No couriers added yet. Add frequently used courier partners for manual dispatch.</p>
              ) : (
                data.couriers.map((c) => (
                  <div key={c.id} className="rounded-lg border border-[#E2E6EB] p-3">
                    <div className="flex items-center gap-2 font-medium text-[#171B1E]">
                      <Truck className="h-4 w-4 text-[#294B60]" aria-hidden="true" />
                      {c.name}
                    </div>
                    {c.trackingUrlTemplate && <div className="mt-1 truncate font-mono text-xs text-[#64748B]">{c.trackingUrlTemplate}</div>}
                    {c.supportPhone && <div className="mt-0.5 text-xs text-[#64748B]">{c.supportPhone}</div>}
                  </div>
                ))
              )}
            </div>
            {data.canManage && (
              <form onSubmit={(e) => void handleSaveCourier(e)} className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E2E6EB] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <input type="text" required placeholder="Courier name" value={courierForm.name} onChange={(e) => setCourierForm({ ...courierForm, name: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                <input type="url" placeholder="https://tracking.example/{{awb}}" value={courierForm.trackingUrlTemplate} onChange={(e) => setCourierForm({ ...courierForm, trackingUrlTemplate: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                <input type="text" placeholder="Support phone (optional)" value={courierForm.supportPhone} onChange={(e) => setCourierForm({ ...courierForm, supportPhone: e.target.value })} className="rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                <AdminButton type="submit">Add Courier</AdminButton>
              </form>
            )}
          </AdminSectionPanel>
        </>
      )}
    </div>
  );
}
