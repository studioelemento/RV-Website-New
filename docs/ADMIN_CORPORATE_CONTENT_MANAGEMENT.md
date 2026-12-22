# Admin Corporate Content Management

- **Route**: `/website/corporate-pages` (`admin/src/app/(shell)/website/corporate-pages/page.tsx`)
- **Permissions**: `corporate.read` / `corporate.update`.
- **Pages Managed**:
  - `about` — About Us (6 structured sections)
  - `businesses` — Businesses Overview
  - `business-industrial` — Industrial Fasteners & Bearings
  - `business-toys` — Educational Toys
  - `business-fmcg` — FMCG & Health Essentials
- **Guardrails**: Preserves factual accuracy from `website/src/content/{about,businesses}.ts` without inventing milestones, partnerships, or certifications. Drafts remain strictly isolated until explicitly published.
