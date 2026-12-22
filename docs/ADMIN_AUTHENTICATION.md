# Admin authentication & session lifecycle

## Multi-factor authentication flow

Every administrator login requires password authentication followed by mandatory TOTP two-factor verification before any session cookie is granted:

1. **Password step (`POST /api/v1/admin/auth/login`)**:
   - Email is normalised (`trim().toLowerCase()`).
   - Verified against `AdminUser.passwordHash` (`scrypt$v1$<salt>$<64-byte derived key>`, verified via `crypto.timingSafeEqual`).
   - Account lockout protects against brute-force attempts (`5` consecutive failures lock the account for `15` minutes).
   - Inactive (`PENDING_ACTIVATION`, `SUSPENDED`, `LOCKED`, `DEACTIVATED`) accounts cannot proceed.
   - Upon success, `loginAdminWithPassword` creates a single-use opaque `AdminAuthChallenge` (`10`-minute TTL, stored only as HMAC-SHA256 hash) stored in `HttpOnly` cookie `rvb_admin_mfa_challenge`.
2. **First-time MFA enrolment (`/mfa/enrol`)**:
   - When `AdminUser.mfaEnabled === false`, login directs to `/mfa/enrol`.
   - `GET /api/v1/admin/auth/mfa/enrol` creates or safely reuses an unverified `AdminMfaCredential` encrypted with **AES-256-GCM** (random 12-byte IV + 16-byte auth tag). Concurrent React StrictMode requests handle `P2002` idempotently so one shared unverified secret is served cleanly.
   - The admin relay renders QR code PNG data server-side (`qrcode`), keeping raw `otpauth://` and optional manual Base32 setup key collapsed behind a toggle by default.
   - Confirming with a valid live 6-digit RFC 6238 SHA-1 TOTP (`±1` 30-second window) marks `mfaEnabled = true`, hashes `10` generated `XXXX-XXXX` recovery codes (`AdminMfaRecoveryCode`), returns those 10 codes **once** to the user for offline storage, rotates to a new `AdminSession`, consumes the challenge, and swaps `rvb_admin_mfa_challenge` for `rvb_admin_session`.
3. **Subsequent MFA verification (`/mfa/verify`)**:
   - Supports either a live 6-digit TOTP code or a single-use recovery code (`useRecoveryCode: true`).
   - **TOTP replay prevention**: Stores `AdminMfaCredential.lastUsedTotpStep` and rejects any code whose matched time step is `<= lastUsedTotpStep` (`OTP_REPLAYED`).
   - `5` consecutive MFA failures lock MFA verification (`MFA_LOCKED`) for `15` minutes.

## Session timeouts & revocation

- Sessions persist in MySQL `AdminSession` using an HMAC-SHA256 hash of a 256-bit opaque token (`rvb_admin_session`).
- **Idle timeout**: `30` minutes sliding window (`ADMIN_SESSION_IDLE_MINUTES`, range 5–240), refreshed on validated requests without exceeding the absolute limit.
- **Absolute lifetime**: `12` hours maximum (`ADMIN_SESSION_ABSOLUTE_HOURS`, range 1–72), enforced even during continuous activity.
- **Immediate revocation triggers**:
  - Explicit Sign Out (`POST /api/auth/logout`).
  - Successful password recovery reset (`completeAdminPasswordReset`).
  - Account suspension or deactivation (`updateAdminAccountStatus`).
  - Administrative force-revocation (`revokeTargetAdminSessions`).
- If a stale/revoked `rvb_admin_session` cookie reaches `/account`, the user is routed to `/session-expired`.

## Account activation & password recovery

- **Password strength** (`validateAdminPasswordStrength`): `12–128` characters requiring uppercase, lowercase, number, and symbol.
- **Recovery (`/forgot-password` -> `/reset-password`)**:
  - `POST /api/v1/admin/auth/password-reset/request` logs whether an account matched in audit history while returning a uniform generic HTTP 200 message over HTTP (never exposing recovery tokens in API responses).
  - Confirmation validates single-use `AdminActionToken` (`30`-minute TTL), updates `passwordHash`, revokes all active sessions, preserves mandatory MFA (`mfaEnabled` remains unchanged), and marks the token consumed (`usedAt`).
- **Activation (`/activate`)**:
  - Single-use `AdminActionToken` (`24`-hour TTL) sets an active password on `PENDING_ACTIVATION` accounts; first login still requires mandatory MFA enrolment.
