# Article Content Management & Handover

## Content Assessment Summary

Inspection during Phase 6A verified:
- `website/src/content/home.ts` contains 3 illustrative `homeArticles` entries linking to legacy `rvbrothers.in` URLs and using `/home/antioxidants.webp`, `/home/antioxidant-foods.webp`, and `/home/ginger.webp`.
- `website/public/insights/insights-cover.webp` is available locally.
- `docs/CONTENT_INVENTORY.md` records 4 legacy article URLs.
- **Verified gap**: Full legacy article bodies, original publication dates, and individual author attributions are not present in the repository. No fictional articles, dates, or named individual attributions were invented.

## Importer & Preview Fixture Tooling

### Legacy Importer (`npm --workspace backend run article:import`)

- Source file: `backend/scripts/article-data.json` (optional; not committed with fabricated articles).
- When `article-data.json` is absent, `article:import` logs a clear message and exits `0` cleanly without creating placeholder articles.
- When an authorised `article-data.json` is supplied, the importer validates each entry through `validateEditorialArticleInput`, creates/updates categories, tags, authors, media, articles, slug history, and initial revisions idempotently, and preserves existing editorial edits unless explicitly targeted.

### Isolated Preview Fixtures (`npm --workspace backend run article:preview-fixture -- <seed|clean>`)

- Strictly blocked when `NODE_ENV=production`.
- Marks all seeded categories, tags, authors, media, and articles with `isPreviewFixture = true`.
- Seeds 4 `PUBLISHED` preview articles (`preview-article-consortium-overview`, `preview-article-industrial-fasteners-guide`, `preview-article-educational-toys-learning`, `preview-article-fmcg-quality-standards`), 1 `DRAFT` article, 1 `ARCHIVED` article, and 1 future-scheduled `SCHEDULED` article, plus 1 historical slug entry (`preview-article-consortium-legacy-slug`) and company-level attribution (`RV Brothers Business Consortium`).
- `clean` removes only `isPreviewFixture = true` records and never modifies genuine data.

## Future Phase 11 Admin Requirements (Article & Insights Management)

Phase 11 (Admin Website and Marketing Management) should build an authenticated management interface on top of the Phase 6A models without altering public read contracts:
1. **Rich-text editorial editor**: Structured formatting for `h2`–`h4`, paragraphs, bold/italic, bullet & numbered lists, tables, blockquotes, figures/captions, links, and allowlisted YouTube (`youtube-nocookie.com`) / Vimeo (`player.vimeo.com`) embeds using `shared/article-rich-text.ts`.
2. **Lifecycle & UTC scheduling**: Draft, Scheduled (`scheduledAt`), Published (`publishedAt`), and Archived workflows, plus homepage visibility (`showOnHomepage`), featured toggle (`isFeatured`), and `homepagePriority` ordering.
3. **Categories, tags & authors**: CRUD for `ArticleCategory` (including `displayOrder` and `isActive`), `ArticleTag`, and `ArticleAuthor` (keeping authors distinct from admin logins).
4. **Media library & SEO**: Image upload/selection into `ArticleMedia` with required alt text, optional caption, SEO title/description/social image overrides, and `allowSearchIndexing` toggle.
5. **Revisions & slug redirects**: Automatic `ArticleRevision` snapshots on save/publish and `ArticleSlugHistory` preservation when editing a published slug.

## Phase 6B Completion & Handover to Phase 6C

Phase 6B replaced `/insights` and static `homeArticles` in `website/src/components/home/sections.tsx` (`InsightsShowcase`) with database-driven editorial views (`ArticleCard`, `InsightsListing`, `ArticleDetailView`, `ArticleRichText`, `ArticleVideoEmbed`, `ArticleShareControls`). Genuine article migration and third-party embed privacy disclosures remain scheduled for Phase 6C/6D.
