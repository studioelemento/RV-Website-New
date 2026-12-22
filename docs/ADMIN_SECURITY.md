# Admin security architecture

## Core security controls

1. **No default or seeded production administrator credentials**:
   - Migrations never seed default administrator emails, passwords, MFA secrets, or active accounts.
   - Public registration is absent from both UI and API routes.
   - Initial Super Admin creation requires explicit local owner execution (`npm run admin:provision -- --confirm-super-admin`).
2. **Cryptographic storage (`backend/src/security/admin-crypto.ts`)**:
   - **Passwords**: `scrypt` (`64`-byte derived key, `16`-byte random salt, `timingSafeEqual` verification).
   - **TOTP secrets**: AES-256-GCM authenticated encryption (`ADMIN_MFA_ENCRYPTION_KEY`, 32-byte key, per-record random 12-byte IV & auth tag).
   - **Session tokens, MFA challenges, action tokens & recovery codes**: HMAC-SHA256 keyed with `ADMIN_SESSION_SECRET`; plaintext secrets and tokens are never stored in MySQL.
3. **Fail-closed production configuration (`backend/src/security/admin-config.ts`)**:
   - In `NODE_ENV=production`, admin endpoints return HTTP `404` unless `ENABLE_ADMIN_PREVIEW="true"` is explicitly set.
   - When enabled in production, `validateAdminSecurityStartupConfig` requires a configured non-placeholder `ADMIN_SESSION_SECRET` (`>= 32` chars), a valid 64-hex-character `ADMIN_MFA_ENCRYPTION_KEY`, and an `https://` `ADMIN_URL`.
4. **Transport, CSRF & abuse protection**:
   - Admin browser traffic uses same-origin `/api/auth/*` and `/api/dashboard` Next.js relays that enforce host-only `HttpOnly; SameSite=Lax` cookies, strip raw auth tokens, and exclude private customer contact/address/message fields from dashboard payloads.
   - Backend admin mutations verify `Origin === getAllowedAdminOrigin()`, enforce `16 KiB` JSON limits (`readBoundedJson`), and apply rate limits (`checkAdminRateLimit`: login `10 / 10 min`, MFA `10 / 10 min`, password reset `5 / 15 min`, plus persistent DB login & MFA attempt lockouts).
   - All auth endpoints and pages return `Cache-Control: no-store` / dynamic SSR with `robots: { index: false, follow: false }`.
5. **Secret-redacting append-only audit log (`backend/src/services/admin/audit.ts`)**:
   - Records security events (`ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_BLOCKED_LOCKED`, `ADMIN_MFA_ENROLLED`, `ADMIN_MFA_VERIFIED`, `ADMIN_MFA_REPLAY_BLOCKED`, `ADMIN_MFA_RECOVERY_USED`, `ADMIN_RECOVERY_CODES_REGENERATED`, `ADMIN_LOGOUT`, `ADMIN_PASSWORD_RESET_*`, `ADMIN_ACCOUNT_ACTIVATED`, `ADMIN_ACCOUNT_PROVISIONED`, `ADMIN_ACCOUNT_STATUS_CHANGED`, `ADMIN_ROLES_UPDATED`, `ADMIN_SESSIONS_REVOKED`, `ADMIN_PERMISSION_DENIED`) plus Phase 8 catalogue, review moderation/reply (`PRODUCT_REVIEW_MODERATED`, `PRODUCT_REVIEW_BULK_MODERATED`, `PRODUCT_REVIEW_REPLY_SAVED`, `PRODUCT_REVIEW_REPLY_PUBLISHED`, `PRODUCT_REVIEW_REPLY_UNPUBLISHED`), and coupon actions (`COUPON_CREATED`, `COUPON_UPDATED`, `COUPON_ACTIVATED`, `COUPON_DEACTIVATED`, `COUPON_ARCHIVED`, `COUPON_RESTORED`, `COUPON_DUPLICATED`, using `couponCode` metadata so audit logs stay readable) in `AdminAuditLog`.
   - Recursively redacts any metadata key containing `password`, `secret`, `otp`, `totp`, `recoverycode`, `token`, `cookie`, `authorization`, or exact `code` (`"[redacted]"`).
6. **Preview & uploaded media hardening (Phase 8B)**:
   - Public `/shop/preview/[token]` snapshots support explicit revocation (`AdminPreviewSnapshot.revokedAt`), return `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex, nofollow`, and mint short-lived HMAC-signed `?grant=` URLs for non-published product media (`media-access.ts`), blocking unauthenticated direct access to unpublished uploaded assets (`404`).
6. **Production activation checklist items**:
   - Dedicated shared rate-limiting store (e.g., Redis at edge/API gateway) across replicas.
   - Provision real email delivery for password recovery and account activation links prior to onboarding secondary administrators.
   - Generate dedicated production `ADMIN_SESSION_SECRET` and 32-byte hex `ADMIN_MFA_ENCRYPTION_KEY` in encrypted server secrets storage.
