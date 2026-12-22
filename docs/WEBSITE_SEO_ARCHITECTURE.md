# Website SEO Architecture (Phase 11B)

## Technical SEO Stack

- **Canonical Origin**: Resolved via `getCanonicalOrigin(cfg.seo.canonicalOrigin)` (`website/src/lib/seo.ts`), defaulting to `https://rvbrothers.in` and ignoring `localhost`/`127.0.0.1` in production.
- **Dynamic Metadata**: `website/src/app/layout.tsx` (`generateMetadata()`) emits global title/description, favicon, Open Graph defaults, and optional Google Search Console `google-site-verification` meta tag. Corporate pages (`/`, `/about`, `/businesses`, `/contact`, divisions) inherit `SeoPageMetadata` overrides dynamically (`cache: "no-store"`).
- **Dynamic XML Sitemap (`website/src/app/sitemap.ts`)**: Includes canonical published corporate pages, non-fixture published products, non-fixture published Insights articles, and complete legally published policies. Excludes drafts, archives, previews, admin, cart, checkout, order tracking, API endpoints, dev fixtures, and any page with `noIndex: true`.
- **Dynamic Robots (`website/src/app/robots.ts`)**: Disallows everything (`Disallow: /`) whenever `NODE_ENV !== "production"` or `ENABLE_SITE_PREVIEW === "true"`. In production, disallows `/api/`, `/cart`, `/checkout`, `/track-order`, `/admin`, `/cms-preview/`, `/shop/preview/`, `/shop$`, plus any admin-configured `robotsExtraDisallow` paths.
- **Structured Data (JSON-LD)**: Root `Organization` & `WebSite` read dynamically from `WebsiteSettings`; `Product` JSON-LD preserves the guard omitting `Offer` markup when `purchasable === false`. No fabricated stock, reviews, prices, or certifications are emitted.
- **Preview Security Headers (`website/next.config.ts`)**: `/cms-preview/:path*` enforces `Content-Security-Policy: frame-ancestors 'self' <ADMIN_URL>`, `X-Robots-Tag: noindex, nofollow, noarchive`, and `Cache-Control: no-store, max-age=0`.
- **Custom Not Found Page**: `website/src/app/not-found.tsx` returns a branded `404` page.
- **Redirects**: Existing `ProductSlugHistory` and `ArticleSlugHistory` stay intact; custom `UrlRedirect` rules enforce loop/chain/open-redirect/core-route-conflict checks.
