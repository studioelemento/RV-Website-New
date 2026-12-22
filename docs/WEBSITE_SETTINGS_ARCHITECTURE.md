# Website Settings Architecture (Phase 11B)

## Overview

Phase 11B centralises dynamic public website settings in `WebsiteSettings` (`key = "default"`) inside the backend Prisma/MySQL database, editable through **Settings → Website** (`/settings/general`).

## Separation of Public Info vs Legal/GST Identity

- **Editable public website settings** (`WebsiteSettings`): display names, website description, business/support email, public phones, optional WhatsApp contact, public/registered display addresses, business hours, optional HTTPS Google Maps link, and social links.
- **Protected statutory/commercial identity** (`SupplierInvoiceSettings`): GSTIN, legal business name, state code, and invoice numbering remain strictly isolated under **Settings → Invoicing**. Updating public contact info **never** alters historical invoices, orders, or credit notes.

## Dynamic Runtime Delivery

- Endpoint: `GET /api/v1/website/config` (`Cache-Control: no-store`).
- Reader: `website/src/lib/website-config.ts` (`getPublicWebsiteConfig()`) with verified static fallback defaults (`FALLBACK_WEBSITE_CONFIG`) matching genuine RV Brothers contact information.
- Changes propagate across the header, footer, Contact page, metadata, robots.txt, and XML sitemap immediately **without rebuilding or restarting** `website/`.

## Permissions

- View: `corporate.read`.
- Edit: `corporate.update`.
- Every update emits an `AdminAuditLog` record (`WEBSITE_SETTINGS_UPDATED`).
