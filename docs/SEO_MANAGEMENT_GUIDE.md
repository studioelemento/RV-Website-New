# SEO Management Guide

## Metadata Precedence Hierarchy

1. **Page-specific SEO** (`SeoPageMetadata` via **Website → SEO Settings**, or `ProductSeo` / `Article` in their respective existing editors).
2. **Global Website Defaults** (`WebsiteSettings.seo`: default SEO title, default meta description, default OG image, canonical production origin).
3. **Verified Static Fallback** (`FALLBACK_WEBSITE_CONFIG` in `website/src/lib/website-config.ts`).

## Managed Pages

- Homepage, About Us, Businesses Overview, Industrial Fasteners & Bearings, Educational Toys, FMCG & Health Essentials, Insights Listing, Contact Us, and the 4 policy routes (`privacy-policy`, `terms-and-conditions`, `shipping-policy`, `return-refund-policy`).
- **Product SEO** remains exclusively inside the Products editor (`/products/[id]/edit`).
- **Article SEO** remains exclusively inside the Insights editor (`/website/insights`).

## Technical Safeguards

- Advisory character-length guidance is displayed (`~50–60` chars title, `~120–160` chars description) without hard-blocking valid edits.
- Pages marked `noIndex: true` emit `<meta name="robots" content="noindex, nofollow">` and are automatically omitted from `/sitemap.xml`.
- Redirects (`/api/v1/admin/seo/redirects`) enforce normalization, block open redirects, reject conflicts with core system routes, prevent self-loops, and reject redirect chains.
