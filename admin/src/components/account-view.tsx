"use client";

import type { AdminSessionStateDto } from "@shared/admin";
import { AlertCircle, CheckCircle2, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PasswordField } from "./password-field";
import { MfaPreference } from "./mfa-preference";
import { AdminButton, AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "./ui";

type AccountViewProps = {
  sessionState: AdminSessionStateDto;
};

function formatTimestamp(iso: string | null): string {
  if (!iso) return "First authenticated session";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function AccountView({ sessionState }: AccountViewProps) {
  const { admin, session } = sessionState;
  const [showRegenForm, setShowRegenForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [regenLoading, setRegenLoading] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [newRecoveryCodes, setNewRecoveryCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleRegenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegenError(null);

    if (!currentPassword || !/^\d{6}$/.test(otpCode.trim())) {
      setRegenError("Enter your current password and a live 6-digit authenticator code.");
      return;
    }

    setRegenLoading(true);
    try {
      const response = await fetch("/api/auth/recovery-codes/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, otpCode: otpCode.trim() }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: { recoveryCodes: string[] };
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setRegenError(payload.error?.message || "Unable to regenerate recovery codes.");
        setRegenLoading(false);
        return;
      }

      setNewRecoveryCodes(payload.data.recoveryCodes);
      setCurrentPassword("");
      setOtpCode("");
      setRegenLoading(false);
    } catch {
      setRegenError("Unable to reach authentication service.");
      setRegenLoading(false);
    }
  }

  async function handleCopyCodes() {
    if (!newRecoveryCodes) return;
    try {
      await navigator.clipboard.writeText(newRecoveryCodes.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title={admin.fullName}
        description="Verified administrator profile, active session windows, resolved permissions, and two-factor recovery credentials."
        summary={
          <AdminStatusBadge tone="success">
            <ShieldCheck size={13} aria-hidden="true" />
            {admin.status} · MFA {admin.mfaEnabled ? "ON" : "OFF"}
          </AdminStatusBadge>
        }
      />

      <div style={{ marginBottom: "1.5rem" }}><MfaPreference enabled={admin.mfaEnabled} /></div>
      <div className="admin-card-grid" style={{ marginTop: 0 }}>
        <AdminSectionPanel title="Account Identity & Roles">
          <dl className="admin-dl" style={{ marginTop: 0 }}>
            <div className="admin-dl-row">
              <dt>Email Address</dt>
              <dd>{admin.email}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Account Status</dt>
              <dd>
                <AdminStatusBadge tone="success">
                  <ShieldCheck size={13} aria-hidden="true" />
                  {admin.status}
                </AdminStatusBadge>
              </dd>
            </div>
            <div className="admin-dl-row">
              <dt>Assigned Roles</dt>
              <dd>{admin.roles.map((r) => r.name).join(", ") || "None"}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Two-Factor Authentication</dt>
              <dd>{admin.mfaEnabled ? "ON — Authenticator App Enrolled" : "OFF — Email and Password"}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Last Login</dt>
              <dd>{formatTimestamp(admin.lastLoginAt)}</dd>
            </div>
          </dl>
        </AdminSectionPanel>

        <AdminSectionPanel title="Active Session Security">
          <dl className="admin-dl" style={{ marginTop: 0 }}>
            <div className="admin-dl-row">
              <dt>Session Reference</dt>
              <dd style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>
                {session.id.slice(0, 12)}
              </dd>
            </div>
            <div className="admin-dl-row">
              <dt>Authenticated At</dt>
              <dd>{formatTimestamp(session.createdAt)}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Idle Timeout Window</dt>
              <dd>{formatTimestamp(session.idleExpiresAt)}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Maximum Session Lifetime</dt>
              <dd>{formatTimestamp(session.expiresAt)}</dd>
            </div>
          </dl>
        </AdminSectionPanel>

        <AdminSectionPanel
          title={`Granted Permissions (${admin.permissions.length})`}
          description="Granular permissions resolved server-side from your active role assignments."
        >
          <div className="admin-perm-chips" style={{ marginTop: 0 }}>
            {admin.permissions.map((perm) => (
              <span key={perm} className="admin-perm-chip">
                {perm}
              </span>
            ))}
          </div>
        </AdminSectionPanel>

        <AdminSectionPanel
          title="MFA Recovery Codes"
          description="Regenerate 10 single-use backup recovery codes at any time. Regenerating immediately invalidates all prior unused codes."
        >
          {!admin.mfaEnabled ? <p>Turn MFA on to generate authenticator recovery codes.</p> : newRecoveryCodes ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              <div role="status" className="admin-alert admin-alert-success">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
                <span>New single-use recovery codes generated. Save them securely offline now.</span>
              </div>
              <div className="admin-recovery-grid" style={{ marginTop: 0 }}>
                {newRecoveryCodes.map((entry) => (
                  <code key={entry} className="admin-recovery-code">
                    {entry}
                  </code>
                ))}
              </div>
              <AdminButton variant="secondary" leftIcon={<Copy size={16} />} onClick={handleCopyCodes}>
                {copied ? "Copied 10 recovery codes" : "Copy recovery codes"}
              </AdminButton>
            </div>
          ) : !showRegenForm ? (
            <AdminButton
              variant="secondary"
              leftIcon={<RefreshCw size={16} />}
              onClick={() => setShowRegenForm(true)}
            >
              Regenerate Recovery Codes
            </AdminButton>
          ) : (
            <form className="admin-form" onSubmit={handleRegenerate} style={{ marginTop: 0 }} noValidate>
              {regenError ? (
                <div role="alert" className="admin-alert admin-alert-error">
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
                  <span>{regenError}</span>
                </div>
              ) : null}

              <PasswordField
                id="regen-current-password"
                name="currentPassword"
                label="Current Password"
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
                placeholder="Verify current password"
              />

              <div className="admin-field">
                <label className="admin-label" htmlFor="regen-otp-code">
                  6-Digit Authenticator Code
                </label>
                <input
                  id="regen-otp-code"
                  name="otpCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="000000"
                  required
                  className="admin-input"
                />
              </div>

              <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
                <AdminButton type="submit" loading={regenLoading} leftIcon={<RefreshCw size={16} />}>
                  {regenLoading ? "Regenerating..." : "Issue New Codes"}
                </AdminButton>
                <AdminButton
                  variant="secondary"
                  onClick={() => {
                    setShowRegenForm(false);
                    setRegenError(null);
                  }}
                >
                  Cancel
                </AdminButton>
              </div>
            </form>
          )}
        </AdminSectionPanel>
      </div>
    </div>
  );
}
