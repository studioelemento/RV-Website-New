# Insights and Article Architecture

## Overview

Phase 6A establishes a database-driven Insights and Article content management foundation for RV Brothers Business Consortium without altering the approved corporate homepage or `/insights` placeholder UI (which are scheduled for Phase 6B).

The architecture separates:
- **Shared contracts & rich-text sanitisation** (`shared/articles.ts`, `shared/article-rich-text.ts`)
- **Database schema & migration** (`backend/prisma/schema.prisma`, `backend/prisma/migrations/20261218000900_insights_article_foundation/migration.sql`)
- **Backend editorial services & validation** (`backend/src/db/articles.ts`, `backend/src/validation/articles.ts`, `backend/src/services/articles/articles.ts`, `backend/src/http/articles.ts`)
- **Versioned read-only REST endpoints** (`backend/src/app/api/v1/articles/**`, `backend/src/app/api/v1/article-categories/route.ts`)
- **Safe legacy import & isolated preview fixture tooling** (`backend/scripts/article-import.ts`, `backend/scripts/article-preview-fixture.ts`)

## Database Models

Migration `20261218000900_insights_article_foundation` adds nine editorial models and two enums:

- **Enums**:
  - `ArticleStatus`: `DRAFT`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`
  - `BusinessDivision`: `INDUSTRIAL_FASTENERS`, `EDUCATIONAL_TOYS`, `FMCG_HEALTH`
- **`ArticleCategory`**: Dynamic editorial categories (`id`, `name`, `slug` unique, `description`, `isActive`, `displayOrder` with `CHECK (displayOrder >= 0)`, `seoTitle`, `seoDescription`, `isPreviewFixture`, timestamps).
- **`ArticleTag`**: Optional classification tags (`id`, `name`, `slug` unique, `isPreviewFixture`, timestamps).
- **`ArticleAuthor`**: Reusable verified attribution (`id`, `name`, `slug` unique, `designation`, `bio`, `avatarMediaId` optional FK to `ArticleMedia`, `isCompanyAttribution`, `isActive`, `isPreviewFixture`, timestamps). Keeps editorial authors conceptually distinct from future administrative users.
- **`ArticleMedia`**: Central editorial image & sharing metadata (`id`, `storageKey` unique, `altText`, `caption`, `width`, `height`, `mimeType`, `isPreviewFixture`, timestamps). Supports `/insights/...`, `/home/...`, `/brand/...`, and `/company/...` assets without weakening `catalogueMedia` product path rules.
- **`Article`**: Core editorial entity (`id`, `title`, `slug` unique, `excerpt`, `contentHtml` `LONGTEXT`, `featuredMediaId`, `categoryId`, `authorId`, `businessDivision`, `status`, `isFeatured`, `showOnHomepage`, `homepagePriority` with `CHECK (homepagePriority >= 0)`, `publishedAt`, `scheduledAt`, `seoTitle`, `seoDescription`, `socialMediaId`, `allowSearchIndexing`, `sourceUrl`, `sourceExternalId`, `isPreviewFixture`, timestamps).
- **`ArticleTagAssignment`**: Many-to-many join (`[articleId, tagId]` PK, `ON DELETE CASCADE` from article, `ON DELETE RESTRICT` from tag).
- **`ArticleProductAssociation`**: Optional curated product links (`[articleId, productId]` PK, `sortOrder`, `ON DELETE CASCADE` from article, `ON DELETE RESTRICT` from product). Public read APIs expose only `PUBLISHED` + `VISIBLE` products with `purchasable` strictly reflecting `purchaseEnabled`.
- **`ArticleRevision`**: Immutable editorial snapshot history (`id`, `articleId`, `revisionNumber` unique per article, `title`, `excerpt`, `contentHtml`, `status`, `summary`, `editorLabel`, `createdAt`).
- **`ArticleSlugHistory`**: Redirect lookup table (`id`, `articleId`, `slug` unique, `createdAt`) enabling safe `redirectFromSlug` handling when an article slug changes.

## Rich-Text Sanitisation & Video Embeds

`shared/article-rich-text.ts` implements an extensible, XSS-safe allowlist parser (`parseArticleRichText`) independently from product `shared/rich-text.ts`:
- Allowed elements: `p`, `h2`, `h3`, `h4`, `ul`, `ol`, `li`, `strong`, `b`, `em`, `i`, `br`, `hr`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `a`, `img`, `blockquote`, `figure`, `figcaption`, `iframe`.
- Drops `script`, `style`, `svg`, `math`, `object`, `embed`, `form`, `input`, and inline event handlers / `javascript:` or `data:` URIs.
- Relative internal links (`/...`) and `https://` / `http://` links are permitted; external links receive safe `noopener noreferrer` metadata.
- `iframe` elements are permitted **only** when `src` uses `https://` on `www.youtube-nocookie.com` or `player.vimeo.com`, returning validated dimensions and title without `dangerouslySetInnerHTML`.

