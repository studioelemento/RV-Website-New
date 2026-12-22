"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Mail, Play, RefreshCw, RotateCcw, ScrollText } from "lucide-react";
import type { EmailTemplateDto, NotificationLogDto, ScheduledJobStatusDto } from "@shared/phase10b";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

export function NotificationsOpsView() {
  const [tab, setTab] = useState<"templates" | "logs" | "jobs">("templates");
  const [templates, setTemplates] = useState<EmailTemplateDto[]>([]);
  const [logs, setLogs] = useState<NotificationLogDto[]>([]);
  const [jobs, setJobs] = useState<ScheduledJobStatusDto[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    const [tRes, lRes, jRes] = await Promise.all([
      fetch("/api/notifications/templates", { cache: "no-store" }),
      fetch("/api/notifications/logs", { cache: "no-store" }),
      fetch("/api/scheduled-tasks", { cache: "no-store" }),
    ]);
    const tj = (await tRes.json().catch(() => ({}))) as { ok?: boolean; data?: { templates?: EmailTemplateDto[] } };
    const lj = (await lRes.json().catch(() => ({}))) as { ok?: boolean; data?: { logs?: NotificationLogDto[] } };
    const jj = (await jRes.json().catch(() => ({}))) as { ok?: boolean; data?: { jobs?: ScheduledJobStatusDto[] } };
    if (tRes.ok && tj.ok && tj.data?.templates) {
      setTemplates(tj.data.templates);
      if (!selectedKey && tj.data.templates[0]) {
        setSelectedKey(tj.data.templates[0].key);
        setEditSubject(tj.data.templates[0].subject);
        setEditBody(tj.data.templates[0].bodyHtml);
      }
    }
    if (lRes.ok && lj.ok && lj.data?.logs) setLogs(lj.data.logs);
    if (jRes.ok && jj.ok && jj.data?.jobs) setJobs(jj.data.jobs);
  }, [selectedKey]);

  useEffect(() => {
    const t = window.setTimeout(() => { void loadAll(); }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const activeTemplate = templates.find((t) => t.key === selectedKey) ?? null;

  async function saveTemplate() {
    if (!activeTemplate) return;
    setError(null); setNotice(null);
    const res = await fetch("/api/notifications/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: activeTemplate.key, subject: editSubject, bodyHtml: editBody }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
    if (!res.ok || !json.ok) setError(json.error?.message ?? "Could not save template.");
    else { setNotice("Template updated and previous version archived."); await loadAll(); }
  }

  async function restoreTemplate() {
    if (!activeTemplate) return;
    const res = await fetch("/api/notifications/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: activeTemplate.key, action: "restore" }),
    });
    if (res.ok) { setNotice("Restored default branded template."); await loadAll(); }
  }

  async function runJob(jobName: string) {
    setError(null); setNotice(null);
    const res = await fetch("/api/scheduled-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobName }),
    });
    const json = (await res.json()) as { ok?: boolean; data?: { status?: string }; error?: { message?: string } };
    if (!res.ok || !json.ok) setError(json.error?.message ?? "Job failed.");
    else { setNotice(`Job '${jobName}' finished with status ${json.data?.status ?? "DONE"}.`); await loadAll(); }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Notifications & Scheduled Tasks"
        description="Branded email templates (12 customer + 6 admin), durable SMTP delivery logs, and Hostinger Cron-compatible scheduled task status."
        actions={<AdminButton variant="secondary" onClick={() => void loadAll()}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</AdminButton>}
      />

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</div>}

      <div className="flex flex-wrap gap-2 border-b border-[#E2E6EB]">
        <button type="button" onClick={() => setTab("templates")} className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${tab === "templates" ? "border-[#102B3F] text-[#102B3F]" : "border-transparent text-[#64748B]"}`}>
          <Mail className="h-4 w-4" aria-hidden="true" /> Email Templates ({templates.length})
        </button>
        <button type="button" onClick={() => setTab("logs")} className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${tab === "logs" ? "border-[#102B3F] text-[#102B3F]" : "border-transparent text-[#64748B]"}`}>
          <ScrollText className="h-4 w-4" aria-hidden="true" /> Notification Logs ({logs.length})
        </button>
        <button type="button" onClick={() => setTab("jobs")} className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${tab === "jobs" ? "border-[#102B3F] text-[#102B3F]" : "border-transparent text-[#64748B]"}`}>
          <Clock className="h-4 w-4" aria-hidden="true" /> Scheduled Task Status ({jobs.length})
        </button>
      </div>

      {tab === "templates" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <AdminSectionPanel title="Templates">
            <div className="max-h-[520px] space-y-1 overflow-y-auto">
              {templates.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => { setSelectedKey(t.key); setEditSubject(t.subject); setEditBody(t.bodyHtml); }}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm ${selectedKey === t.key ? "bg-[#102B3F] text-white" : "hover:bg-[#F4F6F9] text-[#171B1E]"}`}
                >
                  <div className="font-medium">{t.name}</div>
                  <div className={`text-xs ${selectedKey === t.key ? "text-slate-300" : "text-[#64748B]"}`}>{t.category} · v{t.version}{t.isEssential ? " · Essential" : ""}</div>
                </button>
              ))}
            </div>
          </AdminSectionPanel>
          <div className="lg:col-span-2">
            {activeTemplate && (
              <AdminSectionPanel title={`Edit: ${activeTemplate.name}`}>
                <div className="space-y-3">
                  <div className="text-xs text-[#64748B]">Allowed placeholders: {activeTemplate.allowedPlaceholders.map((p) => `{{${p}}}`).join(", ")}</div>
                  <input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className="w-full rounded-lg border border-[#E2E6EB] px-3 py-2 text-sm" />
                  <textarea rows={8} value={editBody} onChange={(e) => setEditBody(e.target.value)} className="w-full rounded-lg border border-[#E2E6EB] p-3 font-mono text-xs" />
                  <div className="flex flex-wrap gap-2">
                    <AdminButton onClick={() => void saveTemplate()}>Save Template</AdminButton>
                    <AdminButton variant="secondary" onClick={() => void restoreTemplate()}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restore Default</AdminButton>
                  </div>
                </div>
              </AdminSectionPanel>
            )}
          </div>
        </div>
      )}

      {tab === "logs" && (
        <AdminSectionPanel title="Durable Notification Delivery Logs">
          {logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#64748B]">No notifications recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E6EB] text-xs uppercase text-[#64748B]">
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Recipient</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Attempts</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6EB]">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-3 font-medium">{l.eventType}<div className="text-xs text-[#64748B]">{l.referenceCode ?? "—"}</div></td>
                      <td className="py-2.5 pr-3 text-[#64748B]">{l.maskedRecipient ?? "—"}</td>
                      <td className="py-2.5 pr-3"><AdminStatusBadge tone={l.status === "SENT" ? "success" : l.status.includes("FAILED") ? "danger" : "neutral"}>{l.status}</AdminStatusBadge></td>
                      <td className="py-2.5 pr-3">{l.attempts}/{l.maxAttempts}</td>
                      <td className="py-2.5 text-xs text-[#64748B]">{l.lastError ?? (l.providerMessageId ? `Msg: ${l.providerMessageId}` : "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminSectionPanel>
      )}

      {tab === "jobs" && (
        <AdminSectionPanel title="Hostinger Cron-Compatible Scheduled Jobs">
          <div className="space-y-3">
            {jobs.map((j) => (
              <div key={j.jobName} className="flex flex-col justify-between gap-3 rounded-lg border border-[#E2E6EB] p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2 font-semibold text-[#171B1E]">
                    {j.label}
                    <code className="rounded bg-[#F4F6F9] px-1.5 py-0.5 text-xs font-normal text-[#294B60]">{j.recommendedSchedule}</code>
                    {j.lastRun && <AdminStatusBadge tone={j.lastRun.status === "SUCCEEDED" ? "success" : j.lastRun.status === "FAILED" ? "danger" : "warning"}>{j.lastRun.status}</AdminStatusBadge>}
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{j.description}</p>
                </div>
                <AdminButton variant="secondary" onClick={() => void runJob(j.jobName)}>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" /> Run Now
                </AdminButton>
              </div>
            ))}
          </div>
        </AdminSectionPanel>
      )}
    </div>
  );
}
