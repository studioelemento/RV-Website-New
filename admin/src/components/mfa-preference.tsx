"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "./password-field";
import { AdminButton, AdminSectionPanel, AdminStatusBadge } from "./ui";

export function MfaPreference({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/mfa/preference", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !enabled, currentPassword: password, otpCode: code.trim() }) });
      const payload = await response.json();
      if (!response.ok || !payload.ok) { setError(payload.error?.message || "Unable to change MFA."); return; }
      setPassword(""); setCode("");
      router.push(payload.data.enrolmentRequired ? "/mfa/enrol" : "/login"); router.refresh();
    } catch { setError("Unable to reach the authentication service."); }
    finally { setBusy(false); }
  }
  return <AdminSectionPanel title="Two-Factor Authentication" description="Choose how you sign in to your own administrator account.">
    <p><AdminStatusBadge tone={enabled ? "success" : "neutral"}>MFA {enabled ? "ON" : "OFF"}</AdminStatusBadge></p>
    <p>{enabled ? "Sign-in requires your password and an authenticator or recovery code." : "Sign-in requires your administrator email and password."}</p>
    {!editing ? <AdminButton variant="secondary" onClick={() => setEditing(true)}>{enabled ? "Turn MFA OFF" : "Turn MFA ON"}</AdminButton> : <form className="admin-form" onSubmit={submit}>
      {error && <p className="admin-alert admin-alert-error" role="alert">{error}</p>}
      <p>{enabled ? "Turning MFA off signs you out of all sessions and invalidates your authenticator setup and recovery codes." : "MFA stays off until you scan the QR code and verify your authenticator. Save your new recovery codes afterward."}</p>
      <PasswordField id="mfa-setting-password" name="currentPassword" label="Current Password" value={password} onChange={setPassword} autoComplete="current-password" />
      {enabled && <div className="admin-field"><label className="admin-label" htmlFor="mfa-setting-code">Current authenticator code</label><input id="mfa-setting-code" className="admin-input" value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></div>}
      <AdminButton type="submit" disabled={busy || !password}>{busy ? "Verifying..." : enabled ? "Confirm MFA OFF" : "Continue to MFA setup"}</AdminButton>
      <AdminButton type="button" variant="secondary" disabled={busy} onClick={() => { setEditing(false); setPassword(""); setCode(""); setError(""); }}>Cancel</AdminButton>
    </form>}
  </AdminSectionPanel>;
}
