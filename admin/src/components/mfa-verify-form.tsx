"use client";

import { AlertCircle, KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function MfaVerifyForm() {
  const router = useRouter();
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [code, setCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmed = code.trim();
    if (!useRecoveryCode && !/^\d{6}$/.test(trimmed.replace(/\s+/g, ""))) {
      setErrorMessage("Enter a valid 6-digit authenticator code.");
      return;
    }
    if (useRecoveryCode && trimmed.length < 8) {
      setErrorMessage("Enter one of your 10-character recovery codes.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimmed,
          useRecoveryCode,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error?.message || "Invalid verification code.");
        setSubmitting(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Unable to verify code. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit} noValidate>
      {errorMessage ? (
        <div role="alert" className="admin-alert admin-alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="admin-field">
        <label className="admin-label" htmlFor="mfa-verify-code">
          {useRecoveryCode ? "Single-Use Recovery Code" : "6-Digit Authenticator Code"}
        </label>
        <input
          id="mfa-verify-code"
          name="code"
          type="text"
          inputMode={useRecoveryCode ? "text" : "numeric"}
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={useRecoveryCode ? "XXXXX-XXXXX" : "000000"}
          maxLength={useRecoveryCode ? 20 : 6}
          required
          aria-invalid={errorMessage ? "true" : undefined}
          className="admin-input"
          style={{
            letterSpacing: useRecoveryCode ? "0.1em" : "0.2em",
            fontWeight: 600,
          }}
        />
        <p style={{ margin: 0, fontSize: "0.78rem", color: "var(--admin-muted)" }}>
          {useRecoveryCode
            ? "Each recovery code can only be used once. Consider regenerating new codes after signing in."
            : "Open your authenticator app and enter the current 6-digit code for RV Brothers Admin."}
        </p>
      </div>

      <button type="submit" disabled={submitting} className="admin-btn admin-btn-primary">
        <ShieldCheck size={17} aria-hidden="true" />
        <span>{submitting ? "Verifying..." : "Verify & Sign In"}</span>
      </button>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: "0.75rem",
          paddingTop: "0.25rem",
        }}
      >
        <button
          type="button"
          onClick={() => {
            setUseRecoveryCode((prev) => !prev);
            setCode("");
            setErrorMessage(null);
          }}
          className="admin-link"
          style={{ background: "none", border: 0, padding: 0, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
        >
          <KeyRound size={15} aria-hidden="true" />
          <span>
            {useRecoveryCode ? "Use authenticator app code instead" : "Use a single-use recovery code"}
          </span>
        </button>

        <Link href="/login" className="admin-link">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}
