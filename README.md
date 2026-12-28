# RV Brothers Business Consortium

The foundation supports a corporate website with integrated eCommerce and guest checkout. Phase 2A adds the shared website shell and development route previews. The [development roadmap](docs/DEVELOPMENT_ROADMAP.md) tracks later phases and their review checkpoints.

The stack uses React, Next.js App Router, TypeScript, Node.js, Tailwind CSS, Prisma ORM, MySQL, and Lucide React. npm workspaces share a lockfile while each application owns its Next.js and TypeScript configuration.

| Path | Purpose |
| --- | --- |
| `website/` | Public Next.js application and server-side REST client |
| `backend/` | Node.js Route Handlers, services, and central Prisma configuration |
| `admin/` | Administration Next.js App Router portal (port `3002`, no direct DB access) |
| `shared/` | Shared TypeScript contracts, constants, and validation utilities |
| `capacitor-mobileapp/` | Separate Capacitor Android admin companion and isolated client demonstration |
| `docs/` | Requirements, design, architecture, roadmap, and development records |

## Deployment guides

For a fresh catalogue, use [one-time product/review initialization](docs/ONE_TIME_CATALOGUE_INITIALIZATION.md). The private local snapshot preserves the current 4 products, 5 variants and 79 reviews. `npm run db:initialize` applies migrations and runs the guarded seed once per database; the private transfer file must be supplied separately from Git. Existing catalogues are not overwritten.

Start with the [Hostinger release setup](docs/HOSTINGER_RELEASE_SETUP.md) and [full Hostinger Cloud guide](docs/HOSTINGER_CLOUD_STEP_BY_STEP.md). Then use the [Capacitor Android release guide](docs/CAPACITOR_ANDROID_GO_LIVE_STEP_BY_STEP.md) to configure the live backend, build/sign the app and distribute it to staff or through Google Play. The guides cover backups, data migration, email/push schedules, testing, updates and recovery.

The Hostinger guide covers the new production settings, managed startup entry and guarded setup commands. Verify the hosted database and private file access before the first import.

## Local setup

Use Node.js 22.13+ in the 22.x line or Node.js 24.x, npm, and access to MySQL 8 or later for database verification.

```powershell
npm ci
Copy-Item website/.env.example website/.env.local
Copy-Item backend/.env.example backend/.env
npm run prisma:validate
npm run prisma:generate
```

Use a MySQL administrative account to create the development database if needed. Replace the example password with a unique secret and use an existing dedicated account if one is already provisioned.

```sql
CREATE DATABASE IF NOT EXISTS rvbrothers CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'rvbrothers_dev'@'localhost' IDENTIFIED BY 'replace-with-a-unique-secret';
GRANT SELECT, INSERT ON rvbrothers.* TO 'rvbrothers_dev'@'localhost';
```

Use a migration account with the privileges needed to apply the reviewed SQL and maintain the Prisma migration history. The example account is for application runtime.

Edit `backend/.env` and set `DATABASE_URL` to `mysql://rvbrothers_dev:ENCODED_PASSWORD@localhost:3306/rvbrothers`. Percent-encode reserved characters in the username or password. Leave `API_BASE_URL=http://localhost:3001` in `website/.env.local` for the default setup. Restart the applications after changing their environments. For production, inject secrets and runtime environment values through the host.

Local development uses ports 3000, 3001 and 3002. Production starts use the assigned `PORT`, defaulting to 3000 for each separate app. The root `npm start` selects the workspace using `RVB_APP`. Keep database credentials in the backend environment. For a remote MySQL instance that requires TLS, append `?sslaccept=strict` to enable certificate-verified TLS using Node.js trust roots.

Use `npm run prisma:deploy` with the migration account against the intended local development database, then run `npm run prisma:status`. The Phase 3D migration creates the enquiry tables. See the [database architecture](docs/DATABASE_ARCHITECTURE.md).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start website, backend, and admin together |
| `npm run dev:website` | Start the website on port 3000 |
| `npm run dev:backend` | Start the backend on port 3001 |
| `npm run dev:admin` | Start the administration portal on port 3002 |
| `npm run lint` | Lint all workspaces (`website`, `backend`, `admin`) |
| `npm run typecheck` | Generate Next.js route types and check TypeScript across workspaces |
| `npm run build` | Build all workspaces for production |
| `npm run prisma:validate` | Validate the backend schema |
| `npm run prisma:generate` | Generate the backend Prisma client |
| `npm run prisma:status` | Inspect migration status on the configured database |
| `npm run prisma:deploy` | Apply reviewed migrations to the configured database |
| `npm run admin:provision -- --confirm-super-admin` | Interactive owner-controlled Super Admin provisioning (see [admin account setup](docs/ADMIN_ACCOUNT_SETUP.md)) |

##### Local URLs

- Website at <http://localhost:3000>
- Backend at <http://localhost:3001>
- Admin portal at <http://localhost:3002>
- Application health at <http://localhost:3001/api/v1/health>
- Database health at <http://localhost:3001/api/v1/health/database>

Application health returns HTTP 200. Development database health returns 200 after a successful query or 503 if the database is unavailable. The database route returns 404 in production. Use <http://localhost:3000/api/health/backend> for the website-side backend reachability check in development. See the [design system](docs/DESIGN_SYSTEM.md#preview-access) for staging preview access.

See [development status](docs/DEVELOPMENT_STATUS.md) for verified results and pending configuration..
 