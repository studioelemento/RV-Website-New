# Admin reusable component library

Reusable Phase 7B interface components live under `admin/src/components/ui/` (barrel export `@/components/ui` in [index.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/index.ts)), designed without heavy third-party UI libraries.

## Component inventory

| Category | File | Exports | Notes |
| --- | --- | --- | --- |
| Layout | [layout.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/layout.tsx) | `AdminBreadcrumbs`, `AdminPageHeader`, `AdminContentContainer`, `AdminSectionPanel`, `AdminToolbar` | Standardized hierarchy, `flush` panel mode for full-bleed tables, and responsive action slots |
| Form Controls | [forms.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/forms.tsx) | `AdminFormField`, `AdminTextInput`, `AdminNumberInput`, `AdminDateInput`, `AdminTextarea`, `AdminSelect`, `AdminCheckbox`, `AdminRadioGroup`, `AdminSwitch` | Shared accessible `aria-describedby` / `aria-invalid` error binding, `tabular-nums` numbers, and `<button role="switch">` |
| Actions | [actions.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/actions.tsx) | `AdminButton`, `AdminIconButton`, `AdminDropdownMenu`, `AdminActionMenu` | Variants `primary`, `secondary`, `destructive`, `ghost`; keyboard-navigable `ArrowDown`/`ArrowUp`/`Home`/`End`/`Escape` popup menus |
| Data Display | [data-display.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/data-display.tsx) | `AdminStatusBadge`, `AdminSearchInput`, `AdminFilterSelect`, `AdminTabs`, `AdminEmptyState`, `AdminLoadingSkeleton`, `AdminErrorState`, `AdminPagination` | Badge tones (`neutral`, `success`, `warning`, `danger`, `info`), keyboard `ArrowLeft`/`ArrowRight` tablist, page-size selector (`10/25/50`) |
| Data Table | [data-table.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/data-table.tsx) | `AdminDataTable<T>`, `AdminTableColumn<T>`, `AdminTableSort` | Server-driven sort callbacks, right-aligned numeric formatting, row action slot, `.admin-table-scroll` overflow containment, built-in loading/empty/error slots |
| Overlays | [overlays.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/overlays.tsx) | `AdminModalDialog`, `AdminConfirmationDialog`, `AdminSidePanel`, `AdminTooltip` | Focus trapping, `Escape` & backdrop dismissal, body scroll lock, focus restoration on close |
| Notifications | [toast.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/ui/toast.tsx) | `AdminToastProvider`, `useAdminToast` | `role="status"` live region with `success`, `warning`, `danger`, and `info` tones |

## Development-only showcase route

- Route: `/preview/components` ([page.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/app/preview/components/page.tsx), [component-library-showcase.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/preview/component-library-showcase.tsx)).
- Guarded at entry with `if (process.env.NODE_ENV !== "development") { notFound(); }` so production builds return **HTTP 404** cleanly even when `ENABLE_ADMIN_PREVIEW="true"`.
