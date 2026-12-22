"use client";

import { AlertCircle, CheckCircle2, Copy, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type SetupState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      email: string;
      issuer: string;
      manualKey: string;
      qrDataUrl: string;
    };

export function MfaEnrolForm() {
  const router = useRouter();
  const [setup, setSetup] = useState<SetupState>({ status: "loading" });
  const [showManualKey, setShowManualKey] = useState(false);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [acknowledgedCodes, setAcknowledgedCodes] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSetup() {
      try {
        const response = await fetch("/api/auth/mfa/enrol", { cache: "no-store" });
        const payload = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { email: string; issuer: string; manualKey: string; qrDataUrl: string };
          error?: { message?: string };
        };
        if (!active) return;
        if (!response.ok || !payload.ok || !payload.data) {
          setSetup({
            status: "error",
            message: payload.error?.message || "Two-factor setup session expired. Please sign in again.",
          });
          return;
        }
        setSetup({
          status: "ready",
          ...payload.data,
        });
      } catch {
        if (active) {
          setSetup({ status: "error", message: "Unable to load two-factor setup details." });
        }
      }
    }
    void loadSetup();
    return () => {
      active = false;
    };
  }, []);

  async function handleConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const cleaned = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setErrorMessage("Enter the 6-digit verification code from your authenticator app.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/mfa/enrol", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleaned }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: { recoveryCodes: string[] };
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error?.message || "Invalid verification code. Please check your authenticator clock.");
        setSubmitting(false);
        return;
      }

      setRecoveryCodes(payload.data.recoveryCodes);
      setSubmitting(false);
    } catch {
      setErrorMessage("Unable to verify authenticator code. Try again.");
      setSubmitting(false);
    }
  }

  async function handleCopyCodes() {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopiedCodes(true);
      setTimeout(() => setCopiedCodes(false), 2500);
    } catch {
      setCopiedCodes(false);
    }
  }

  if (recoveryCodes) {
    return (
      <div style={{ marginTop: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div role="status" className="admin-alert admin-alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>
            Two-factor authentication is now enabled. Store these 10 single-use recovery codes offline in a secure password manager or vault. They will not be shown again.
          </span>
        </div>

        <div className="admin-recovery-grid" aria-label="Single-use recovery codes">
          {recoveryCodes.map((entry) => (
            <code key={entry} className="admin-recovery-code">
              {entry}
            </code>
          ))}
        </div>

        <button type="button" onClick={handleCopyCodes} className="admin-btn admin-btn-secondary">
          <Copy size={16} aria-hidden="true" />
          <span>{copiedCodes ? "Copied 10 recovery codes" : "Copy recovery codes"}</span>
        </button>

        <label
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "0.6rem",
            fontSize: "0.875rem",
            color: "var(--admin-text)",
            lineHeight: 1.45,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={acknowledgedCodes}
            onChange={(e) => setAcknowledgedCodes(e.target.checked)}
            style={{ marginTop: "0.2rem", width: "1rem", height: "1rem" }}
          />
          <span>I have saved these single-use recovery codes in a secure offline location.</span>
        </label>

        <button
          type="button"
          disabled={!acknowledgedCodes}
          onClick={() => {
            router.push("/");
            router.refresh();
          }}
          className="admin-btn admin-btn-primary"
        >
          <ShieldCheck size={17} aria-hidden="true" />
          <span>Continue to Admin Workspace</span>
        </button>
      </div>
    );
  }

  if (setup.status === "loading") {
    return (
      <p style={{ marginTop: "1.5rem", fontSize: "0.9rem", color: "var(--admin-muted)" }}>
        Preparing your authenticator enrolment QR code...
      </p>
    );
  }

  if (setup.status === "error") {
    return (
      <div style={{ marginTop: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div role="alert" className="admin-alert admin-alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>{setup.message}</span>
        </div>
        <Link href="/login" className="admin-btn admin-btn-primary">
          Return to Sign In
        </Link>
      </div>
    );
  }

  return (
    <form className="admin-form" onSubmit={handleConfirm} noValidate>
      <div className="admin-qr-box">
        <Image
          src={setup.qrDataUrl}
          alt={`Authenticator QR code for ${setup.email}`}
          width={200}
          height={200}
          unoptimized
          style={{ borderRadius: "8px", border: "1px solid var(--admin-border)", background: "#ffffff" }}
        />
        <div style={{ textAlign: "center", fontSize: "0.82rem", color: "var(--admin-muted)" }}>
          Scan with Google Authenticator, Microsoft Authenticator, 1Password, or Bitwarden ({setup.issuer}).
        </div>
        <button
          type="button"
          className="admin-btn admin-btn-secondary"
          style={{ minHeight: "2.25rem", fontSize: "0.82rem", padding: "0.35rem 0.75rem" }}
          onClick={() => setShowManualKey((prev) => !prev)}
        >
          {showManualKey ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
          <span>{showManualKey ? "Hide manual setup key" : "Can't scan QR? Show setup key"}</span>
        </button>
        {showManualKey ? (
          <code className="admin-manual-key" aria-label="Manual authenticator setup key">
            {setup.manualKey}
          </code>
        ) : null}
      </div>

      {errorMessage ? (
        <div role="alert" className="admin-alert admin-alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="admin-field">
        <label className="admin-label" htmlFor="enrol-otp-code">
          6-Digit Verification Code
        </label>
        <input
          id="enrol-otp-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="000000"
          required
          aria-invalid={errorMessage ? "true" : undefined}
          className="admin-input"
          style={{ letterSpacing: "0.18em", fontWeight: 600 }}
        />
      </div>

      <button type="submit" disabled={submitting} className="admin-btn admin-btn-primary">
        <KeyRound size={17} aria-hidden="true" />
        <span>{submitting ? "Activating two-factor..." : "Verify & Enable Two-Factor"}</span>
      </button>

      <div style={{ textAlign: "center" }}>
        <Link href="/login" className="admin-link">
          Cancel and return to sign in
        </Link>
      </div>
    </form>
  );
}
