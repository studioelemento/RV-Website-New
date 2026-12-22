# Google Search Console Configuration

## Meta Tag Verification

1. Open Google Search Console and select **URL prefix** (`https://rvbrothers.in`).
2. Copy **only** the `content="..."` token value from the HTML tag verification method (letters, digits, hyphens, and underscores — 16 to 128 characters).
3. Paste it into **Admin → Website → SEO Settings → Search Console & Technical → GSC Meta Verification Token** and click **Save Technical SEO**.
4. The website dynamically emits `<meta name="google-site-verification" content="<token>" />` in `generateMetadata()` (`website/src/app/layout.tsx`) without rebuilding. Arbitrary HTML or `<script>` tags are rejected server-side (`INVALID_GSC_TOKEN`).

## Domain Property DNS Verification (Recommended for Production)

- For whole-domain coverage across `rvbrothers.in` and subdomains, the owner or developer should add Google's provided `TXT` record (`google-site-verification=...`) in DNS (Hostinger / Cloudflare).

## Sitemap & Robots URLs

- Canonical Production Origin: `https://rvbrothers.in`
- XML Sitemap: `https://rvbrothers.in/sitemap.xml`
- Robots.txt: `https://rvbrothers.in/robots.txt`

> **Note**: Non-production environments (`NODE_ENV !== "production"` or `ENABLE_SITE_PREVIEW === "true"`) automatically disallow all crawling in `robots.txt` to prevent accidental indexing of staging/development instances. External Search Console ownership verification is **not** claimed until performed on the live domain.
