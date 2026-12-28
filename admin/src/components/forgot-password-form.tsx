"use client";

import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmittedMessage(null);

    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setErrorMessage("Enter a valid administrator email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: { message?: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error?.message || "Unable to process recovery request right now.");
        setSubmitting(false);
        return;
      }

      setSubmittedMessage(
        payload.data?.message ||
          "If an active administrator account matches this email, recovery instructions have been issued.",
      );
      setSubmitting(false);
    } catch {
      setErrorMessage("Unable to reach the recovery service. Please try again.");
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

      {submittedMessage ? (
        <div role="status" className="admin-alert admin-alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>{submittedMessage}</span>
        </div>
      ) : null}

      <div className="admin-field">
        <label className="admin-label" htmlFor="recovery-email">
          Administrator Email
        </label>
        <input
          id="recovery-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@rvbrothers.in"
          required
          aria-invalid={errorMessage ? "true" : undefined}
          className="admin-input"
        />
      </div>

      <button type="submit" disabled={submitting} className="admin-btn admin-btn-primary">
        <Mail size={17} aria-hidden="true" />
        <span>{submitting ? "Requesting reset link..." : "Email Password Reset Link"}</span>
      </button>

      <div style={{ textAlign: "center" }}>
        <Link href="/login" className="admin-link">
          Return to sign in
        </Link>
      </div>
    </form>
  );
}
