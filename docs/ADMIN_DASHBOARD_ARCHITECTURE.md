# Admin dashboard architecture

## Overview

Phase 7C implements the operational RV Brothers Admin Dashboard across `shared/admin-dashboard.ts`, `backend/src/services/admin/dashboard.ts`, `backend/src/app/api/v1/admin/dashboard/route.ts`, `admin/src/app/api/dashboard/route.ts`, `admin/src/app/(shell)/dashboard/page.tsx`, `admin/src/components/dashboard/dashboard-view.tsx`, and `admin/src/components/dashboard/dashboard-charts.tsx`.

- **Workspace separation**: `admin/` performs zero direct Prisma/MySQL queries. Initial SSR on `/dashboard` calls `relayAdminBackend("/api/v1/admin/dashboard?preset=30d", { includeSession: true })` and interactive reporting date filter updates call the same-origin `GET /api/dashboard` relay.
- **Timezone & date resolution**: All reporting buckets and previous-period comparisons operate in `Asia/Kolkata` (`UTC+05:30`) via `resolveDashboardDateRange` in [admin-dashboard.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/shared/admin-dashboard.ts) (`today`, `yesterday`, `7d`, `30d` default, `90d`, `this_month`, and `custom` capped at `366` days).
- **Zero extra dependencies**: Responsive SVG bar (`SalesAnalyticsChart`) and donut (`OrderStatusDonutChart`) charts are rendered natively with accessible `<figure>` captions, keyboard-focusable bar elements (`tabIndex={0}`), hover/focus detail readouts, and `prefers-reduced-motion` support.
- **Concurrency & error handling**: `DashboardView` aborts superseded filter fetches via `AbortController` and a monotonic request sequence counter, routes `401` responses to `/session-expired`, and renders `AdminErrorState` with retry without fabricating fallback figures.

## Fixture isolation

- **Fixture isolation**: Default dashboard analytics strictly exclude test/preview fixtures (`isPreviewFixtureOrder: false`, `brand.slug !== "preview-fixture-catalogue"`, `slug` not starting with `"preview-fixture-"`, and `Enquiry.subject` not starting with `"[PHASE7C-FIXTURE]"`).
- **Development-only preview gating**: `?fixturePreview=1` is gated in `admin` SSR by `NODE_ENV === "development"` and `fixtureScope=isolated_preview` is independently blocked server-side in both `backend/src/app/api/v1/admin/dashboard/route.ts` and `getAdminDashboardAnalytics` whenever `NODE_ENV === "production"`. All fixture requests still require authenticated MFA and full RBAC permissions. Relies on [dashboard-preview-fixture.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/scripts/dashboard-preview-fixture.ts) (`npm run dashboard:preview-fixture -- seed|clean`).
