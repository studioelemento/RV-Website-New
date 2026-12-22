# Article API

## Access Gate

All Phase 6A Insights endpoints are read-only `GET` handlers under `/api/v1/` on the backend service (`backend/src/http/articles.ts`):
- Enabled in `NODE_ENV=development` or when `ENABLE_INSIGHTS_PREVIEW=true`.
- In default production (`NODE_ENV=production` without `ENABLE_INSIGHTS_PREVIEW=true`), every endpoint returns HTTP `404` (`{ ok: false, error: { code: "NOT_FOUND", message: "Not found" } }`).
- Even when `ENABLE_INSIGHTS_PREVIEW=true` is set in production, `isPreviewFixture = true` records remain excluded from all public responses.
- No unauthenticated `POST`, `PATCH`, `PUT`, or `DELETE` editorial routes exist.

## Endpoints

### `GET /api/v1/articles`

Returns paginated, publicly eligible articles.

- **Query parameters**:
  - `category`: category slug (string)
  - `tag`: tag slug (string)
  - `business`: `INDUSTRIAL_FASTENERS` | `EDUCATIONAL_TOYS` | `FMCG_HEALTH` (or lowercase/kebab aliases)
  - `featured`: `true` | `false`
  - `q`: search query matching title, excerpt, category name, or tag name (max 120 chars)
  - `page`: positive integer (default `1`)
  - `pageSize`: integer `1..24` (default `9`)
- **Validation**: Unknown parameters or invalid values return HTTP `400` (`INVALID_QUERY`).
- **Response (`200`)**: `{ ok: true, data: { items: ArticleSummary[], pagination: { page, pageSize, totalItems, totalPages }, filters } }`

### `GET /api/v1/articles/featured`

Returns publicly eligible featured articles (`isFeatured = true`) ordered by `homepagePriority ASC`, `publishedAt DESC`.

- **Query parameters**: `limit` (`1..12`, default `4`).
- **Response (`200`)**: `{ ok: true, data: { items: ArticleSummary[] } }`

### `GET /api/v1/articles/homepage`

Returns publicly eligible articles marked `showOnHomepage = true`, ordered by `homepagePriority ASC`, `publishedAt DESC`.

- **Query parameters**: `limit` (`1..12`, default `3`).
- **Response (`200`)**: `{ ok: true, data: { items: ArticleSummary[] } }`

### `GET /api/v1/articles/[slug]`

Returns a single publicly eligible article by current slug or historical slug (`ArticleSlugHistory`).

- **Response (`200`)**:
  - `article`: full `ArticleDetail` including `contentBlocks` (parsed & sanitised via `parseArticleRichText`), `author`, `category`, `tags`, `featuredImage`, `seo`, `publishedAt`, `updatedAt`.
  - `relatedArticles`: up to 3 deterministic related `ArticleSummary[]`.
  - `relatedProducts`: published & visible `ArticleRelatedProduct[]`.
  - `redirectFromSlug`: `string | null` (non-null when matched via `ArticleSlugHistory`).
  - `canonicalSlug`: current canonical `slug`.
- **Errors**: `400` (`INVALID_SLUG`) for malformed slugs; `404` (`ARTICLE_NOT_FOUND`) for missing, draft, archived, inactive-category, or future-scheduled articles.

### `GET /api/v1/article-categories`

Returns active editorial categories (`isActive = true`) ordered by `displayOrder ASC, name ASC` with live `publishedArticleCount` counts (counting only publicly eligible articles).

- **Response (`200`)**: `{ ok: true, data: { items: ArticleCategorySummary[] } }`
