"use client";

import { AlertCircle, ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordField } from "./password-field";

type LoginResult =
  | {
      ok: true;
      data:
        | { step: "AUTHENTICATED" }
        | {
            step: "MFA_ENROLMENT_REQUIRED" | "MFA_VERIFICATION_REQUIRED";
            challengeExpiresAt: string;
          };
    }
  | {
      ok: false;
      error?: { code?: string; message?: string };
    };

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Enter a valid administrator email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Enter your administrator password.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const payload = (await response.json().catch(() => ({}))) as LoginResult;
      if (!response.ok || !payload.ok) {
        const message =
          (!payload.ok && payload.error?.message) || "Invalid email address or password.";
        setErrorMessage(message);
        setSubmitting(false);
        return;
      }

      if (payload.data.step === "AUTHENTICATED") {
        router.push("/");
      } else if (payload.data.step === "MFA_ENROLMENT_REQUIRED") {
        router.push("/mfa/enrol");
      } else {
        router.push("/mfa/verify");
      }
      router.refresh();
    } catch {
      setErrorMessage("Unable to reach the authentication service. Try again.");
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
        <label className="admin-label" htmlFor="admin-email">
          Administrator Email
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@rvbrothers.in"
          required
          aria-invalid={errorMessage ? "true" : undefined}
          className="admin-input"
        />
      </div>

      <PasswordField
        id="admin-password"
        name="password"
        label="Password"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
        placeholder="Enter your password"
        error={Boolean(errorMessage)}
      />

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Link href="/forgot-password" className="admin-link">
          Forgot password?
        </Link>
      </div>

      <button type="submit" disabled={submitting} className="admin-btn admin-btn-primary">
        <LockKeyhole size={17} aria-hidden="true" />
        <span>{submitting ? "Verifying credentials..." : "Continue to Two-Factor Check"}</span>
        <ArrowRight size={17} aria-hidden="true" />
      </button>

      <p
        style={{
          margin: "0.25rem 0 0",
          fontSize: "0.78rem",
          color: "var(--admin-muted)",
          lineHeight: 1.5,
        }}
      >
        Restricted access. All authentication attempts and administrative actions are audited.
      </p>
    </form>
  );
}
