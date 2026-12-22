"use client";

import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  Mail,
  Plug,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  IntegrationCardDto,
  IntegrationMode,
  IntegrationsOverviewDto,
  IntegrationProviderKey,
} from "@shared/admin-integrations";
import {
  AdminButton,
  AdminPageHeader,
  AdminSectionPanel,
  AdminSidePanel,
  AdminStatusBadge,
  useAdminToast,
} from "@/components/ui";
import { formatOrderDateTime } from "@/components/orders/order-badges";

function ProviderIcon({ provider }: { provider: IntegrationProviderKey }) {
  const style = { color: "var(--admin-sidebar)" };
  switch (provider) {
    case "RAZORPAY":
      return <CreditCard size={20} style={style} aria-hidden="true" />;
    case "SMTP":
      return <Mail size={20} style={style} aria-hidden="true" />;
    case "CLOUDFLARE_TURNSTILE":
      return <ShieldCheck size={20} style={style} aria-hidden="true" />;
    case "GOOGLE_ANALYTICS":
      return <Activity size={20} style={style} aria-hidden="true" />;
  }
}

function cardBadgeTone(card: IntegrationCardDto) {
  if (card.source === "DECRYPTION_ERROR") return "danger" as const;
  if (card.availability !== "OPERATIONAL") return "neutral" as const;
  if (card.configured && card.isEnabled) return "success" as const;
  if (card.configured) return "info" as const;
  return "warning" as const;
}

