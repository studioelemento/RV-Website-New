"use client";

import { CalendarDays, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { BusinessCalendarSettingsDto } from "@shared/admin-phase9b";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge, useAdminToast } from "@/components/ui";

const DAYS = [
  { bit: 0, label: "Mon" },
  { bit: 1, label: "Tue" },
  { bit: 2, label: "Wed" },
  { bit: 3, label: "Thu" },
  { bit: 4, label: "Fri" },
  { bit: 5, label: "Sat" },
  { bit: 6, label: "Sun" },
];

export function BusinessCalendarView({ canConfigure }: { canConfigure: boolean }) {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<BusinessCalendarSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [workdaysMask, setWorkdaysMask] = useState(31);
  const [dispatchMin, setDispatchMin] = useState(1);
  const [dispatchMax, setDispatchMax] = useState(2);
  const [refundDays, setRefundDays] = useState(5);

  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayNotes, setHolidayNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/business-calendar", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: BusinessCalendarSettingsDto };
      if (res.ok && json.ok && json.data) {
        setData(json.data);
        setWorkdaysMask(json.data.workdaysMask);
        setDispatchMin(json.data.dispatchMinBusinessDays);
        setDispatchMax(json.data.dispatchMaxBusinessDays);
        setRefundDays(json.data.refundInitiationBusinessDays);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveRules(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings/business-calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workdaysMask,
          dispatchMinBusinessDays: Number(dispatchMin),
          dispatchMaxBusinessDays: Number(dispatchMax),
          refundInitiationBusinessDays: Number(refundDays),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: BusinessCalendarSettingsDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to save calendar rules." });
        return;
      }
      setData(json.data);
      pushToast({ tone: "success", title: "Business calendar rules updated (historical deadlines preserved)." });
    } finally {
      setSaving(false);
    }
  }

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings/business-calendar/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holidayDate, name: holidayName, notes: holidayNotes }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: BusinessCalendarSettingsDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to add holiday." });
        return;
      }
      setData(json.data);
      setHolidayDate("");
      setHolidayName("");
      setHolidayNotes("");
      pushToast({ tone: "success", title: "Holiday added to business calendar." });
    } finally {
      setSaving(false);
    }
  }

  async function removeHoliday(id: string) {
    setSaving(true);
    try {
      const res = await fetch(`/api/settings/business-calendar/holidays?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const json = (await res.json()) as { ok?: boolean; data?: BusinessCalendarSettingsDto };
      if (res.ok && json.ok && json.data) {
        setData(json.data);
        pushToast({ tone: "success", title: "Holiday removed." });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      <AdminPageHeader
        title="Business Day Calendar"
        description="Configure operating weekdays and holiday exclusions in Asia/Kolkata for new dispatch (1–2 business days) and refund initiation (5 business days) deadlines."
      />

      <AdminSectionPanel title="Operating Weekdays & SLA Rules (Asia/Kolkata)">
        {loading ? (
          <p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading calendar...</p>
        ) : (
          <form onSubmit={(e) => void saveRules(e)} style={{ display: "grid", gap: "0.9rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {DAYS.map((d) => {
                const active = (workdaysMask & (1 << d.bit)) !== 0;
                return (
                  <button
                    key={d.bit}
                    type="button"
                    disabled={!canConfigure}
                    onClick={() => setWorkdaysMask((m) => m ^ (1 << d.bit))}
                    style={{
                      padding: "0.45rem 0.9rem",
                      borderRadius: "0.45rem",
                      border: `1px solid ${active ? "#102B3F" : "var(--admin-border)"}`,
                      background: active ? "#102B3F" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "var(--admin-muted)",
                      fontWeight: 600,
                      fontSize: "0.84rem",
                      cursor: canConfigure ? "pointer" : "default",
                    }}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" }}>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
                Dispatch min (business days)
                <input type="number" min={0} max={30} className="admin-input" disabled={!canConfigure} value={dispatchMin} onChange={(e) => setDispatchMin(Number(e.target.value))} />
              </label>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
                Dispatch max (business days)
                <input type="number" min={0} max={30} className="admin-input" disabled={!canConfigure} value={dispatchMax} onChange={(e) => setDispatchMax(Number(e.target.value))} />
              </label>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.83rem", fontWeight: 500 }}>
                Refund initiation deadline (business days)
                <input type="number" min={1} max={30} className="admin-input" disabled={!canConfigure} value={refundDays} onChange={(e) => setRefundDays(Number(e.target.value))} />
              </label>
            </div>
            <p style={{ margin: 0, fontSize: "0.79rem", color: "var(--admin-muted)" }}>
              Changes apply only to newly calculated deadlines; existing historical order and refund deadlines remain preserved. Statutory calendar-day rules are never treated as business days.
            </p>
            {canConfigure && (
              <div>
                <AdminButton type="submit" variant="primary" leftIcon={<Save size={15} aria-hidden="true" />} disabled={saving}>
                  Save Calendar Rules
                </AdminButton>
              </div>
            )}
          </form>
        )}
      </AdminSectionPanel>

      <AdminSectionPanel title="Configured Holiday Dates">
        {canConfigure && (
          <form onSubmit={(e) => void addHoliday(e)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.65rem", marginBottom: "1rem", paddingBottom: "1rem", borderBottom: "1px solid var(--admin-border)" }}>
            <input type="date" required aria-label="Holiday date" className="admin-input" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} />
            <input required aria-label="Holiday name" className="admin-input" placeholder="Holiday name (e.g., Independence Day)" value={holidayName} onChange={(e) => setHolidayName(e.target.value)} />
            <input aria-label="Holiday notes" className="admin-input" placeholder="Optional note..." value={holidayNotes} onChange={(e) => setHolidayNotes(e.target.value)} />
            <div>
              <AdminButton type="submit" variant="primary" leftIcon={<Plus size={15} aria-hidden="true" />} disabled={saving}>
                Add Holiday
              </AdminButton>
            </div>
          </form>
        )}

        {(!data || data.holidays.length === 0) ? (
          <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>No company holidays configured yet. Add verified holidays before launch.</p>
        ) : (
          <div style={{ display: "grid", gap: "0.5rem" }}>
            {data.holidays.map((h) => (
              <div key={h.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", padding: "0.6rem 0.75rem", border: "1px solid var(--admin-border)", borderRadius: "0.45rem", fontSize: "0.85rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                  <CalendarDays size={15} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
                  <strong>{h.holidayDate}</strong>
                  <span>{h.name}</span>
                  <AdminStatusBadge tone={h.isActive ? "success" : "neutral"}>{h.isActive ? "Active" : "Inactive"}</AdminStatusBadge>
                  {h.notes && <span style={{ fontSize: "0.78rem", color: "var(--admin-muted)" }}>{h.notes}</span>}
                </div>
                {canConfigure && (
                  <AdminButton variant="secondary" size="sm" leftIcon={<Trash2 size={13} aria-hidden="true" />} disabled={saving} onClick={() => void removeHoliday(h.id)}>
                    Remove
                  </AdminButton>
                )}
              </div>
            ))}
          </div>
        )}
      </AdminSectionPanel>
    </div>
  );
}
