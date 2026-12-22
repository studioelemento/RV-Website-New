# Admin application architecture

## Overview

Phase 7A activates the dedicated `admin/` workspace for **RV Brothers Business Consortium** while preserving clean workspace separation across `website/`, `backend/`, `admin/`, `shared/`, and `docs/`.

- **Website (`website/`)**: Customer-facing Next.js App Router storefront and corporate site (`http://localhost:3000` in development).
- **Admin (`admin/`)**: Restricted Next.js App Router administration portal (`http://localhost:3002` in development) containing **no direct Prisma or MySQL access**.
- **Backend (`backend/`)**: Central REST API runtime (`http://localhost:3001` in development), exclusive owner of `prisma/schema.prisma`, Prisma Client, password hashing, encrypted MFA secrets, session storage, RBAC evaluation, and MySQL `rvbrothers` connectivity.
- **Shared (`shared/`)**: Cross-workspace constants, validation helpers, permission catalogue (`50` keys in `shared/admin.ts`), and TypeScript DTOs.

## Request flow & cookie architecture

1. Browser interactions inside `admin/` submit only to same-origin Next.js Route Handlers under `admin/src/app/api/auth/*`.
2. Those server-side relays (`admin/src/lib/backend-relay.ts`) forward requests to `API_BASE_URL` (`http://127.0.0.1:3001`) with explicit `Origin: <ADMIN_URL>` verification, reading the incoming `HttpOnly` cookie on the server and attaching `x-rvb-admin-session` or `x-rvb-admin-challenge` headers to the backend call.
3. Sensitive credentials returned by `backend/` during multi-step login or enrolment (`challengeToken`, `sessionToken`) are **never forwarded to browser JavaScript**; the admin relay sets `HttpOnly`, `SameSite=Lax`, host-only cookies (`Secure` when `NODE_ENV=production`) and strips raw tokens from JSON responses.

## Routes & API endpoints

### Admin Next.js App Router pages (`admin/src/app/`)

| Route | Purpose |
| --- | --- |
| `/` | Redirects authenticated administrators to their first permitted route (`/dashboard` for Super Admin), otherwise `/login` |
| `/login` | Email and password login screen (`LoginForm`) |
| `/mfa/enrol` | Mandatory first-time TOTP QR setup + one-time 10 recovery codes (`MfaEnrolForm`) |
| `/mfa/verify` | TOTP 6-digit code or single-use recovery code step (`MfaVerifyForm`) |
| `/forgot-password` | Generic non-enumerating password recovery request (`ForgotPasswordForm`) |
| `/reset-password` | Single-use recovery token password reset (`TokenPasswordForm`) |
| `/activate` | Single-use account activation password setup (`TokenPasswordForm`) |
| `/account` | Protected identity, session window, resolved permissions, and recovery-code regeneration inside `(shell)` (`AccountView`) |
| `/dashboard`, `/orders/*`, `/products/*`, `/customers`, `/reviews`, `/coupons`, `/enquiries`, `/website/*`, `/reports`, `/settings/*`, `/administration/*` | Protected `(shell)` module foundation routes gated by `checkAdminRoutePermission` and Phase 7A permission keys |
| `/preview/components` | Development-only reusable UI showcase returning HTTP `404` unconditionally when `NODE_ENV !== "development"` |
| `/access-denied` | Accessible HTTP 403 RBAC denial notice |
| `/session-expired` | Session timeout / revocation notice linking back to sign-in |

### Same-origin admin relays (`admin/src/app/api/auth/`)

- `POST /api/auth/login`
- `GET /api/auth/mfa/enrol`, `POST /api/auth/mfa/enrol`
- `POST /api/auth/mfa/verify`
- `POST /api/auth/logout`
- `POST /api/auth/recovery-codes/regenerate`
- `POST /api/auth/password-reset/request`
- `POST /api/auth/password-reset/confirm`
- `POST /api/auth/activate`

### Backend admin REST routes (`backend/src/app/api/v1/admin/`)

- Auth: `/api/v1/admin/auth/{login,mfa/enrol,mfa/verify,logout,session,recovery-codes/regenerate,password-reset/request,password-reset/confirm,activate}`
- Dashboard & Analytics (Phase 7C): `GET /api/v1/admin/dashboard` (paired with same-origin `GET /api/dashboard` relay)
- Account & Role Administration (protected by `admin_accounts.read` / `admin_accounts.manage` / `roles.manage`):
  - `GET /api/v1/admin/accounts`, `POST /api/v1/admin/accounts`
  - `PATCH /api/v1/admin/accounts/[id]/status`
  - `PUT /api/v1/admin/accounts/[id]/roles`
  - `POST /api/v1/admin/accounts/[id]/revoke-sessions`

## Phase boundaries

- Phase 7B provides the authenticated Midnight Navy shell, permission-filtered navigation, route foundations across all `28` module/submodule URLs, and reusable UI component library without fabricating dashboard analytics or premature CRUD mutations.
- Core dashboard analytics and initial account/role/audit management screens begin in **Phase 7C**, followed by Catalogue/Review management (**Phase 8**) and Orders/Sales (**Phase 9**). See [Admin navigation architecture](ADMIN_NAVIGATION_ARCHITECTURE.md) and [Admin component library](ADMIN_COMPONENT_LIBRARY.md).
- All admin routes carry `robots: { index: false, follow: false }` and remain excluded from `website/` `sitemap.xml` and search indexing.
