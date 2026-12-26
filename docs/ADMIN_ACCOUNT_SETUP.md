# Owner Super Admin account setup guide

No administrator accounts are auto-seeded during database migrations or application startup. The initial **Super Administrator** account must be provisioned locally by the owner using the interactive CLI.

## Prerequisites

1. Local MySQL `rvbrothers` database is running and all migrations in the intended release are applied (`npm run prisma:status`); the current release has 21 migration folders.
2. `backend/.env` has valid local database connectivity (`DATABASE_URL` pointing to `localhost` / `127.0.0.1`).

For hosting, start with [Hostinger Cloud: step by step](HOSTINGER_CLOUD_STEP_BY_STEP.md). This CLI is deliberately interactive and loopback-only. Restoring an existing owner account does not require creating a second one, and ordinary managed hosting SSH does not guarantee npm access.

## Provisioning command (Windows PowerShell & cross-platform)

Run from the repository root (`rv-brothers`):

```powershell
# Recommended in Windows PowerShell 5.1 / 7+
npm run admin:provision -- --confirm-super-admin
```

Alternative verified equivalents:

```powershell
# Explicit quoted -- delimiter in PowerShell
npm run admin:provision '--' --confirm-super-admin

# Workspace-scoped invocation
npm --workspace backend run admin:provision '--' --confirm-super-admin

# Direct backend execution (without npm wrapper)
cd backend
node --conditions=react-server --import tsx scripts/admin-provision.ts --confirm-super-admin
```

> **Note on PowerShell argument forwarding**: Windows PowerShell strips a standalone `--` token before passing arguments to `npm`. Root [package.json](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/package.json) forwards `--` into the `backend` workspace (`"admin:provision": "npm run admin:provision --workspace backend --"`) and [admin-provision.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/scripts/admin-provision.ts) checks both `process.argv` and npm's parsed `npm_config_confirm_super_admin === "true"` while continuing to refuse execution cleanly (`Refusing unconfirmed Super Admin provisioning`) whenever no confirmation flag is supplied.

The CLI (`backend/scripts/admin-provision.ts`):

1. Confirms `--confirm-super-admin` was passed explicitly (refuses unconfirmed execution).
2. Refuses accidental duplicate creation if a non-fixture `SUPER_ADMIN` already exists (unless `--allow-additional` is explicitly passed).
3. Prompts interactively for:
   - Administrator full name
   - Administrator email address (normalised lowercase)
   - Strong password entered with hidden terminal masking (`12–128` chars, uppercase, lowercase, number, and symbol) and password confirmation
4. Seeds the `50`-permission RBAC catalogue (`SUPER_ADMIN`), stores only the salted `scrypt` password hash, activates the account with `mfaEnabled = false`, and records an `ADMIN_ACCOUNT_PROVISIONED` audit event.

## First sign-in & MFA enrolment

1. Start the workspace servers and open `http://localhost:3002/login`.
2. Enter your provisioned email address and password.
3. MFA follows the account's preference. With MFA OFF, sign-in uses email/password. To enable it, open **My Account → Two-Factor Authentication → Turn MFA ON**, verify the current password, then complete `/mfa/enrol`:
   - Scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden, etc.).
   - Enter the live 6-digit verification code.
4. Save all **10 single-use recovery codes** presented once on confirmation into a secure offline vault/password manager, acknowledge storage, and continue to `/account`. Turning MFA OFF later requires the current password and authenticator code, invalidates the setup/recovery codes and signs sessions out. Hosting migration does not authorize changing the existing preference.
