"use client";

import { validateAdminPasswordStrength } from "@shared/admin";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PasswordField } from "./password-field";

type TokenPasswordFormProps = {
  mode: "activate" | "reset";
  initialToken: string;
};

export function TokenPasswordForm({ mode, initialToken }: TokenPasswordFormProps) {
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const endpoint =
    mode === "activate" ? "/api/auth/activate" : "/api/auth/password-reset/confirm";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!token.trim()) {
      setErrorMessage(
        mode === "activate"
          ? "A valid single-use account activation token is required."
          : "A valid single-use password recovery token is required.",
      );
      return;
    }

    const strengthError = validateAdminPasswordStrength(password);
    if (strengthError) {
      setErrorMessage(strengthError);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Password confirmation does not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), password }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.error?.message ||
            "This link is invalid, expired, or has already been used.",
        );
        setSubmitting(false);
        return;
      }

      setCompleted(true);
      setSubmitting(false);
    } catch {
      setErrorMessage("Unable to complete request. Try again.");
      setSubmitting(false);
    }
  }

  if (completed) {
    return (
      <div style={{ marginTop: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div role="status" className="admin-alert admin-alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>
            {mode === "activate"
              ? "Your administrator account is now active. Sign in to complete mandatory two-factor authenticator enrolment."
              : "Your administrator password has been updated and all prior sessions were revoked. Sign in with your new password."}
          </span>
        </div>
        <Link href="/login" className="admin-btn admin-btn-primary">
          Proceed to Sign In
        </Link>
      </div>
    );
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit} noValidate>
      {errorMessage ? (
        <div role="alert" className="admin-alert admin-alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {!initialToken ? (
        <div className="admin-field">
          <label className="admin-label" htmlFor="action-token-input">
            {mode === "activate" ? "Activation Token" : "Recovery Token"}
          </label>
          <input
            id="action-token-input"
            name="token"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste single-use token"
            required
            className="admin-input"
          />
        </div>
      ) : null}

      <PasswordField
        id="new-admin-password"
        name="password"
        label={mode === "activate" ? "Create Password" : "New Password"}
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        placeholder="Minimum 12 characters"
        hint="Must be 12–128 characters with uppercase, lowercase, number, and symbol."
        error={Boolean(errorMessage)}
      />

      <PasswordField
        id="confirm-admin-password"
        name="confirmPassword"
        label="Confirm Password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        placeholder="Re-enter password"
        error={Boolean(errorMessage)}
      />

      <button type="submit" disabled={submitting} className="admin-btn admin-btn-primary">
        <KeyRound size={17} aria-hidden="true" />
        <span>
          {submitting
            ? mode === "activate"
              ? "Activating account..."
              : "Updating password..."
            : mode === "activate"
              ? "Activate Account"
              : "Reset Password"}
        </span>
      </button>

      <div style={{ textAlign: "center" }}>
        <Link href="/login" className="admin-link">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}
