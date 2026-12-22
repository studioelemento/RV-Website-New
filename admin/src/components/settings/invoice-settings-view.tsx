"use client";

import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { BusinessRegistrationCategory, SupplierInvoiceSettingsDto } from "@shared/admin-phase9b";
import { AdminButton, AdminPageHeader, AdminSectionPanel, useAdminToast } from "@/components/ui";

export function InvoiceSettingsView({ canConfigure }: { canConfigure: boolean }) {
  const { pushToast } = useAdminToast();
  const [settings, setSettings] = useState<SupplierInvoiceSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    legalBusinessName: "",
    tradingName: "",
    registeredAddressLine1: "",
    registeredAddressLine2: "",
    city: "",
    stateCode: "",
    stateName: "",
    postalCode: "",
    gstin: "",
    pan: "",
    registrationCategory: "UNSPECIFIED" as BusinessRegistrationCategory,
    contactEmail: "",
    contactPhone: "",
    websiteUrl: "",
    invoiceSeriesPrefix: "RVB/I",
    creditNoteSeriesPrefix: "RVB/C",
    eInvoicingApplicable: false,
    hsnMinDigits: 4,
    footerNote: "",
    issuanceEnabled: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/invoicing", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: SupplierInvoiceSettingsDto };
      if (res.ok && json.ok && json.data) {
        setSettings(json.data);
        setForm({
          legalBusinessName: json.data.legalBusinessName ?? "",
          tradingName: json.data.tradingName ?? "",
          registeredAddressLine1: json.data.registeredAddressLine1 ?? "",
          registeredAddressLine2: json.data.registeredAddressLine2 ?? "",
          city: json.data.city ?? "",
          stateCode: json.data.stateCode ?? "",
          stateName: json.data.stateName ?? "",
          postalCode: json.data.postalCode ?? "",
          gstin: json.data.gstin ?? "",
          pan: json.data.pan ?? "",
          registrationCategory: json.data.registrationCategory,
          contactEmail: json.data.contactEmail ?? "",
          contactPhone: json.data.contactPhone ?? "",
          websiteUrl: json.data.websiteUrl ?? "",
          invoiceSeriesPrefix: json.data.invoiceSeriesPrefix,
          creditNoteSeriesPrefix: json.data.creditNoteSeriesPrefix,
          eInvoicingApplicable: json.data.eInvoicingApplicable,
          hsnMinDigits: json.data.hsnMinDigits,
          footerNote: json.data.footerNote ?? "",
          issuanceEnabled: json.data.issuanceEnabled,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings/invoicing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { ok?: boolean; data?: SupplierInvoiceSettingsDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Failed to save invoicing settings." });
        return;
      }
      setSettings(json.data);
      pushToast({ tone: "success", title: "Supplier invoicing settings saved." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      <AdminPageHeader
        title="Supplier & Invoicing Settings"
        description="Verified GST legal identity and CGST Rule 46(b) document numbering series. Genuine tax invoice issuance stays blocked until required fields are completed and confirmed."
      />

      {settings && !settings.readyForGenuineIssuance && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            <strong>Genuine tax-document issuance is blocked.</strong>{" "}
            {settings.missingRequiredForIssuance.length > 0
              ? `Missing required particulars: ${settings.missingRequiredForIssuance.join(", ")}.`
              : "Enable genuine issuance after confirming legal details with your accountant."}
          </span>
        </div>
      )}

      {settings?.readyForGenuineIssuance && (
        <div role="status" className="admin-alert" style={{ background: "#F0FDF4", border: "1px solid #86EFAC", color: "#166534" }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>Verified supplier details are complete and genuine tax invoice issuance is enabled.</span>
        </div>
      )}

      <AdminSectionPanel title="Legal Business Identity & Numbering">
        {loading ? (
          <p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading settings...</p>
        ) : (
          <form onSubmit={(e) => void save(e)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.85rem" }}>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Legal business name
              <input className="admin-input" disabled={!canConfigure} value={form.legalBusinessName} onChange={(e) => setForm({ ...form, legalBusinessName: e.target.value })} placeholder="Confirmed registered entity name" />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Trading name
              <input className="admin-input" disabled={!canConfigure} value={form.tradingName} onChange={(e) => setForm({ ...form, tradingName: e.target.value })} placeholder="RV Brothers Business Consortium" />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Registration category
              <select className="admin-input" disabled={!canConfigure} value={form.registrationCategory} onChange={(e) => setForm({ ...form, registrationCategory: e.target.value as BusinessRegistrationCategory })}>
                <option value="UNSPECIFIED">Unspecified (blocks issuance)</option>
                <option value="REGULAR">Regular GST Taxpayer</option>
                <option value="COMPOSITION">Composition Scheme</option>
                <option value="UNREGISTERED">Unregistered</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              GSTIN (15 characters)
              <input className="admin-input" disabled={!canConfigure} maxLength={15} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="Pending owner confirmation" />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Registered address line 1
              <input className="admin-input" disabled={!canConfigure} value={form.registeredAddressLine1} onChange={(e) => setForm({ ...form, registeredAddressLine1: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Registered address line 2
              <input className="admin-input" disabled={!canConfigure} value={form.registeredAddressLine2} onChange={(e) => setForm({ ...form, registeredAddressLine2: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              City
              <input className="admin-input" disabled={!canConfigure} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Supplier state name
              <input className="admin-input" disabled={!canConfigure} value={form.stateName} onChange={(e) => setForm({ ...form, stateName: e.target.value })} placeholder="e.g., Kerala" />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Supplier state code (2 chars)
              <input className="admin-input" disabled={!canConfigure} maxLength={2} value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value.toUpperCase() })} placeholder="e.g., KL" />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Postal code
              <input className="admin-input" disabled={!canConfigure} maxLength={10} value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Invoice series prefix (max 6 chars)
              <input className="admin-input" disabled={!canConfigure} maxLength={6} value={form.invoiceSeriesPrefix} onChange={(e) => setForm({ ...form, invoiceSeriesPrefix: e.target.value.toUpperCase() })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Credit note series prefix (max 6 chars)
              <input className="admin-input" disabled={!canConfigure} maxLength={6} value={form.creditNoteSeriesPrefix} onChange={(e) => setForm({ ...form, creditNoteSeriesPrefix: e.target.value.toUpperCase() })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Minimum HSN digits (CBIC 78/2020)
              <select className="admin-input" disabled={!canConfigure} value={form.hsnMinDigits} onChange={(e) => setForm({ ...form, hsnMinDigits: Number(e.target.value) })}>
                <option value={4}>4 digits (turnover up to INR 5 Cr)</option>
                <option value={6}>6 digits (turnover above INR 5 Cr)</option>
                <option value={8}>8 digits</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Contact email
              <input type="email" className="admin-input" disabled={!canConfigure} value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Contact phone
              <input className="admin-input" disabled={!canConfigure} value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
            </label>
            <label style={{ gridColumn: "1 / -1", display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
              Document footer note
              <input className="admin-input" disabled={!canConfigure} value={form.footerNote} onChange={(e) => setForm({ ...form, footerNote: e.target.value })} placeholder="Optional footer note printed on PDFs" />
            </label>
            <div style={{ gridColumn: "1 / -1", display: "grid", gap: "0.5rem" }}>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.85rem" }}>
                <input type="checkbox" disabled={!canConfigure} checked={form.eInvoicingApplicable} onChange={(e) => setForm({ ...form, eInvoicingApplicable: e.target.checked })} />
                <span>E-invoicing (IRN/QR) applicable (AATO &gt; INR 5 Cr per CBIC Notification 10/2023)</span>
              </label>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.85rem" }}>
                <input type="checkbox" disabled={!canConfigure} checked={form.issuanceEnabled} onChange={(e) => setForm({ ...form, issuanceEnabled: e.target.checked })} />
                <span>Enable genuine tax-document issuance (requires complete legal details verified with accountant)</span>
              </label>
            </div>
            {canConfigure && (
              <div style={{ gridColumn: "1 / -1" }}>
                <AdminButton type="submit" variant="primary" leftIcon={<Save size={15} aria-hidden="true" />} disabled={saving}>
                  Save Invoicing Settings
                </AdminButton>
              </div>
            )}
          </form>
        )}
      </AdminSectionPanel>
    </div>
  );
}
