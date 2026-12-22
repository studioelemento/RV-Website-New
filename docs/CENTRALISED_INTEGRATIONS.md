# Centralised Admin Integrations

Phase 10A introduces a plug-and-play external service integration management system inside the RV Brothers Admin Panel at `Settings → Integrations` (`/settings/integrations`).

This architecture supersedes the earlier plan that restricted Razorpay credentials exclusively to environment variables.

## 1. Supported & Planned Providers

| Provider | Enum Value | Category | Phase | Status |
| --- | --- | --- | --- | --- |
| Razorpay | `RAZORPAY` | Payments | Phase 10A | **Operational** (configuration & connection testing) |
| SMTP Email | `SMTP` | Notifications | Phase 10B | Planned (read-only placeholder card) |
| Cloudflare Turnstile | `CLOUDFLARE_TURNSTILE` | Security | Phase 10B | Env Managed (read-only placeholder card) |
| Google Analytics | `GOOGLE_ANALYTICS` | Analytics | Phase 11 | Optional (read-only placeholder card) |

Only **Razorpay** is configurable and operational in Phase 10A. Live payment execution, checkout webhooks, and refund settlement callbacks remain gated until the live Razorpay payment flow is activated and verified with real credentials.

## 2. Database Storage (MySQL / MariaDB + Prisma)

Migration: `20261221001600_admin_integrations` (16 total tracked migrations).

- **`ServiceIntegration`**: One row per `IntegrationProvider` (`RAZORPAY`, `SMTP`, `CLOUDFLARE_TURNSTILE`, `GOOGLE_ANALYTICS`). Stores:
  - `isEnabled`, `mode` (`TEST` | `LIVE`)
  - Non-secret `configJson` (e.g. Razorpay `testKeyId`, `liveKeyId`, `lastWebhookVerifiedAt`)
  - Verification metadata (`lastVerifiedAt`, `lastVerificationStatus`, `lastVerificationMessage`)
  - Audit metadata (`updatedByAdminId`, `updatedByEmail`, timestamps)
- **`IntegrationSecret`**: Encrypted credential vault keyed by `@@unique([integrationId, environment, secretKey])`. Stores:
  - `ciphertext`, `iv` (unique 12-byte random nonce per write), `authTag` (16-byte GCM authentication tag)
  - `keyVersion` (currently `1`)
  - `maskedHint` (safe display hint only, never plaintext)
  - `rotatedAt`, `updatedByAdminId`, `updatedByEmail`
- **`PaymentAttempt` environment isolation**: Added `integrationMode IntegrationMode?` and `providerKeyIdHint String?` so existing outstanding payments and refunds remain pinned to the exact Razorpay environment (`TEST` or `LIVE`) they were created in. `assertPaymentAttemptModeMatch(attemptMode, activeMode)` rejects mismatches with `ENVIRONMENT_MISMATCH`.

## 3. Credential Resolution & Deterministic Precedence

`resolveRazorpayCredentials(mode)` enforces deterministic precedence:

1. **Database credentials** (if any DB field or secret exists for that `mode`) take precedence over environment variables.
2. **Fail closed on decryption error**: If stored ciphertext cannot be decrypted (tampered data, wrong or missing `INTEGRATION_ENCRYPTION_KEY`), the resolver returns `DECRYPTION_ERROR` and **never** silently falls back to environment variables.
3. **Environment variable fallback**: Only used when no DB configuration exists for that `mode`.
   - `TEST`: `RAZORPAY_TEST_KEY_ID`, `RAZORPAY_TEST_KEY_SECRET`, `RAZORPAY_TEST_WEBHOOK_SECRET`
   - `LIVE`: `RAZORPAY_LIVE_KEY_ID` (or `RAZORPAY_KEY_ID`), `RAZORPAY_LIVE_KEY_SECRET` (or `RAZORPAY_KEY_SECRET`), `RAZORPAY_LIVE_WEBHOOK_SECRET` (or `RAZORPAY_WEBHOOK_SECRET`)