export function IntegrationsView() {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<IntegrationsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [panelOpen, setPanelOpen] = useState(false);
  const [gaPanelOpen, setGaPanelOpen] = useState(false);
  const [gaEnabled, setGaEnabled] = useState(false);
  const [gaMeasurementId, setGaMeasurementId] = useState("");
  const [gaEvents, setGaEvents] = useState<Record<string, boolean>>({});
  const [gaSaving, setGaSaving] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [mode, setMode] = useState<IntegrationMode>("TEST");
  const [testKeyId, setTestKeyId] = useState("");
  const [testKeySecret, setTestKeySecret] = useState("");
  const [testWebhookSecret, setTestWebhookSecret] = useState("");
  const [liveKeyId, setLiveKeyId] = useState("");
  const [liveKeySecret, setLiveKeySecret] = useState("");
  const [liveWebhookSecret, setLiveWebhookSecret] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [testingMode, setTestingMode] = useState<IntegrationMode | null>(null);
  const [rotatingMode, setRotatingMode] = useState<IntegrationMode | null>(null);
  const [freshWebhookSecret, setFreshWebhookSecret] = useState<{
    mode: IntegrationMode;
    value: string;
  } | null>(null);

  const hydrateForm = useCallback((overview: IntegrationsOverviewDto) => {
    setIsEnabled(overview.razorpay.isEnabled);
    setMode(overview.razorpay.mode);
    setTestKeyId(overview.razorpay.test.keyId ?? "");
    setLiveKeyId(overview.razorpay.live.keyId ?? "");
    setTestKeySecret("");
    setTestWebhookSecret("");
    setLiveKeySecret("");
    setLiveWebhookSecret("");
    if (overview.googleAnalytics) {
      setGaEnabled(overview.googleAnalytics.enabled);
      setGaMeasurementId(overview.googleAnalytics.measurementId);
      setGaEvents(overview.googleAnalytics.events);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations", { cache: "no-store" });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: IntegrationsOverviewDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Unable to load integrations.");
        return;
      }
      setData(json.data);
      hydrateForm(json.data);
    } catch {
      setError("Network error while loading integrations.");
    } finally {
      setLoading(false);
    }
  }, [hydrateForm]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ tone: "success", title: `${label} copied to clipboard.` });
    } catch {
      pushToast({ tone: "warning", title: `Unable to copy ${label}. Select and copy manually.` });
    }
  }

  async function saveRazorpay(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/integrations/razorpay", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled,
          mode,
          testKeyId: testKeyId.trim() || null,
          testKeySecret: testKeySecret.trim() || null,
          testWebhookSecret: testWebhookSecret.trim() || null,
          liveKeyId: liveKeyId.trim() || null,
          liveKeySecret: liveKeySecret.trim() || null,
          liveWebhookSecret: liveWebhookSecret.trim() || null,
          otpCode: otpCode.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: IntegrationsOverviewDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to save Razorpay configuration." });
        return;
      }
      setData(json.data);
      hydrateForm(json.data);
      setOtpCode("");
      pushToast({ tone: "success", title: "Razorpay configuration saved securely." });
    } finally {
      setSaving(false);
    }
  }

  async function testConnection(targetMode: IntegrationMode) {
    setTestingMode(targetMode);
    try {
      const res = await fetch("/api/integrations/razorpay/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: targetMode }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { status: "VERIFIED" | "FAILED"; message: string; overview: IntegrationsOverviewDto };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Connection test failed." });
        return;
      }
      setData(json.data.overview);
      pushToast({
        tone: json.data.status === "VERIFIED" ? "success" : "danger",
        title: json.data.message,
      });
    } finally {
      setTestingMode(null);
    }
  }

  async function rotateWebhook(targetMode: IntegrationMode) {
    setRotatingMode(targetMode);
    try {
      const res = await fetch("/api/integrations/razorpay/webhook-secret/rotate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: targetMode, otpCode: otpCode.trim() || null }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { mode: IntegrationMode; webhookSecret: string; overview: IntegrationsOverviewDto };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Webhook secret rotation failed." });
        return;
      }
      setData(json.data.overview);
      setFreshWebhookSecret({ mode: json.data.mode, value: json.data.webhookSecret });
      setOtpCode("");
      pushToast({
        tone: "success",
        title: `New ${json.data.mode} webhook secret generated. Copy it now — it will not be shown again.`,
      });
    } finally {
      setRotatingMode(null);
    }
  }

  const rzp = data?.razorpay ?? null;
  const canManage = Boolean(data?.canManage);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      <AdminPageHeader
        title="Integrations"
        description="Centralised external service connections encrypted at rest with AES-256-GCM. Master key lives strictly in backend environment configuration."
        actions={
          <AdminButton
            variant="secondary"
            leftIcon={<RefreshCw size={15} aria-hidden="true" />}
            onClick={() => void load()}
            disabled={loading}
          >
            Refresh
          </AdminButton>
        }
      />

      {error && (
        <div role="alert" className="admin-alert" style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B" }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <AdminSectionPanel>
          <p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading integrations...</p>
        </AdminSectionPanel>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1rem",
          }}
        >
          {data?.cards.map((card) => (
            <div
              key={card.provider}
              style={{
                background: "#FFFFFF",
                border: "1px solid var(--admin-border)",
                borderRadius: "0.7rem",
                padding: "1.1rem",
                display: "grid",
                gap: "0.75rem",
                alignContent: "space-between",
              }}
            >
              <div style={{ display: "grid", gap: "0.65rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: "0.55rem",
                        background: "#F4F6F9",
                        border: "1px solid var(--admin-border)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <ProviderIcon provider={card.provider} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.96rem", color: "var(--admin-sidebar)" }}>
                        {card.name}
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                        {card.category} · {card.targetPhase}
                      </div>
                    </div>
                  </div>
                  <AdminStatusBadge tone={cardBadgeTone(card)}>
                    {card.statusLabel}
                  </AdminStatusBadge>
                </div>

                <p style={{ margin: 0, fontSize: "0.84rem", color: "#475569", lineHeight: 1.5 }}>
                  {card.purpose}
                </p>

                <div style={{ display: "grid", gap: "0.2rem", fontSize: "0.77rem", color: "var(--admin-muted)" }}>
                  <div>
                    <strong>Status:</strong>{" "}
                    {card.availability === "OPERATIONAL"
                      ? card.isEnabled
                        ? `Enabled (${card.mode})`
                        : `Disabled (${card.mode})`
                      : card.availability === "OPTIONAL"
                        ? "Optional — Not active yet"
                        : "Planned — Not active yet"}
                  </div>
                  <div>
                    <strong>Source:</strong> {card.source}
                  </div>
                  <div>
                    <strong>Last verified:</strong>{" "}
                    {card.lastVerifiedAt ? formatOrderDateTime(card.lastVerifiedAt) : "Not verified yet"}
                  </div>
                </div>
              </div>

              <div>
                {card.provider === "RAZORPAY" ? (
                  <AdminButton
                    variant="primary"
                    size="sm"
                    leftIcon={<Plug size={14} aria-hidden="true" />}
                    onClick={() => setPanelOpen(true)}
                  >
                    {canManage ? "Configure Razorpay" : "View Configuration"}
                  </AdminButton>
                ) : card.provider === "GOOGLE_ANALYTICS" ? (
                  <AdminButton
                    variant="primary"
                    size="sm"
                    leftIcon={<Activity size={14} aria-hidden="true" />}
                    onClick={() => setGaPanelOpen(true)}
                  >
                    {canManage ? "Configure GA4" : "View Configuration"}
                  </AdminButton>
                ) : (
                  <AdminButton variant="secondary" size="sm" disabled>
                    {card.targetPhase}
                  </AdminButton>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Razorpay Configuration Side Panel */}
      <AdminSidePanel
        open={panelOpen}
        onClose={() => {
          setPanelOpen(false);
          setFreshWebhookSecret(null);
          setOtpCode("");
        }}
        title="Razorpay Configuration"
        description="Separate Test and Live environments with AES-256-GCM encrypted write-only secrets."
      >
        {rzp && (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.84rem" }}>
            <div
              role="note"
              style={{
                background: "#EFF6FF",
                border: "1px solid #BFDBFE",
                color: "#1E3A8A",
                borderRadius: "0.5rem",
                padding: "0.65rem 0.8rem",
                fontSize: "0.79rem",
                lineHeight: 1.45,
              }}
            >
              <strong>Important:</strong> {rzp.webhookVerificationNote} Saving credentials never activates Live Mode or triggers transactions automatically.
            </div>

            {freshWebhookSecret && (
              <div
                role="status"
                style={{
                  background: "#F0FDF4",
                  border: "1px solid #86EFAC",
                  color: "#166534",
                  borderRadius: "0.5rem",
                  padding: "0.75rem",
                  display: "grid",
                  gap: "0.45rem",
                }}
              >
                <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  New {freshWebhookSecret.mode} Webhook Secret (shown once)
                </div>
                <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                  <code style={{ flex: 1, background: "#FFFFFF", border: "1px solid #BBF7D0", padding: "0.4rem 0.55rem", borderRadius: "0.35rem", wordBreak: "break-all" }}>
                    {freshWebhookSecret.value}
                  </code>
                  <AdminButton
                    variant="secondary"
                    size="sm"
                    leftIcon={<Copy size={13} aria-hidden="true" />}
                    onClick={() => void copyText(freshWebhookSecret.value, "Webhook secret")}
                  >
                    Copy
                  </AdminButton>
                </div>
                <span style={{ fontSize: "0.75rem" }}>
                  Paste this into your Razorpay Dashboard webhook configuration now. Once closed, it cannot be viewed again.
                </span>
              </div>
            )}

            <form onSubmit={(e) => void saveRazorpay(e)} style={{ display: "grid", gap: "0.95rem" }}>
              {/* Global controls */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                  />
                  <span>Enable Payments</span>
                </label>
                <label style={{ display: "grid", gap: "0.25rem", fontWeight: 500 }}>
                  Active Mode
                  <select
                    className="admin-input"
                    disabled={!canManage}
                    value={mode}
                    onChange={(e) => setMode(e.target.value as IntegrationMode)}
                  >
                    <option value="TEST">TEST (Sandbox)</option>
                    <option value="LIVE">LIVE (Production)</option>
                  </select>
                </label>
              </div>

              {/* TEST Environment */}
              <div style={{ border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.85rem", display: "grid", gap: "0.6rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ color: "var(--admin-sidebar)" }}>Test Environment</strong>
                  <AdminStatusBadge tone={rzp.test.ready ? "success" : "warning"}>
                    {rzp.test.ready ? `Ready (${rzp.test.source})` : "Incomplete"}
                  </AdminStatusBadge>
                </div>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Test Key ID (starts with rzp_test_)
                  <input
                    className="admin-input"
                    disabled={!canManage}
                    value={testKeyId}
                    onChange={(e) => setTestKeyId(e.target.value)}
                    placeholder="rzp_test_..."
                  />
                </label>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Test Key Secret {rzp.test.keySecretConfigured ? `(stored ${rzp.test.keySecretHint ?? ""})` : "(not set)"}
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="admin-input"
                    disabled={!canManage}
                    value={testKeySecret}
                    onChange={(e) => setTestKeySecret(e.target.value)}
                    placeholder="Leave blank to keep existing secret"
                  />
                </label>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Test Webhook Secret {rzp.test.webhookSecretConfigured ? `(stored ${rzp.test.webhookSecretHint ?? ""})` : "(not set)"}
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="admin-input"
                    disabled={!canManage}
                    value={testWebhookSecret}
                    onChange={(e) => setTestWebhookSecret(e.target.value)}
                    placeholder="Leave blank to keep existing secret"
                  />
                </label>
                <div style={{ display: "grid", gap: "0.2rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)", fontWeight: 600 }}>Test Webhook URL</span>
                  <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                    <code style={{ flex: 1, fontSize: "0.74rem", background: "#F8FAFC", border: "1px solid var(--admin-border)", padding: "0.35rem 0.5rem", borderRadius: "0.35rem", wordBreak: "break-all" }}>
                      {rzp.test.webhookUrl}
                    </code>
                    <AdminButton type="button" variant="secondary" size="sm" leftIcon={<Copy size={12} aria-hidden="true" />} onClick={() => void copyText(rzp.test.webhookUrl, "Test webhook URL")}>
                      Copy
                    </AdminButton>
                  </div>
                </div>
                {canManage && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                    <AdminButton type="button" variant="secondary" size="sm" disabled={testingMode !== null} onClick={() => void testConnection("TEST")}>
                      {testingMode === "TEST" ? "Testing..." : "Test API Connection"}
                    </AdminButton>
                    <AdminButton type="button" variant="secondary" size="sm" leftIcon={<KeyRound size={12} aria-hidden="true" />} disabled={rotatingMode !== null} onClick={() => void rotateWebhook("TEST")}>
                      {rotatingMode === "TEST" ? "Rotating..." : "Generate Webhook Secret"}
                    </AdminButton>
                  </div>
                )}
              </div>

              {/* LIVE Environment */}
              <div style={{ border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.85rem", display: "grid", gap: "0.6rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ color: "var(--admin-sidebar)" }}>Live Environment</strong>
                  <AdminStatusBadge tone={rzp.live.ready ? "success" : "warning"}>
                    {rzp.live.ready ? `Ready (${rzp.live.source})` : "Incomplete"}
                  </AdminStatusBadge>
                </div>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Live Key ID (starts with rzp_live_)
                  <input
                    className="admin-input"
                    disabled={!canManage}
                    value={liveKeyId}
                    onChange={(e) => setLiveKeyId(e.target.value)}
                    placeholder="rzp_live_..."
                  />
                </label>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Live Key Secret {rzp.live.keySecretConfigured ? `(stored ${rzp.live.keySecretHint ?? ""})` : "(not set)"}
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="admin-input"
                    disabled={!canManage}
                    value={liveKeySecret}
                    onChange={(e) => setLiveKeySecret(e.target.value)}
                    placeholder="Leave blank to keep existing secret"
                  />
                </label>
                <label style={{ display: "grid", gap: "0.2rem", fontWeight: 500 }}>
                  Live Webhook Secret {rzp.live.webhookSecretConfigured ? `(stored ${rzp.live.webhookSecretHint ?? ""})` : "(not set)"}
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="admin-input"
                    disabled={!canManage}
                    value={liveWebhookSecret}
                    onChange={(e) => setLiveWebhookSecret(e.target.value)}
                    placeholder="Leave blank to keep existing secret"
                  />
                </label>
                <div style={{ display: "grid", gap: "0.2rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)", fontWeight: 600 }}>Live Webhook URL</span>
                  <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                    <code style={{ flex: 1, fontSize: "0.74rem", background: "#F8FAFC", border: "1px solid var(--admin-border)", padding: "0.35rem 0.5rem", borderRadius: "0.35rem", wordBreak: "break-all" }}>
                      {rzp.live.webhookUrl}
                    </code>
                    <AdminButton type="button" variant="secondary" size="sm" leftIcon={<Copy size={12} aria-hidden="true" />} onClick={() => void copyText(rzp.live.webhookUrl, "Live webhook URL")}>
                      Copy
                    </AdminButton>
                  </div>
                </div>
                {canManage && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                    <AdminButton type="button" variant="secondary" size="sm" disabled={testingMode !== null} onClick={() => void testConnection("LIVE")}>
                      {testingMode === "LIVE" ? "Testing..." : "Test Live API"}
                    </AdminButton>
                    <AdminButton type="button" variant="secondary" size="sm" leftIcon={<KeyRound size={12} aria-hidden="true" />} disabled={rotatingMode !== null} onClick={() => void rotateWebhook("LIVE")}>
                      {rotatingMode === "LIVE" ? "Rotating..." : "Generate Webhook Secret"}
                    </AdminButton>
                  </div>
                )}
              </div>

              {/* Step-up MFA code for sensitive changes */}
              {canManage && (
                <div style={{ background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: "0.5rem", padding: "0.75rem", display: "grid", gap: "0.35rem" }}>
                  <label style={{ display: "grid", gap: "0.25rem", fontWeight: 600, color: "#92400E" }}>
                    Authenticator Code (TOTP — required for secrets, enabling, mode changes &amp; rotation)
                    <input
                      className="admin-input"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit code"
                    />
                  </label>
                </div>
              )}

              {canManage && (
                <div>
                  <AdminButton type="submit" variant="primary" disabled={saving}>
                    {saving ? "Saving..." : "Save Razorpay Configuration"}
                  </AdminButton>
                </div>
              )}
            </form>

            {/* Registration Instructions */}
            <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--admin-border)", fontSize: "0.78rem", color: "#475569", display: "grid", gap: "0.4rem" }}>
              <div style={{ fontWeight: 700, color: "var(--admin-sidebar)" }}>One-Time Razorpay Webhook Registration</div>
              <ol style={{ margin: 0, paddingLeft: "1.1rem", lineHeight: 1.55 }}>
                <li>Open Razorpay Dashboard → Account &amp; Settings → Webhooks.</li>
                <li>Add the corresponding Test or Live Webhook URL shown above.</li>
                <li>Paste the matching Webhook Secret (use <strong>Generate Webhook Secret</strong> to rotate safely).</li>
                <li>Subscribe to: <code>{rzp.requiredWebhookEvents.join(", ")}</code>.</li>
              </ol>
              <div>
                <strong>Webhook delivery verified:</strong>{" "}
                {rzp.lastWebhookVerifiedAt ? formatOrderDateTime(rzp.lastWebhookVerifiedAt) : "Not yet verified by an incoming signed webhook"}
              </div>
              <div>
                <strong>API encryption key version:</strong> v{rzp.encryptionKeyVersion} ({rzp.encryptionKeyConfigured ? "Configured" : "Missing in prod"})
              </div>
            </div>
          </div>
        )}
      </AdminSidePanel>

      {/* Google Analytics 4 Configuration Side Panel */}
      <AdminSidePanel
        open={gaPanelOpen}
        onClose={() => setGaPanelOpen(false)}
        title="Google Analytics 4 Configuration"
        description="Consent-gated analytics — no scripts load until a visitor accepts optional analytics cookies."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setGaSaving(true);
            setError(null);
            try {
              const res = await fetch("/api/integrations/google-analytics", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ enabled: gaEnabled, measurementId: gaMeasurementId, events: gaEvents }),
              });
              const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
              if (!res.ok || !json.ok) {
                setError(json.error?.message ?? "Could not save GA4 settings.");
                return;
              }
              pushToast({ tone: "success", title: "Google Analytics 4 settings saved." });
              setGaPanelOpen(false);
              await load();
            } finally {
              setGaSaving(false);
            }
          }}
          style={{ display: "grid", gap: "1rem", fontSize: "0.84rem" }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600 }}>
            <input type="checkbox" checked={gaEnabled} disabled={!canManage} onChange={(e) => setGaEnabled(e.target.checked)} />
            Enable Google Analytics 4 (consent-gated)
          </label>
          <label style={{ display: "grid", gap: "0.3rem" }}>
            <span style={{ fontWeight: 600 }}>GA4 Measurement ID</span>
            <input
              value={gaMeasurementId}
              disabled={!canManage}
              onChange={(e) => setGaMeasurementId(e.target.value)}
              placeholder="G-XXXXXXXXXX"
              style={{ border: "1px solid #CBD5E1", borderRadius: "0.45rem", padding: "0.5rem 0.7rem" }}
            />
          </label>
          <div style={{ display: "grid", gap: "0.4rem" }}>
            <div style={{ fontWeight: 600 }}>Tracked Events</div>
            {Object.entries({
              pageView: "Page views (sanitized URLs)",
              viewItem: "Product views (view_item)",
              addToCart: "Add to cart (add_to_cart)",
              removeFromCart: "Remove from cart (remove_from_cart)",
              viewCart: "View cart (view_cart)",
              beginCheckout: "Begin checkout (begin_checkout)",
              purchase: "Verified purchases (server-verified & deduplicated)",
              refund: "Completed refunds",
              generateLead: "Business enquiry submissions (generate_lead)",
            }).map(([key, label]) => (
              <label key={key} style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.8rem" }}>
                <input
                  type="checkbox"
                  checked={gaEvents[key] ?? false}
                  disabled={!canManage}
                  onChange={(e) => setGaEvents((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: "0.75rem", color: "#64748B", lineHeight: 1.5 }}>
            No personal data (email, phone, address, OTPs, private order URLs) is ever sent to GA4. Admin routes and development traffic are excluded. No Google Tag Manager or arbitrary scripts are permitted.
          </p>
          {canManage && (
            <AdminButton type="submit" variant="primary" disabled={gaSaving}>
              {gaSaving ? "Saving..." : "Save GA4 Configuration"}
            </AdminButton>
          )}
        </form>
      </AdminSidePanel>
    </div>
  );
}
