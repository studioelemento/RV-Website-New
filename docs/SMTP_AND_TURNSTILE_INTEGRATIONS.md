# SMTP Email & Cloudflare Turnstile Integrations

Both integrations reuse the existing encrypted `ServiceIntegration` + `IntegrationSecret` vault (AES-256-GCM, unique 12-byte random nonce, `keyVersion: 1`, `DB > ENV` precedence, fail closed on decryption error, step-up TOTP MFA, audit redaction).

## 1. SMTP Email (`backend/src/services/integrations/smtp.ts`)

- Library: `nodemailer` (`0` audit vulnerabilities).
- **SSRF protection**: Blocks loopback (`127.*`, `localhost`, `::1`), RFC1918 private IPs (`10.*`, `192.168.*`, `172.16–31.*`), link-local / cloud metadata (`169.254.*`), and IPv6 local addresses in production.
- **TLS enforcement**: Requires `TLS` or `STARTTLS` in production with `rejectUnauthorized: true` (certificate verification is never disabled).
- **Dev capture transport**: In non-production when SMTP is unconfigured, messages are captured safely with `SKIPPED_DEV` without sending genuine external emails.
- **Honest delivery semantics**: Distinguishes SMTP server acceptance (`SENT`) from confirmed inbox placement.

## 2. Cloudflare Turnstile (`backend/src/services/integrations/turnstile.ts`)

- Runtime Site Key endpoint: `GET /api/v1/security/turnstile-config` (frontend never needs a rebuild when Site Key changes).
- `backend/src/security/captcha.ts` reads `resolveTurnstileRuntimeConfig()` (`DB > ENV` fallback, fail closed on decryption error).
- Preserves hostname & action verification, expiry, replay protection, and blocks official Cloudflare test keys in `NODE_ENV=production`.