## 4. Encryption & Security Controls

Implemented in [integration-crypto.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/src/security/integration-crypto.ts) and [integrations.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/src/services/admin/integrations.ts):

- **AES-256-GCM authenticated encryption** with a unique random 12-byte IV per write and versioned `keyVersion`.
- **Master key outside DB & repo**: `INTEGRATION_ENCRYPTION_KEY` (64 hex chars / 32 bytes) resides solely in backend environment configuration. In `NODE_ENV=production`, encrypt/decrypt throws immediately if the key is missing or malformed (fail closed).
- **Write-only secrets**: Secrets are never returned to the browser. Leaving replacement fields blank preserves existing stored encrypted secrets.
- **One-time webhook secret rotation**: `POST /api/v1/admin/integrations/razorpay/webhook-secret/rotate` generates a strong `whsec_...` secret, encrypts it at rest, and returns plaintext **once** for copying into the Razorpay dashboard.
- **RBAC**: Granular `integrations.read` and `integrations.manage` permission keys (60 total catalogue keys).
- **Step-up TOTP MFA**: Modifying secrets, enabling payments, switching `TEST`/`LIVE` mode, updating `LIVE` Key ID, or rotating webhook secrets requires a fresh 6-digit authenticator code verified with replay protection (`lastUsedTotpStep`).
- **Audit logging & redaction**: All config updates, mode changes, webhook rotations, and connection tests emit `AdminAuditLog` records. Forbidden key fragments (`keyid`, `keysecret`, `apikey`, `credential`, `webhooksecret`, `encryptionkey`) are automatically stripped/redacted.
- **Honest verification semantics**: `POST /api/v1/admin/integrations/razorpay/test` runs a non-destructive `GET https://api.razorpay.com/v1/orders?count=1` using Basic Auth. It explicitly states that API connection success does **not** verify webhook delivery.

## 5. Encryption-Key Rotation & Recovery Procedure

To rotate `INTEGRATION_ENCRYPTION_KEY` safely with zero downtime:

1. Generate a new 32-byte key:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Set the backend environment variables:
   - `INTEGRATION_ENCRYPTION_KEY_PREVIOUS=<old 64-hex key>`
   - `INTEGRATION_ENCRYPTION_KEY=<new 64-hex key>`
3. Restart the backend process. Reads transparently try `INTEGRATION_ENCRYPTION_KEY` first, then fall back to `INTEGRATION_ENCRYPTION_KEY_PREVIOUS`.
4. Re-save each active integration secret through `Settings → Integrations` (with step-up TOTP MFA) so every row is re-encrypted with the new key and a fresh IV.
5. Verify API connection tests succeed for active environments.
6. Remove `INTEGRATION_ENCRYPTION_KEY_PREVIOUS` and restart the backend.

If `INTEGRATION_ENCRYPTION_KEY` is lost permanently, stored ciphertext **cannot** be recovered (by design). Restore the key from your secure offline secret backup, or replace and re-enter credentials in `Settings → Integrations` after revoking/rotating old keys in the Razorpay dashboard.

## 6. Razorpay One-Time Webhook Setup

Webhook URLs are generated automatically from `BACKEND_PUBLIC_URL` (or `API_BASE_URL`):

- Test: `<BACKEND_PUBLIC_URL>/api/v1/webhooks/razorpay/test`
- Live: `<BACKEND_PUBLIC_URL>/api/v1/webhooks/razorpay/live`

Required Razorpay dashboard webhook events (separate webhook registrations for Test and Live modes):

- `payment.authorized`
- `payment.captured`
- `payment.failed`
- `order.paid`
- `refund.created`
- `refund.processed`
- `refund.failed`

## 7. Hostinger Cloud Startup Compatibility

- Uses only **Prisma + MySQL/MariaDB** and Node.js built-in `node:crypto` (`aes-256-gcm`).
- Requires **no** Redis, Docker, external secret-manager subscriptions, or permanent background worker processes.
- All configuration changes take effect immediately from the database on the next request.
