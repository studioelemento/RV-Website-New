"use client";

import { useEffect, useState } from "react";
import { Download, Inbox, Lock, MessageSquarePlus, RefreshCw, Search } from "lucide-react";
import type { AdminEnquiryListItemDto } from "@shared/cms";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

type Props = { canManage?: boolean };

const STATUSES = ["NEW", "IN_PROGRESS", "AWAITING_RESPONSE", "RESOLVED", "CLOSED", "SPAM"] as const;

export function EnquiriesManagementView({ canManage = true }: Props) {
  const [items, setItems] = useState<AdminEnquiryListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string>("");
  const [noteInput, setNoteInput] = useState("");

  async function load(q = search, s = statusFilter, c = categoryFilter) {
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("search", q.trim());
    if (s !== "ALL") sp.set("status", s);
    if (c !== "ALL") sp.set("category", c);
    try {
      const res = await fetch(`/api/enquiries?${sp.toString()}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { items?: AdminEnquiryListItemDto[] }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Unable to load enquiries.");
        return;
      }
      const next = json.data?.items ?? [];
      setItems(next);
      if (!selectedId && next[0]) setSelectedId(next[0].id);
    } catch {
      setError("Network error loading enquiries.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/enquiries", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        const p = j as { ok?: boolean; data?: { items?: AdminEnquiryListItemDto[] }; error?: { message?: string } };
        if (!ok || !p.ok) setError(p.error?.message ?? "Unable to load enquiries.");
        else {
          const next = p.data?.items ?? [];
          setItems(next);
          if (next[0]) setSelectedId(next[0].id);
        }
      })
      .catch(() => { if (active) setError("Network error loading enquiries."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  async function updateEnquiry(id: string, body: { status?: string; legalHold?: boolean }) {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/enquiries", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) {
      setError(json.error?.message ?? "Could not update enquiry.");
      return;
    }
    setNotice("Enquiry updated.");
    await load();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !noteInput.trim()) return;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected.id, content: noteInput }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) {
      setError(json.error?.message ?? "Could not save note.");
      return;
    }
    setNoteInput("");
    setNotice("Internal note added.");
    await load();
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Business Enquiries"
        description="Track submitted enquiries, status history, internal notes, legal holds, and formula-safe CSV exports."
        actions={
          <div className="flex items-center gap-2">
            <AdminButton
              variant="secondary"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => {
                const a = document.createElement("a");
                a.href = "/api/enquiries/export";
                a.download = "rv-brothers-enquiries.csv";
                a.click();
              }}
            >
              Export CSV
            </AdminButton>
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => load()} disabled={loading}>
              Refresh
            </AdminButton>
          </div>
        }
      />

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div> : null}

      <AdminSectionPanel title="Filter Enquiries" description={`${items.length} record(s)`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") load(search, statusFilter, categoryFilter); }}
              placeholder="Search reference, name, email, or subject..."
              className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-8 pr-3 text-xs text-[#171B1E]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); load(search, e.target.value, categoryFilter); }}
            className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
          >
            <option value="ALL">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); load(search, statusFilter, e.target.value); }}
            className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
          >
            <option value="ALL">All Categories</option>
            <option value="GENERAL">General</option>
            <option value="INDUSTRIAL_FASTENERS_BEARINGS">Industrial Fasteners & Bearings</option>
            <option value="EDUCATIONAL_TOYS">Educational Toys</option>
            <option value="FMCG_HEALTH_ESSENTIALS">FMCG & Health Essentials</option>
            <option value="DISTRIBUTION_PARTNERSHIPS">Distribution Partnerships</option>
            <option value="PRODUCT_ORDER_SUPPORT">Product & Order Support</option>
          </select>
          <AdminButton variant="secondary" size="sm" onClick={() => load(search, statusFilter, categoryFilter)}>Apply</AdminButton>
        </div>
      </AdminSectionPanel>

      {loading ? (
        <div className="rounded-xl border border-[#E2E6EB] bg-white p-10 text-center text-sm text-[#64748B]">Loading enquiries...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white py-12 text-center text-sm text-[#64748B]">
          <Inbox className="mx-auto mb-2 h-6 w-6 text-[#94A3B8]" />
          No enquiries match this filter.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="max-h-[640px] space-y-2 overflow-y-auto pr-1">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                  item.id === selectedId ? "border-[#102B3F] bg-[#F4F6F9]" : "border-[#E2E6EB] bg-white hover:bg-[#F8FAFC]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#102B3F]">{item.reference}</span>
                  <AdminStatusBadge
                    tone={item.status === "RESOLVED" || item.status === "CLOSED" ? "success" : item.status === "SPAM" ? "neutral" : "warning"}
                  >
                    {item.status.replaceAll("_", " ")}
                  </AdminStatusBadge>
                </div>
                <div className="mt-1 truncate text-xs font-semibold text-[#171B1E]">{item.subject}</div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">{item.fullName} · {new Date(item.createdAt).toLocaleDateString("en-IN")}</div>
              </button>
            ))}
          </div>

          {selected ? (
            <AdminSectionPanel title={selected.subject} description={`Ref ${selected.reference} · ${selected.category.replaceAll("_", " ")}`}>
              <div className="space-y-5 text-xs">
                <div className="grid gap-3 rounded-lg border border-[#E2E6EB] bg-[#F8FAFC] p-3.5 sm:grid-cols-2">
                  <div><span className="text-[#64748B]">Name:</span> <span className="font-medium text-[#171B1E]">{selected.fullName}</span></div>
                  <div><span className="text-[#64748B]">Organisation:</span> <span className="font-medium text-[#171B1E]">{selected.organisation ?? "—"}</span></div>
                  <div><span className="text-[#64748B]">Email:</span> <span className="font-medium text-[#171B1E]">{selected.email}</span></div>
                  <div><span className="text-[#64748B]">Mobile:</span> <span className="font-medium text-[#171B1E]">{selected.mobile}</span></div>
                </div>

                <div className="whitespace-pre-wrap rounded-lg border border-[#E2E6EB] bg-white p-4 leading-relaxed text-[#171B1E]">
                  {selected.message}
                </div>

                {canManage ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={selected.status}
                      onChange={(e) => updateEnquiry(selected.id, { status: e.target.value })}
                      className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#171B1E]"
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
                    </select>
                    <label className="inline-flex items-center gap-1.5 font-medium text-[#334155]">
                      <input
                        type="checkbox"
                        checked={selected.legalHold}
                        onChange={(e) => updateEnquiry(selected.id, { legalHold: e.target.checked })}
                      />
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                      Legal hold (blocks 24-month privacy anonymisation)
                    </label>
                  </div>
                ) : null}

                {canManage ? (
                  <form onSubmit={addNote} className="space-y-2 border-t border-[#E2E6EB] pt-4">
                    <label className="block font-semibold text-[#171B1E]">Internal Note</label>
                    <textarea
                      rows={2}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add follow-up context (not visible to customer)..."
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#171B1E]"
                    />
                    <AdminButton type="submit" variant="secondary" size="sm" leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}>
                      Add Note
                    </AdminButton>
                  </form>
                ) : null}

                <div className="grid gap-4 border-t border-[#E2E6EB] pt-4 md:grid-cols-2">
                  <div>
                    <h4 className="mb-2 font-semibold text-[#171B1E]">Notes ({selected.notes.length})</h4>
                    <div className="space-y-2">
                      {selected.notes.map((n) => (
                        <div key={n.id} className="rounded-lg border border-[#E2E6EB] p-2.5 text-[11px] text-[#334155]">
                          <p>{n.content}</p>
                          <p className="mt-1 text-[#94A3B8]">{new Date(n.createdAt).toLocaleString("en-IN")}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="mb-2 font-semibold text-[#171B1E]">Status History ({selected.history.length})</h4>
                    <div className="space-y-2">
                      {selected.history.map((h) => (
                        <div key={h.id} className="rounded-lg border border-[#E2E6EB] p-2.5 text-[11px] text-[#334155]">
                          <span>{h.previousStatus ? `${h.previousStatus} → ` : ""}{h.status}</span>
                          <p className="mt-1 text-[#94A3B8]">{new Date(h.changedAt).toLocaleString("en-IN")}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </AdminSectionPanel>
          ) : null}
        </div>
      )}
    </div>
  );
}
