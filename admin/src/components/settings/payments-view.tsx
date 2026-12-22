"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CreditCard, RefreshCw, Settings2, Webhook } from "lucide-react";
import type { AdminPaymentsOverviewDto } from "@shared/payments";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PaymentsTransactionsView() {
  const [data, setData] = useState<AdminPaymentsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"transactions" | "webhooks">("transactions");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/payments", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: AdminPaymentsOverviewDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message ?? "Unable to load payment transactions.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Network error loading payment transactions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/payments", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        const payload = json as { ok?: boolean; data?: AdminPaymentsOverviewDto; error?: { message?: string } };
        if (!ok || !payload.ok || !payload.data) {
          setError(payload.error?.message ?? "Unable to load payment transactions.");
          return;
        }
        setData(payload.data);
      })
      .catch(() => {
        if (active) setError("Network error loading payment transactions.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const txBadge = (status: string): "success" | "warning" | "danger" | "neutral" | "info" => {
    if (status === "PAID") return "success";
    if (status === "FAILED" || status === "EXPIRED") return "danger";
    if (status === "PENDING" || status === "PROCESSING") return "warning";
    return "neutral";
  };

  const whBadge = (status: string): "success" | "warning" | "danger" | "neutral" | "info" => {
    if (status === "PROCESSED") return "success";
    if (status === "EXCEPTION" || status === "FAILED") return "danger";
    if (status === "IGNORED") return "neutral";
    return "warning";
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Payments & Transactions"
        description="Operational Razorpay payment attempts, environment isolation, and verified webhook receipts."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/settings/integrations"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EB] bg-white px-3 py-2 text-sm font-medium text-[#102B3F] hover:bg-[#F4F6F9]"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Integrations
            </Link>
            <AdminButton variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </AdminButton>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {data && (
        <>
          {data.summary.webhookExceptionCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <div>
                <strong>{data.summary.webhookExceptionCount} webhook exception(s) require review.</strong>{" "}
                Late captured payments or account/amount mismatches are logged under{" "}
                <button
                  type="button"
                  onClick={() => setTab("webhooks")}
                  className="font-semibold underline hover:text-amber-900"
                >
                  Webhook Receipts
                </button>{" "}
                without auto-confirming expired orders or overselling stock.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E2E6EB] bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">Razorpay Status</p>
              <div className="mt-2 flex items-center gap-2">
                {data.integrationEnabled ? (
                  <CheckCircle2 className="h-4 w-4 text-[#16835F]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                )}
                <span className="text-base font-semibold text-[#171B1E]">
                  {data.integrationEnabled ? `Enabled (${data.activeMode})` : `Disabled (${data.activeMode})`}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E6EB] bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">Payment Attempts</p>
              <p className="mt-2 text-2xl font-semibold text-[#171B1E]">{data.summary.totalAttempts}</p>
              <p className="text-xs text-[#64748B]">
                {data.summary.paidCount} paid · {data.summary.failedCount} failed · {data.summary.pendingCount} pending
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E6EB] bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">Webhooks Processed</p>
              <p className="mt-2 text-2xl font-semibold text-[#171B1E]">{data.summary.webhookProcessedCount}</p>
              <p className="text-xs text-[#64748B]">HMAC-verified &amp; idempotent</p>
            </div>
            <div className="rounded-xl border border-[#E2E6EB] bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">Webhook Exceptions</p>
              <p className="mt-2 text-2xl font-semibold text-[#171B1E]">{data.summary.webhookExceptionCount}</p>
              <p className="text-xs text-[#64748B]">Late payments &amp; mismatches</p>
            </div>
          </div>

          <div className="flex items-center gap-2 border-b border-[#E2E6EB]">
            <button
              type="button"
              onClick={() => setTab("transactions")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === "transactions"
                  ? "border-[#102B3F] text-[#102B3F]"
                  : "border-transparent text-[#64748B] hover:text-[#171B1E]"
              }`}
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Payment Transactions ({data.transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("webhooks")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === "webhooks"
                  ? "border-[#102B3F] text-[#102B3F]"
                  : "border-transparent text-[#64748B] hover:text-[#171B1E]"
              }`}
            >
              <Webhook className="h-4 w-4" aria-hidden="true" />
              Webhook Receipts ({data.webhooks.length})
            </button>
          </div>

          {tab === "transactions" ? (
            <AdminSectionPanel title="Recent Payment Attempts">
              {data.transactions.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#64748B]">No payment attempts recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E6EB] text-xs font-medium uppercase tracking-wide text-[#64748B]">
                        <th className="py-2.5 pr-4">Order</th>
                        <th className="py-2.5 pr-4">Mode</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Amount</th>
                        <th className="py-2.5 pr-4">Gateway Order / Payment ID</th>
                        <th className="py-2.5 pr-4">Notes</th>
                        <th className="py-2.5">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6EB]">
                      {data.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 pr-4">
                            <Link href={`/orders/${tx.orderId}`} className="font-medium text-[#102B3F] hover:underline">
                              {tx.orderReference}
                            </Link>
                            <div className="text-xs text-[#64748B]">{tx.customerName}</div>
                          </td>
                          <td className="py-3 pr-4">
                            <AdminStatusBadge tone={tx.integrationMode === "LIVE" ? "info" : "neutral"}>
                              {tx.integrationMode ?? "LEGACY"}
                            </AdminStatusBadge>
                          </td>
                          <td className="py-3 pr-4">
                            <AdminStatusBadge tone={txBadge(tx.status)}>{tx.status}</AdminStatusBadge>
                          </td>
                          <td className="py-3 pr-4 font-medium text-[#171B1E]">₹{tx.amountInr}</td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#475569]">
                            <div>{tx.gatewayOrderId ?? "—"}</div>
                            {tx.gatewayPaymentId && <div className="text-[#64748B]">{tx.gatewayPaymentId}</div>}
                          </td>
                          <td className="max-w-[220px] py-3 pr-4 text-xs text-[#64748B]">
                            {tx.failureReason ?? (tx.stockDeductedAt ? "Stock deducted" : "—")}
                          </td>
                          <td className="whitespace-nowrap py-3 text-xs text-[#64748B]">{formatDate(tx.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminSectionPanel>
          ) : (
            <AdminSectionPanel title="Recent Razorpay Webhook Receipts">
              {data.webhooks.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#64748B]">No Razorpay webhook events received yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E6EB] text-xs font-medium uppercase tracking-wide text-[#64748B]">
                        <th className="py-2.5 pr-4">Event</th>
                        <th className="py-2.5 pr-4">Mode</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Order Ref</th>
                        <th className="py-2.5 pr-4">Outcome</th>
                        <th className="py-2.5">Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6EB]">
                      {data.webhooks.map((wh) => (
                        <tr key={wh.id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-[#171B1E]">{wh.eventType}</div>
                            <div className="font-mono text-xs text-[#64748B]">{wh.eventId}</div>
                          </td>
                          <td className="py-3 pr-4">
                            <AdminStatusBadge tone={wh.mode === "LIVE" ? "info" : "neutral"}>{wh.mode}</AdminStatusBadge>
                          </td>
                          <td className="py-3 pr-4">
                            <AdminStatusBadge tone={whBadge(wh.processingStatus)}>{wh.processingStatus}</AdminStatusBadge>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#475569]">{wh.orderReference ?? "—"}</td>
                          <td className="max-w-[240px] py-3 pr-4 text-xs text-[#64748B]">
                            <div>{wh.outcomeCode ?? "—"}</div>
                            {wh.errorMessage && <div className="text-red-700">{wh.errorMessage}</div>}
                          </td>
                          <td className="whitespace-nowrap py-3 text-xs text-[#64748B]">{formatDate(wh.receivedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminSectionPanel>
          )}
        </>
      )}
    </div>
  );
}
