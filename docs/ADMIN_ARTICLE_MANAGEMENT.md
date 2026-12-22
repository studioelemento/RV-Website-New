# Admin Article Management (Insights)

- **Route**: `/website/insights` (`admin/src/app/(shell)/website/insights/page.tsx`)
- **Permissions**: `articles.read`, `articles.update`, `articles.publish`.
- **Backend Service**: `backend/src/services/admin/articles.ts` (activates existing Phase 6 `Article`, `ArticleRevision`, and `ArticleSlugHistory` models).
- **Scheduled Publishing**: Articles saved with status `SCHEDULED` are stored as `DRAFT` with `scheduledAt`. The finite Hostinger Cron job `publish-scheduled-articles` (`backend/src/services/maintenance/jobs.ts`) promotes due drafts to `PUBLISHED`.
- **Security**: `<script>` tags stripped server-side; slug edits automatically record `ArticleSlugHistory` (`oldSlug`) for redirect continuity.
