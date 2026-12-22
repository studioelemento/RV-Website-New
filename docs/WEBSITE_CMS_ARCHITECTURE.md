# Website CMS Architecture (Phase 11A)

## Overview

Phase 11A implements a structured, section-based Website CMS inside the Midnight Navy `admin/` workspace, backed by the central Prisma/MySQL `backend/` service and `@shared/cms` contracts, and **connected live to all 6 corporate public website pages**. It preserves the approved layout, typography (`Plus Jakarta Sans` + `Inter`), colour palette (`#102B3F`, `#294B60`, `#F4F5F2`), and responsive behaviour without introducing a drag-and-drop page builder.

## Connected Public Website Routes (`dynamic = "force-dynamic"`)

All 6 corporate routes render through shared view components in `website/src/components/cms/cms-page-renderers.tsx`:
- `/` (`home`) — all 8 approved sections (Hero, Our Businesses, Our Products with optional `selectedProductSlugs` reusing live DB products, Our Story, Achievements & Commitments, Our Clients, Our Insights reusing live published articles, Business Enquiry).
- `/about` (`about`) — all 7 sections (Hero, Company History, Journey Timeline, Leadership, Values, Achievements & Credentials, Closing CTA).
- `/businesses` (`businesses` + division `overview` sections from `business-industrial`, `business-toys`, `business-fmcg`).
- `/businesses/industrial-fasteners-bearings` (`business-industrial` — Hero, Division Content, Enquiry CTA).
- `/businesses/educational-toys` (`business-toys` — Hero, Division Content, Enquiry CTA).
- `/businesses/fmcg-health-essentials` (`business-fmcg` — Hero, Division Content with live FMCG `ProductGrid`, Enquiry CTA).
- `/cms-preview/[token]` — **Real rendered public page draft preview** (`robots: { index: false, follow: false, nocache: true }`, `Cache-Control: no-store`, `404` on invalid/expired token).

## Database Models (`20261221001900_phase11a_website_cms`)

- `MediaAssetScope` (`CATALOGUE`, `WEBSITE`) + `scope` and `caption` on `ProductMediaAsset`.
- `CmsVersionStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`).
- `CmsPage`, `CmsPageSection` (`@@unique([pageId, sectionKey])`), `CmsPageVersion` (`@@unique([pageId, version])`), and `CmsPreviewToken` (SHA-256 `tokenHash`, 30-min expiry).

## Strict Draft Isolation & Fallback Contract

- `getPublicPublishedCmsPage(slug)` reads **strictly** from the latest immutable `PUBLISHED` `CmsPageVersion.snapshotJson`. Draft edits to content, section visibility (`isVisible`), and section order (`displayOrder`) **cannot leak** onto the live website before explicit publication.
- `website/src/lib/cms.ts` returns a discriminated union (`published` | `not_seeded` | `unavailable`):
  - **`published`**: Valid published CMS values always win; sections with `isVisible: false` return `{ visible: false }` and are **never silently resurrected** by static fallback data. Ordering strictly follows published `displayOrder`.
  - **`not_seeded`** (`404`) / **`unavailable`** (network error, `5xx`, or malformed payload): Falls back predictably to verified static copy in `website/src/content/*` without exposing drafts or private metadata.

## Hostinger Cloud Startup & MariaDB Compatibility

- Prisma + MySQL/MariaDB only (zero Redis, Docker, or background workers).
- Scheduled article publication runs via the finite Hostinger Cron job `publish-scheduled-articles`.
