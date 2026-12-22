# Catalogue API

The Next.js backend serves these read-only routes during local development. Outside development they require `ENABLE_CATALOGUE_PREVIEW=true` on restricted staging. Default production returns HTTP 404.

| Method and path | Query parameters |
| --- | --- |
| `GET /api/v1/products` | `page`, `limit`, `brand`, `category`, `featured`, `search`, `sort` |
| `GET /api/v1/products/[slug]` | None |
| `GET /api/v1/products/[slug]/reviews` | `page`, `limit`, `sort` |
| `POST /api/v1/products/[slug]/reviews` | None (JSON body; requires `ENABLE_REVIEW_PREVIEW=true` outside dev) |
| `GET /api/v1/brands` | `page`, `limit` |
| `GET /api/v1/categories` | `page`, `limit` |

Page defaults to 1 and has a maximum of 500. Limit defaults to 12 and has a maximum of 50. Brand and category filters use slugs. Featured accepts `true` or `false`. Search matches product names or short descriptions and accepts up to 100 characters. Product sort values are `newest` (default), `name-asc` and `name-desc`. Review sort values are `newest` (default), `oldest`, `highest` and `lowest`. Unknown, repeated or invalid query parameters return HTTP 400. Lists provide `items` and `pagination` with `page`, `limit`, `total` and `totalPages`.

Product summaries return brand, categories, primary photograph, currency, effective price range, availability, purchasability and rating. Detail adds `shortDescriptionItems` (ordered bullet-point array), sanitised rich-text `description`, optional `supportingContent` (`{ enabled: true, image, heading, description }` when enabled and non-empty, or `null` when absent/disabled), `ingredients`, `usageInstructions`, `storageInstructions`, `specifications`, the original gallery, ordered product `attributes`, active SKU selections (including `maxOrderQuantity`), regular and currently valid sale amounts, SEO and up to four `related` product summaries (using explicit `RelatedProduct` entries with a deterministic same-category/catalogue fallback). Money is represented as two-decimal strings, with null for an absent amount. Media marked as `WEBSITE_PUBLIC` resolves against the website’s public asset origin.

Search (`GET /api/v1/products?search=...`) matches product names, `shortDescription`, and `shortDescriptionItems`.

Products require Published and Visible status. Missing or nonpublic products return HTTP 404. Reviews return display name, rating, optional title, plain-text body, original publication date and any approved media and visible replies. Ratings include approved count, average and 1–5 distribution. Products with zero approved ratings return a null average and zero counts. Private emails, inventory records, exact stock quantities and moderation details are excluded.

Responses use `{ ok: true, data }` or `{ ok: false, error }` and include `Cache-Control: no-store`. Database errors use a generic HTTP 503 response. `POST /api/v1/products/[slug]/reviews` accepts public review submissions (gated outside development by `ENABLE_REVIEW_PREVIEW=true` and `WEBSITE_URL` origin check) with server-side validation, Cloudflare Turnstile verification, rate limiting, idempotent `submissionKey` handling, and 10-minute duplicate detection, returning `{ ok: true, data: { submitted: true, status: "PENDING" } }`. No administrative moderation endpoints are provided. See [Product review submission](PRODUCT_REVIEW_SUBMISSION.md).


Phase 4B adds nullable `legacyProductUrl` to product summaries and details for temporary product redirects. The value is a plain HTTPS product permalink on the original store. Other source metadata remains internal.

## Phase 8A extensions

- `GET /api/v1/products/[slug]` resolves published slug changes via `ProductSlugHistory` (returning `{ redirectToSlug }` so `/shop/[slug]` issues a `308` permanent redirect).
- `GET /api/v1/products/preview/[token]` serves short-lived (`10`-minute) unindexed draft previews to `website/src/app/(preview)/shop/preview/[token]/page.tsx`.
- `GET /api/v1/media/catalogue/[key]` serves validated uploaded `BACKEND_MEDIA` assets with `X-Content-Type-Options: nosniff`. See [Admin catalogue API](ADMIN_CATALOGUE_API.md) for authenticated `/api/v1/admin/catalogue/*` endpoints.
