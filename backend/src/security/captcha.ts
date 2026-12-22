import "server-only";
import { resolveTurnstileRuntimeConfig } from "@/services/integrations/turnstile";

export type CaptchaVerificationResult =
  | { ok: true; mode: "live" | "test" }
  | { ok: false; reason: "missing" | "invalid" | "expired_or_reused" | "unavailable" };

const turnstileVerifyUrl = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const cloudflareTestSecrets = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);

function expectedTurnstileHostname(): string | null {
  const explicit = process.env.TURNSTILE_EXPECTED_HOSTNAME?.trim();
  if (explicit) return explicit.toLowerCase();
  const siteUrl = process.env.WEBSITE_URL?.trim();
  if (!siteUrl) return null;
  try {
    return new URL(siteUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isDummyTestSecret(secret: string): boolean {
  return cloudflareTestSecrets.has(secret);
}

function dummyTestKeysAllowed(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.ENABLE_REVIEW_PREVIEW === "true" && process.env.ALLOW_TURNSTILE_TEST_KEYS === "true";
}

export interface CaptchaVerifier {
  verify(input: { token: string; idempotencyKey?: string; expectedAction?: string }): Promise<CaptchaVerificationResult>;
}

const turnstileVerifier: CaptchaVerifier = {
  async verify({ token, idempotencyKey, expectedAction }) {
    const trimmedToken = token.trim();
    if (!trimmedToken) return { ok: false, reason: "missing" };

    // Runtime DB config takes precedence over env fallback; fail closed on decryption error
    const runtime = await resolveTurnstileRuntimeConfig().catch(() => null);
    if (!runtime || !runtime.ok) {
      return { ok: false, reason: "unavailable" };
    }
    const secret = runtime.secretKey?.trim() || process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret || secret === "YOUR_CLOUDFLARE_TURNSTILE_SECRET_KEY") {
      return { ok: false, reason: "unavailable" };
    }

    const usingDummySecret = isDummyTestSecret(secret);
    if (usingDummySecret && !dummyTestKeysAllowed()) {
      return { ok: false, reason: "unavailable" };
    }

    const body = new URLSearchParams({ secret, response: trimmedToken });
    if (idempotencyKey) body.set("idempotency_key", idempotencyKey);

    try {
      const response = await fetch(turnstileVerifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return { ok: false, reason: "unavailable" };

      const result = await response.json() as {
        success?: boolean;
        hostname?: string;
        action?: string;
        "error-codes"?: unknown;
      };

      if (!result || typeof result !== "object") return { ok: false, reason: "unavailable" };

      if (result.success !== true) {
        const codes = Array.isArray(result["error-codes"])
          ? result["error-codes"].filter((value): value is string => typeof value === "string")
          : [];
        if (codes.includes("internal-error")) return { ok: false, reason: "unavailable" };
        if (codes.includes("timeout-or-duplicate")) return { ok: false, reason: "expired_or_reused" };
        return { ok: false, reason: "invalid" };
      }

      if (!usingDummySecret) {
        const expectedHost = expectedTurnstileHostname();
        if (!expectedHost || result.hostname?.toLowerCase() !== expectedHost) {
          return { ok: false, reason: "invalid" };
        }
        if (expectedAction && result.action !== expectedAction) {
          return { ok: false, reason: "invalid" };
        }
      }

      return { ok: true, mode: usingDummySecret ? "test" : "live" };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  },
};

export function getCaptchaVerifier(): CaptchaVerifier | null {
  const provider = (process.env.CAPTCHA_PROVIDER ?? "turnstile").trim().toLowerCase();
  if (provider === "turnstile") return turnstileVerifier;
  return null;
}

export async function verifyCaptchaToken(input: {
  token: string;
  idempotencyKey?: string;
  expectedAction?: string;
}): Promise<CaptchaVerificationResult> {
  const verifier = getCaptchaVerifier();
  if (!verifier) return { ok: false, reason: "unavailable" };
  return verifier.verify(input);
}
