# Public Product Review Submission Architecture (Phase 4D)

## Overview

Phase 4D adds unauthenticated, moderated public product review submission on individual product pages (`/shop/[slug]`) without mandatory customer registration, login, order references, or purchase verification. All new submissions default to `PENDING` moderation status and remain excluded from public review lists, rating counts, averages, distributions, and `Product` structured data until approved by an administrator in Phase 8.

## Public Submission Flow & API Contract

- **Same-origin website relay**: `POST /api/products/[slug]/reviews` (`website/src/app/api/products/[slug]/reviews/route.ts`)
  - Gated in production unless `ENABLE_SITE_PREVIEW=true` and `ENABLE_REVIEW_PREVIEW=true` (always enabled in `NODE_ENV=development`).
  - Enforces exact origin (`WEBSITE_URL` / `NEXT_PUBLIC_SITE_URL`), `application/json`, `16 KiB` body limit (`maxReviewBodyBytes`), and slug format (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
- **Backend endpoint**: `POST /api/v1/products/[slug]/reviews` (`backend/src/app/api/v1/products/[slug]/reviews/route.ts`)
  - Gated outside development unless `ENABLE_REVIEW_PREVIEW=true`.
  - Resolves published, visible products by slug on the server (`catalogueProductId`); unknown, draft, archived, or hidden products return HTTP `404`.
  - Rejects client-supplied moderation/identity keys (`status`, `approvedAt`, `originalPublishedAt`, `productId`, `source`, `legacyId`, etc.) and non-empty honeypot (`website`) with HTTP `422`.
  - **Accepted JSON fields** (`shared/reviews.ts`):
    - `submissionKey`: UUID v4 (idempotency key)
    - `rating`: integer `1–5`
    - `displayName`: required plain text (`2–120` chars)
    - `email`: required private email (`<= 254` chars; never returned in public API responses)
    - `title`: optional plain text (`<= 160` chars)
    - `body`: required plain text (`10–2000` chars; HTML tags rejected)
    - `privacyAcknowledged`: must be `true`
    - `captchaToken`: required only when `ENABLE_REVIEW_CAPTCHA=true` (non-empty provider token, `<= 4096` chars); omitted when CAPTCHA is off
    - `website`: optional empty honeypot
  - **Responses**:
    - `201`: `{ ok: true, data: { submitted: true, status: "PENDING" } }` (new `PENDING` review created)
    - `200`: `{ ok: true, data: { submitted: true, status: "PENDING" } }` (exact retry with matching `submissionKey` and `payloadHash`)
    - `403`: Disallowed `Origin`
    - `404`: Resource disabled or unknown/unpublished product
    - `409`: Duplicate submission within the 10-minute window (`DUPLICATE_REVIEW`)
    - `413` / `415`: Oversized body / unsupported content type
    - `422`: Validation failure, honeypot/disallowed fields, or invalid/expired CAPTCHA token (`fields` returned for field-level errors)
    - `429`: Rate limit exceeded (includes `Retry-After` header)
    - `503`: CAPTCHA verification service unavailable or database unavailable (sanitised error, no raw DB/provider secrets exposed)

## CAPTCHA Provider & Environment Configuration

- **Default**: Review CAPTCHA is **off**. Submissions still create `PENDING` reviews that require admin approval before publication. Honeypot + rate limiting remain.
- **Re-enable later**: set `ENABLE_REVIEW_CAPTCHA=true` on the backend and `NEXT_PUBLIC_ENABLE_REVIEW_CAPTCHA=true` on the website, plus Turnstile site/secret keys, then rebuild/redeploy.
- **Provider** (when enabled): Cloudflare Turnstile (`CAPTCHA_PROVIDER="turnstile"`), implemented behind a provider abstraction (`CaptchaVerifier` in `backend/src/security/captcha.ts`) and reusable client widget (`website/src/components/ui/captcha-widget.tsx` using explicit rendering `render=explicit` and action `"product_review"`).
- **Server-side verification** (when enabled): Calls `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response`, and `idempotency_key` (`submissionKey`).
  - Missing or placeholder secrets fail closed (`503 CAPTCHA_UNAVAILABLE`).
  - Official Cloudflare dummy test secret keys (`1x...`, `2x...`, `3x...`) are rejected in `NODE_ENV=production` unless `ALLOW_TURNSTILE_TEST_KEYS=true` is explicitly paired with `ENABLE_REVIEW_PREVIEW=true` for restricted non-live staging tests.
  - With live keys, `siteverify` validates both `hostname` (`TURNSTILE_EXPECTED_HOSTNAME` or `WEBSITE_URL` hostname) and `action === "product_review"`.
- **Environment variables** (placeholders only in `.env.example`):
  - Website: `NEXT_PUBLIC_CAPTCHA_PROVIDER="turnstile"`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `ENABLE_REVIEW_PREVIEW`
  - Backend: `CAPTCHA_PROVIDER="turnstile"`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAME`, `ENABLE_REVIEW_PREVIEW`

## Spam, Rate Limiting, Duplicate Protection & Persistence

- **Rate limiting**: `backend/src/security/review-rate-limit.ts` applies a process-local 15-requests-per-minute window without storing raw client IP addresses. **Limitation**: Multi-replica production deployments must configure a shared edge/Redis rate limiter in front of the website/backend before public launch.
- **Idempotency & duplicate protection**:
  - Exact network retries with the same `submissionKey` and `payloadHash` return `200` without creating duplicate rows.
  - Identical `[productId, email, rating, title, body]` submissions within a 10-minute bucket collide on `ProductReview.duplicateKey` (SHA-256) inside the MySQL transaction and return `409 DUPLICATE_REVIEW` without blocking legitimate future reviews from the same email.
- **Database persistence**: `backend/prisma/migrations/20261217000500_product_review_submissions` adds nullable `submissionKey`, `payloadHash`, `duplicateKey`, `privacyAcknowledgedAt`, and `privacyPolicyVersion` (`"preview-pending-owner-approval"`) to `ProductReview`. `persistProductReview` writes the `ProductReview` (`status: PENDING`, `source: WEBSITE`, `approvedAt: null`, `originalPublishedAt: null`) and an initial `ReviewModerationHistory` record (`status: PENDING`) atomically.

## Future Admin Moderation Requirements (Phase 8) & Production Activation

- **Phase 8 Admin Requirements**: Pending review queue; filtering by product, rating, date, and status; detail inspection; authenticated Approve, Reject, Mark as Spam, Hide, and Restore actions; official company responses; moderation reasons and audit history; allowing legitimate negative reviews while keeping migrated medical-claim testimonials flagged for compliance review; cache invalidation if caching is added.
- **Production Activation Checklist**:
  1. Obtain owner approval of final Privacy Policy copy (update `reviewPolicyVersion` when published).
  2. Provision live Cloudflare Turnstile sitekey and secret key for `rvbrothers.in`, set `TURNSTILE_EXPECTED_HOSTNAME`, and ensure `ALLOW_TURNSTILE_TEST_KEYS` is unset/false.
  3. Configure shared edge/Redis rate limiting and verify backend is accessible only via the website relay.
  4. Enable `ENABLE_REVIEW_PREVIEW` / production route availability once Phase 8 moderation workflow is ready.
