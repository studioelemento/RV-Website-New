# Admin design system

## Approved Midnight Navy design tokens

Phase 7A establishes the owner-approved **Midnight Navy** design language in `admin/src/app/globals.css` alongside genuine RV Brothers Business Consortium brand assets (`admin/public/brand/` and `admin/src/app/icon.png`).

| Role | Token | Hex Value | Usage |
| --- | --- | --- | --- |
| Primary sidebar & auth brand surface | `--admin-navy` | `#102B3F` | Split-panel auth brand column, top bar, primary buttons |
| Active navigation & interactive hover | `--admin-active` | `#294B60` | Hover states, Phase 7A header badge, links |
| Workspace background | `--admin-bg` | `#F4F6F9` | Page canvas, chip fills, QR frame backdrop |
| Elevated card surface | `--admin-surface` | `#FFFFFF` | Auth cards, account identity/session/RBAC cards |
| Primary text | `--admin-text` | `#171B1E` | Body text, definition values, form values |
| Muted secondary text | `--admin-muted` | `#64748B` | Subtitles, helper copy, definition labels |
| Hairline borders | `--admin-border` | `#E2E6EB` | Card borders, input borders, row dividers |
| Success state | `--admin-success` | `#16835F` | `ACTIVE` status badge, confirmation alerts |
| Warning state | `--admin-warning` | `#D97706` | Session expiry & restricted notices |
| Error state | `--admin-danger` | `#B91C1C` | Inline validation errors, `403` access-denied alert |

## Typography & component principles

- **Headings**: `Plus Jakarta Sans` (`--font-jakarta`, local `admin/src/app/fonts/plus-jakarta-sans.woff2`).
- **UI & body copy**: `Inter` (`--font-inter`, local `admin/src/app/fonts/inter.woff2`); tabular/monospace numerals for OTP inputs, session IDs, permission keys, and recovery codes.
- **Restrained surfaces**: `9px–14px` corner radii, hairline `1px` borders, subtle `0 2px 10px rgb(16 43 63 / 4%)` card shadow, minimum `44px` (`2.75rem+`) interactive touch targets, accessible password visibility toggles, and Lucide React icons.

## Scope progression

- **Phase 7A**: Split-panel authentication routes (`/login`, `/mfa/enrol`, `/mfa/verify`, `/forgot-password`, `/reset-password`, `/activate`, `/access-denied`, `/session-expired`).
- **Phase 7B**: Full authenticated `(shell)` layout (`240px` expanded / `72px` collapsed Midnight Navy sidebar, `#294B60` active pill, sticky `60px` white top bar, responsive off-canvas drawer below `1024px`, thin `5px` scrollbar without arrow buttons, reduced-motion transitions), `50`-key permission-filtered navigation across `11` modules, protected `/account` integration, and the complete reusable component library under `admin/src/components/ui/` (previewed at `/preview/components` in development only). See [Admin navigation architecture](ADMIN_NAVIGATION_ARCHITECTURE.md) and [Admin component library](ADMIN_COMPONENT_LIBRARY.md).
- **Phase 7C**: Operational Admin Dashboard (`/dashboard`) built on `@/components/ui` with `Asia/Kolkata` reporting date filters, 4-column responsive KPI grid, restrained Midnight Navy SVG sales bar & order-status donut charts, pending operational actions, inventory alerts, recent orders, business enquiry overview, and top-selling products without fabricating metrics. See [Admin dashboard architecture](ADMIN_DASHBOARD_ARCHITECTURE.md).
- **Phase 8A**: Operational catalogue listing (`/products`), sticky-header 8-tab product editor (`/products/new`, `/products/[productId]/edit`), accessible rich-text & structured short-description editors, reusable media picker modal, `AdminSidePanel` variant configurator, and taxonomy/inventory management views styled with Midnight Navy tokens (`admin/src/app/globals.css`). See [Admin product editor](ADMIN_PRODUCT_EDITOR.md).