## Publication Eligibility & Query-Time Scheduling

Public visibility is evaluated dynamically in UTC (`isArticlePubliclyVisible` and Prisma `publicArticleWhere` in `backend/src/services/articles/articles.ts`):
- `status === "PUBLISHED"`
- `publishedAt === null || publishedAt <= now`
- `scheduledAt === null || scheduledAt <= now`
- `category.isActive === true`
- In `NODE_ENV=production`, `isPreviewFixture === false` is enforced unconditionally.

Drafts (`DRAFT`), archived items (`ARCHIVED`), inactive categories, and future-scheduled items (`scheduledAt > now` or `publishedAt > now`) are excluded from public lists, featured/homepage queries, detail lookups, and related-article results.

## SEO, Related Articles & Slug Redirects

- `resolveArticleSeo` provides deterministic fallbacks: `seoTitle -> title`, `seoDescription -> excerpt`, `socialImage -> socialMedia ?? featuredMedia`, `canonicalPath -> /insights/<slug>`, and `allowSearchIndexing` boolean.
- `getPublicArticleBySlug` queries direct `Article.slug` matches first, then falls back to `ArticleSlugHistory.slug`. When a historical slug resolves to an eligible published article, the response includes `redirectFromSlug` and `canonicalSlug` so Phase 6B frontend routing can issue a permanent redirect cleanly.
- Related articles are chosen deterministically: same category first, then same `businessDivision`, then latest `publishedAt`, up to 3 articles.
- Related products return only `PUBLISHED` + `VISIBLE` products with `purchasable: false` when `purchaseEnabled` is false.

## Phase 6B Frontend Delivery & Caching

- `website/src/lib/articles.ts` retrieves articles via `apiGetResult` (`cache: "no-store"`) wrapped with React `cache()` per request, ensuring scheduled publication (`scheduledAt`), `DRAFT` / `ARCHIVED` exclusions, and homepage visibility propagate immediately without stale cross-request caching. Future Phase 11 admin updates can introduce `revalidateTag` invalidation if long-lived caching is later adopted.
- `/insights` (`website/src/app/(preview)/insights/page.tsx`) uses URL-driven SSR filtering (`category`, `tag`, `business`, `q`, `page`) with `noindex` applied to filtered/paginated URLs and preview environments.
- `/insights/[slug]` (`website/src/app/(preview)/insights/[slug]/page.tsx`) issues `permanentRedirect` when `ArticleSlugHistory` resolves a legacy slug, renders `ArticleRichText` (`parseArticleRichText`) without `dangerouslySetInnerHTML`, uses click-to-load `ArticleVideoEmbed` containers for YouTube/Vimeo privacy, calculates approximate reading time at 210 WPM (`calculateArticleReadingMinutes`), and outputs `BlogPosting` JSON-LD from verified fields only.
