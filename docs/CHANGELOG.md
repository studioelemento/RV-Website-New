# Changelog

## 2026-12-31 — README Hostinger and database

- Documented Hostinger three-app deploy settings (`hostinger.cjs`, `RVB_APP`, empty output), production MySQL / phpMyAdmin access, SMTP + `process-notifications` cron, and administrator email changes via `AdminUser` in the root README.

## 2026-12-30 — Direct payment

- Checkout shows the full known total before state selection, opens Razorpay from a single checkout action and reduces the pending order screen to payment and recovery controls.

## 2026-12-30 — Checkout estimate

- Fixed the estimated total dropping known shipping charges before GST allocation is complete.

## 2026-12-30 — Checkout messaging

- Replaced the test-order label for genuine products and clarified the next payment step and the reasons checkout can be blocked.

## 2026-12-29 — Public site on by default

- `ENABLE_PUBLIC_SITE` is no longer required. Public site features (including review submit) are on unless `ENABLE_PUBLIC_SITE=false`. No Admin panel toggle. Commerce and admin still use their own flags.

## 2026-12-29 — Review CAPTCHA optional (off by default)

- Public product review submission no longer requires Cloudflare Turnstile by default. The review form submits without a CAPTCHA widget; backend skips verification unless `ENABLE_REVIEW_CAPTCHA=true` (and website `NEXT_PUBLIC_ENABLE_REVIEW_CAPTCHA=true`). Turnstile code remains for later re-enable. New reviews still save as `PENDING` and need admin approval before they appear publicly.

## 2026-12-27 — Hostinger deployment PDF

- Added a 19-page deployment manual with linked contents, database checks, separate app settings, scheduled jobs, a launch checklist, Android signing and recovery instructions.

## 2026-12-27 — Hostinger deployment fixes

- Added a managed Node startup entry, per-app builds, production access settings, explicit indexing controls and database checks before migration and one-time setup. Added admin product and inventory verification with counts only. Moved Prisma and tsx to backend dependencies and updated the lockfile.
- Verified all three production apps locally with preview flags disabled. Checked the one-time setup on an initialized fictional database and documented current Hostinger settings and recovery steps in HOSTINGER_RELEASE_SETUP.md.

## 2026-12-27 — Hostinger compatibility review

- Documented the temporary hosted endpoint results, read-only database checks, seeding requirements and outstanding production checks.

## 2026-12-27 — Admin product loading

- Skipped redundant queries for an empty catalogue, added safe product-list failure responses and clarified the unfiltered inventory empty state. Local checks passed.

## 2026-12-27 — One-time current catalogue and reviews initialization

- Audited legacy seed/import content and exported the owner-approved local catalogue (4 products, 5 variants, 79 reviews) into a private Git-ignored transfer snapshot, preserving product/stock data and review states, dates, private email, replies and history.
- Added a database receipt migration, explicit Prisma seed/initialization/export commands and transactional once-per-database import with exact target confirmation, empty-catalogue guard, concurrent protection, media checks and permanent repeat prevention. Guarded legacy import after completion and excluded private snapshots from backend build traces.
- Verified seven automated tests, actual snapshot rollback-only SQL round-trip, concurrent real seed commands and edited-data preservation. Backend lint/types/build, 22-migration replay/status, source fingerprint and trace/link checks passed. Local source schema gained only the receipt table; catalogue untouched. Documented private Hostinger transfer/initialization; no live deployment or seed performed.

## 2026-12-27 — Dependency vulnerability remediation

- Pinned patched Next.js/eslint-config-next 16.5.3 in all web workspaces and Nodemailer 11.4.0 in backend; overrode only Prisma 7.10.1's mysql2 dependency to 3.27.0, preserving Prisma/schema/runtime adapter and existing workflows. Updated root lockfile.
- Added mailer compatibility verification and passed web lint/types/builds, recovery/mobile checks, Capacitor checks and isolated production browser/API smoke tests. All three independent npm audits report zero known vulnerabilities. Documented Hostinger rebuild/rescan steps and workspace-safe startup commands; no production deployment performed.

## 2026-12-26 — Simple-English hosting and app release manuals

- Added detailed Hostinger Cloud and Capacitor Android go-live guides with owner/developer steps, configuration tables, data/media/key preservation, email/password recovery, ten cron jobs, FCM, signed APK/AAB distribution, testing, update and rollback instructions.
- Linked the manuals from project/app documentation and corrected stale deployment-reference migration/job counts, optional MFA and managed-host assumptions. Recorded preview-gate, startup-port, provisioning and storage/tooling launch requirements without changing application behavior or deploying.

## 2026-12-26 — Capacitor administrator companion

- Added a separate Android-first Capacitor app with password/MFA, order management, product/stock views and protected stock updates, review moderation/replies, enquiries and notification activity. Added polished responsive UI, fluid transitions and an isolated fictional demo mode for client walkthroughs.
- Added direct FCM device registration and server delivery alongside Expo, using existing authorization/queue rules and server-only Google OAuth credentials. Registered the distinct Capacitor package in existing Firebase; no new migration or production configuration enabled.
- Repaired interrupted SDK 36 metadata and built/installed both internal APKs. Isolated the demo under its own Android package, added explicit loopback-only emulator mode and reproducible build scripts, disabled bridge logging and bundled notices.
- Verified genuine owner sign-in/read-only sections, native encrypted storage/session restoration, real background/closed-app FCM test alerts and authenticated record links. Web/native workflows and backend rolled-back verification passed without changing commercial records or sending customer email. Hosting/scheduling, production signing and physical-phone tests remain release steps; unchanged Prisma/mysql2 advisory recorded.

## 2026-12-25 — Android navigation icons

- Replaced text symbols with density-aware Lucide clipboard, package, rating-star and chat icons. Retained tab labels, permissions, selection colours and navigation behaviour.
- TypeScript and Android export passed; refreshed emulator screenshot visually verified. No new native dependencies.

## 2026-12-25 — Android emulator screen verification

- Installed the Firebase-integrated debug app after owner debugging approval. Corrected local manifest access by restarting Metro with normal SDK/cache access.
- Verified sample login, tab navigation, orders/reviews/enquiries lists and product stock-detail display; saved emulator screenshots. Preview uses isolated fake records. No real database changes or live push/email delivery performed; release and physical-device tests pending.

## 2026-12-25 — Firebase-integrated Android build

- Corrected stale CMake staging paths; Firebase-integrated x86_64 development APK build passed (480 tasks).
- Diagnosed competing Android debugging executables launched by the emulator and restarted the verified emulator with explicit SDK selection. No device wipe or system-wide setting changes; installation/UI verification pending.

## 2026-12-24 — Local emulator preparation

- Prepared an ignored short Gradle cache without deleting the original to address Windows dependency path lengths; native rebuild is in progress.
- Verified independent mobile production API gating and browser-origin rejection. Owner confirmed local-only backend and no available phone; emulator authorization and physical-device verification remain pending.

## 2026-12-24 — FCM V1 credential connected

- Verified the owner-downloaded Firebase service-account file, stored it in the ignored credentials folder and connected it through Expo FCM V1 credentials. Confirmed assignment to the Android app without exposing private key material.
- Public app/Firebase config checks and credential ignore checks passed. No live delivery, billing or production deployment performed; backend URLs and phone testing remain pending.


## 2026-12-23 — Firebase Android configuration

- Verified Firebase activation, registered Android client and configured the ignored Google client file in local app config plus Expo development/preview secret-file environments. Added safe config verification and protected credential-directory exclusions.
- TypeScript/config checks and native regeneration passed. Server push credential and live notification testing remain pending; no billing or deployment enabled.


## 2026-12-23 — Firebase account setup and native Android build

- Verified Firebase business-account login and created the underlying Google Cloud project. Firebase activation is blocked by provider permission errors; no duplicate project, private push key, billing or deployment created.
- Built an x86_64 development APK successfully and added a repeatable local Windows CMake path helper. Phone release and UI/push verification remain pending.


## 2026-12-23 — Expo project setup

- Created and linked @rv-group/rv-brothers-admin to the Android app configuration; verified linkage and mobile TypeScript. Firebase authentication remains pending; no private credentials or paid billing configured.


## 2026-12-23 — Android admin companion foundation

- Added native app, scoped mobile authentication/API, order fulfilment/cancellation, read-only product details with stock-count updates, review moderation and enquiry replies. Added transactional activity events and permission-filtered push delivery/receipt job.
- Added local-only additive migration, channel isolation tests and setup documentation. Cloud identity/push credentials, public deployment and signed-device verification remain pending. No external push/email sent by tests.


## 2026-12-23 — Optional administrator MFA

- Added self-service ON/OFF controls with password/code confirmation, audit/rate limiting and session revocation. Added password-only login and secure session-cookie relay for OFF accounts; retained MFA verification for ON accounts. Updated account/security/auth wording.
- Existing account settings unchanged. Real service/database integration test rolled back all synthetic data; builds/typechecks/lint passed.


## 2026-12-23 — Owner administrator email

- Changed existing local studioelemento administrator to services.rvgroup@gmail.com on owner instruction, with audit entry and post-update checks. Preserved password/permissions/MFA; revoked existing sessions and recovery links. No external email sent.


## 2026-12-23 — Admin password recovery

- Wired reset requests to the existing branded sensitive-email outbox; added expiry scrubbing and atomic single-use reset consumption with session revocation. Clarified the recovery button and documented workflow/setup blockers.
- No live reset email sent or administrator account changed.


## 2026-12-23 — Mobile interaction motion

- Added mobile page-entry glide, navigation entrance/exit transitions, staggered menu links, press feedback and coordinated popup entrances without changing business logic or adding dependencies.
- Verified website lint/build, enabled and reduced-motion modes, navigation/cart controls and review form in browser.


## 2026-12-23 — About hero imagery

- Replaced the unrelated landscape with illustrative product-sourcing collaboration. Updated website/CMS defaults and legacy stock reference handling without rewriting CMS records.
- Verified website lint, production build and desktop/mobile browser layout.


- Added four client records and normalized the available logos by visible artwork bounds; DEEDI and OKA-Basu’s originals remain pending.

- Redesigned the client section with a split composition, consistent logo stages and organisation labels.

- Switched the Greenbae brand section to the Veggie Vitals primary photo.

- Replaced the hero product cutout with a generated sage-toned everyday-essentials still life.

- Removed the white background from the hero Veggie Vitals image and added a soft contact shadow using a separate transparent asset.

- Reduced desktop side-cart width from 512px to 416px.

- Replaced bright blue with deep teal across public-site accents, controls and selected states, with coordinated surface tints.

- Replaced the rejected editorial design with a modern business-led visual system and relevant industrial, toy and product imagery instead of landscape hero photography.

- Implemented the owner-selected Phase II Warm Editorial Luxury design language across the public website, with new compositions, typography, palette and commerce surfaces while retaining existing business behavior.

- Reduced duplicate public data reads and concurrent redirect refreshes; deferred review-form JavaScript until it is opened, preserving workflow and data freshness.

- Added coordinated website motion for route changes, cookie notices, menus, controls and feedback panels, respecting reduced-motion preferences.

- Simplified checkout shipping presentation to the order-summary charge and removed internal weight and slab details.

- Reworked public website and commerce surfaces with a coordinated visual design and reduced-motion-aware interaction transitions, preserving business workflows.

- Refined the public website's editorial styling, image framing and subtle motion with reduced-motion support; existing workflows and content remain unchanged.

- Made package dimensions optional for purchase readiness and storefront eligibility while retaining required positive shipment weight and validation of supplied dimensions.

- Replaced Security and Taxes placeholders with read-only views of effective policy and supplier state, plus a permission-limited product tax completeness check.

- Investigated local hydration warnings and reduced duplicate website settings requests within a server render. The reported root-element mismatch includes browser-injected attributes; production performance remains unbenchmarked.

## Phase 12A — 2026-12-22

- Added baseline HTTP security headers across `website/next.config.ts`, `admin/next.config.ts`, and `backend/next.config.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag: noindex, nofollow, noarchive` on admin & backend, preserving `/cms-preview/:path*` `CSP frame-ancestors 'self' <ADMIN_URL>`). Verified live across `3000`, `3001`, and `3002` with zero `X-Powered-By`.
- Hardened `backend/src/config/database.ts` to accept both `mysql:` and `mariadb:` protocols and increased `connectTimeout`/`acquireTimeout` to `5000ms` for cloud MariaDB TLS handshakes.
- Updated `docs/HOSTINGER_CRON_CONFIGURATION.md` (`20` migrations, all `9` Hostinger Cron jobs incl. `publish-scheduled-articles`) and created `docs/HOSTINGER_DEPLOYMENT_RUNBOOK.md` and `docs/PHASE_12A_VERIFICATION.md` for Phase 12B developer deployment.
- Passed full static security & MariaDB SQL compatibility scans (`0` risky patterns, `0` MySQL-8-only constructs), all `4` cross-phase regression suites (`R1=0 R2=0 R3=0 R4=0`), full `typecheck`/`lint`/`build` across all `3` workspaces, `prisma:validate`/`status`/`diff` (`0`), `catalogue:verify`, and `phase4e-baseline.ts`. Documented transitive `mysql2` advisory (`GHSA-f763-mv98-7rv9` inside `prisma@7.10.1` CLI). No production deployment performed.

## Phase 11 Final Integrated Verification — 2026-12-22

- Completed fresh 20-migration isolated replay on `rvbrothers_phase11b_verify` (`0` initial tables → `109` tables, `108` FKs, `98` uniques, `72` `CHECK`s, `0` diff, `policy:seed` ×2, RBAC ×2 `63` keys, CMS & `WebsiteSettings` non-overwrite guarantees; `ISO_11AB=0`).
- Added live custom URL redirect execution (`website/src/proxy.ts`, verified HTTP `308`) and staging hostname blocking (`staging.*`/`dev.*`/`preview.*`/`ALLOW_SEARCH_INDEXING=false`) in `website/src/lib/seo.ts`.
- Completed GA4 lifecycle event wiring (`view_item`, `select_item`, `view_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info` + existing `page_view`, `add_to_cart`, `remove_from_cart`, `generate_lead`, deduplicated `purchase`) and fixed `cart.productSubtotal` in `cart-page-view.tsx`.
- Verified live admin-to-public propagation without rebuilds, real browser network/cookie withdrawal (`_ga` removed, `0` pre/post-withdrawal GA requests), Phase 10A payment safety (`5/5 PASS`), persistent rate limits, Prisma/catalogue/baseline integrity, and reconciled free-shipping policy scope (not supported per owner policy).

## Phase 11B — 2026-12-22

- Recorded formal owner approval of Phase 11A (public website CMS integration, draft isolation, live publishing, version restoration).
- Applied additive MariaDB-compatible Prisma migration `20261222002000_phase11b_settings_seo_consent` (`20` migrations total, `0` diff) adding `WebsiteSettings`, `SeoPageMetadata`, and `UrlRedirect`.
- Added `shared/website-settings.ts`, `backend/src/services/settings/website-settings.ts`, activated `GOOGLE_ANALYTICS` inside `backend/src/services/admin/integrations.ts`, added 6 backend routes (`/api/v1/website/{config,redirects}`, `/api/v1/admin/settings/website`, `/api/v1/admin/seo/{pages,redirects}`, `/api/v1/admin/integrations/google-analytics`), and 2 Admin relays (`settings/website`, `seo/[[...slug]]`).
- Built Admin UI screens: `Settings → Website` (`/settings/general`), `Website → SEO Settings` (`/website/seo`), and operational **Google Analytics 4** drawer inside `Settings → Integrations` (`/settings/integrations`).
- Connected public website (`website/src/lib/website-config.ts`, `analytics.ts`, `cookie-consent.tsx`, `ga4-analytics.tsx`, `not-found.tsx`, `header.tsx`, `footer.tsx`, `contact/page.tsx`, `layout.tsx`, `sitemap.ts`, `robots.ts`, corporate `generateMetadata()`, and GA4 hooks in `enquiry-form.tsx`, `cart-context.tsx`, `order-preparation-view.tsx`).
- Added Phase 11A preview CSP hardening (`Content-Security-Policy: frame-ancestors 'self' <ADMIN_URL>`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`) on `/cms-preview/:path*` in `website/next.config.ts`.
- Verified `verify-phase11b-services.ts` (`5/5 PASS`), live Edge `verify-phase11b-browser.ts` (`5` screenshots, `8` widths `360–1920px`, `0` errors), `typecheck`/`lint`/`build` across all 3 workspaces, `prisma validate`/`status`/`diff` (`0`), `catalogue:verify`, and `phase4e-baseline.ts`. Added 9 Phase 11B & consolidated pre-launch docs.

## Phase 11A Final Public Website Integration — 2026-12-22

- Aligned `backend/src/services/cms/default-content.ts` verbatim with all 6 live corporate pages (exact button labels, copy, images, and division detail sections) and safely re-synced unedited initial v1 rows.
- Fixed draft-isolation leak caught by E2E testing: updated `getPublicPublishedCmsPage` in `backend/src/services/cms/pages.ts` to read strictly from the latest immutable `PUBLISHED` `CmsPageVersion.snapshotJson` so draft content, visibility, and ordering edits never leak prior to publish (zero migration needed).
- Upgraded `website/src/lib/cms.ts` with discriminated fallback states (`published` | `not_seeded` | `unavailable`), `resolveCmsSection`, `orderedCmsSectionKeys`, `cmsImageUnoptimized`, `safeCmsHref`, and aligned `8000ms` timeout.
- Connected all 6 public routes (`/`, `/about`, `/businesses`, `/businesses/industrial-fasteners-bearings`, `/businesses/educational-toys`, `/businesses/fmcg-health-essentials`) via `website/src/components/cms/cms-page-renderers.tsx` (`dynamic = "force-dynamic"`, zero CSS redesign, `selectedProductSlugs` reusing live DB catalogue products, live Insights articles preserved).
- Added real rendered draft preview route `/cms-preview/[token]` (`noindex`, `no-store`) and upgraded Admin `CmsPageEditorView` to embed the live rendered preview iframe (Desktop/Mobile toggle + Open in Tab) and a Media Library asset picker.
- Passed `verify-phase11a-public-e2e.ts` (all 6 pages × 8 widths `360–1920px`, draft isolation, preview, live publish with no rebuild, hidden section lock, reorder, featured products, About/Industrial edits, version restore, RBAC `200`/`403`), `typecheck`, `lint`, `build` (`backend`, `admin`, `website`), `prisma validate`/`status`/`diff`, `catalogue:verify`, and `phase4e-baseline.ts`.

## Phase 11A — 2026-12-22

- Recorded formal owner approval of Phase 10 (including integrated verification, persistent database-backed rate limiting, and all security refinements).
- Applied additive Prisma migration `20261221001900_phase11a_website_cms` (`19` migrations total, `0` diff) adding `MediaAssetScope`, `ProductMediaAsset.{scope,caption}`, `CmsVersionStatus`, `CmsPage`, `CmsPageSection`, `CmsPageVersion`, and `CmsPreviewToken`.
- Implemented `shared/cms.ts`, `backend/src/services/cms/{default-content,pages,media-library}.ts`, `backend/src/services/admin/{articles,policies,enquiries}.ts`, and wired `publish-scheduled-articles` in `backend/src/services/maintenance/jobs.ts`.
- Added 9 backend API routes (`/api/v1/cms/[slug]`, `/api/v1/cms/preview/[token]`, `/api/v1/admin/cms/{pages,pages/[slug],media}`, `/api/v1/admin/articles`, `/api/v1/admin/policies`, `/api/v1/admin/enquiries{,/export}`), 4 same-origin Admin relays, and public `website/src/lib/cms.ts`.
- Activated all 6 Phase 11A Admin interfaces: `/website/homepage`, `/website/corporate-pages`, `/website/insights`, `/website/media`, `/website/policies`, and `/enquiries`, reusing the Midnight Navy design system and existing `63`-key RBAC catalogue.
- Polished `AdminButton` icon alignment (`leftIcon`), duplicate section numbering (`1. Hero`), and CSV download handling in `admin/src/components/cms/*`.
- Verified `verify-phase11a-services.ts` (`5/5 PASS`), live Edge `verify-phase11a-browser.ts` (`7` screenshots, `0` errors), `typecheck`/`lint`/`build` across all 3 workspaces, `prisma validate`/`status`/`diff` (`0`), `catalogue:verify`, and `phase4e-baseline.ts`. Added 8 CMS architecture docs plus `PHASE_11A_VERIFICATION.md`.

## Phase 10 Final Integrated Verification — 2026-12-21

- Completed fresh 18-migration isolated replay against `rvbrothers_phase10b_verify` (`0` initial tables -> `102` tables, `105` FKs, `91` uniques, `72` `CHECK`s, `229` non-PK indexes, `0` diff, `policy:seed` idempotent, Cron CLI jobs `SUCCEEDED`, and all 4 service suites passed `26/26`).
- Migrated all 6 legacy process-local rate limiters (`admin-rate-limit.ts`, `review-rate-limit.ts`, `enquiry-rate-limit.ts`, `cart-rate-limit.ts`, `checkout-rate-limit.ts`, `order-rate-limit.ts`) and all route/guard callers (plus payment initiation/verification) onto atomic, concurrency-safe `PersistentRateLimit` (MySQL/MariaDB, privacy-hashed SHA-256 keys, `TRUST_PROXY_HEADERS` safety). Verified `verify-phase10-final-ratelimit-and-lifecycle.ts` (`4/4 PASS`: 5/25 atomic concurrency burst, all 6 helpers persisting, all 8 scheduled jobs `SUCCEEDED`, and `ORDER_CONFIRMED` enqueued exactly once across duplicate payment confirmations).
- Audited lifecycle wiring and added missing `ORDER_CONFIRMED` notification outbox enqueue inside `recordVerifiedOrderPayment` (`backend/src/services/orders/orders.ts`).
- Created [PHASE_10_INTEGRATED_VERIFICATION.md](PHASE_10_INTEGRATED_VERIFICATION.md) and updated `DEVELOPMENT_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, and `AGENT_HANDOVER.md`. Working `rvbrothers` DB untouched.

## Phase 10B — 2026-12-21

- Recorded formal owner approval of Phase 10A (Razorpay Checkout, webhook handling, and `X-Refund-Idempotency` correction).
- Applied additive Prisma migration `20261221001800_phase10b_shipping_tracking_comms` (`18` migrations total, `0` diff) adding `CourierPartner`, `OrderTrackingOtpChallenge`, `OrderTrackingAccessLink`, `EmailTemplate`, `EmailTemplateVersion`, `PersistentRateLimit`, `ScheduledJobLock`, `ScheduledJobRun`, `ShippingWeightSlab.archivedAt`, and extended `NotificationEvent`.
- Added `notifications.read`, `notifications.manage`, and `scheduled_tasks.read` (`63` RBAC keys total) and installed `nodemailer` (`0` vulnerabilities).
- Built `shared/phase10b.ts`, `backend/src/security/persistent-rate-limit.ts`, `backend/src/services/admin/shipping-settings.ts`, `backend/src/services/integrations/{smtp,turnstile}.ts` (upgrading `captcha.ts` to runtime DB config), `backend/src/services/notifications/{templates,delivery}.ts` (all 18 branded XSS-safe templates + durable lease-claimed delivery), `backend/src/services/orders/tracking.ts` (OTP + scanner-safe links), `backend/src/services/maintenance/jobs.ts` + CLI `backend/scripts/run-scheduled-job.ts`.
- Added 13 backend API routes, Admin relays, operational `/settings/shipping` and `/settings/notifications` (Templates, Logs, Scheduled Task Status), and public `/track-order` UI with Email OTP & scanner-safe link exchange.
- Verified `verify-phase10b-services.ts` (`6/6 PASS`). Added `HOSTINGER_CRON_CONFIGURATION.md`, `ORDER_TRACKING_SECURITY.md`, `SMTP_AND_TURNSTILE_INTEGRATIONS.md`, and `PHASE_10B_VERIFICATION.md`.

## Phase 10A Final Checkout Completion — 2026-12-21

- Implemented official Razorpay Standard Checkout (`checkout.js`) loader and production adapter in `website/src/lib/razorpay-checkout.ts` (with dev-only test adapter gated strictly by `process.env.NODE_ENV !== "production"`).
- Added client payment helpers in `website/src/lib/order-client.ts` and wired full interactive states into `website/src/components/checkout/order-preparation-view.tsx` (dynamic `Proceed to Payment`, `Starting Payment…` / `Awaiting Checkout…` / `Verifying Payment…`, duplicate-click ref lock, `failed`/`dismissed` + `Retry Payment`, `pending_verification` with `sessionStorage` refresh recovery + `Check Payment Status`, verified `Order confirmed`, and fixed SSR countdown hydration mismatch + confirmed summary caption).
- Replaced static env payment flag in `GET /api/v1/orders/[orderReference]` with live `getRazorpayCheckoutReadiness()` reading Admin Integrations DB (`DB > ENV`, zero rebuild to activate).
- Hardened `backend/src/services/payments/razorpay.ts`: 10-minute active `PENDING` attempt reuse on duplicate clicks, `MERCHANT_KEY_MISMATCH` fail-closed isolation (preserving secret rotation on same Key ID), atomic `updateMany` guard on `recordRazorpayCheckoutFailure`, `FAILED`/stale-`RECEIVED` webhook interruption recovery, official Razorpay `X-Refund-Idempotency` header (persisted `OrderRefund.idempotencyKey` UUID, deterministic identical JSON retry payload, `409 Conflict` handling — superseding incorrect `X-Razorpay-Idempotency`), and `refund.receipt` webhook reconciliation. Added actionable webhook exception banner in Admin `/settings/payments`.
- Verified `verify-phase10a-safety.ts` (`5/5 PASS`), `verify-phase10a-consolidated.ts` (`7/7 PASS`), and live Edge `verify-phase10a-checkout-browser.ts` (`6` screenshots `docs/previews/phase-10a-checkout-*.png`, `0` hydration/page errors). Updated `PHASE_10A_CONSOLIDATED_VERIFICATION.md`, `DEVELOPMENT_STATUS.md`, and `AGENT_HANDOVER.md`.

## Phase 10A Consolidated Completion — 2026-12-21

- Completed audit and missing original Phase 10A operational Razorpay stack: added `PaymentWebhookEvent` migration (`20261221001700_phase10a_razorpay_webhooks`, `17` migrations total), `shared/payments.ts`, `backend/src/services/payments/razorpay.ts` (server-authoritative order creation, signature + capture verification, failure/retry, webhook HMAC + durable idempotency + 24h previous-secret rotation grace window, refund execution pinned to `PaymentAttempt.integrationMode`), 7 backend routes (`/api/v1/webhooks/razorpay/{test,live}`, `/api/v1/orders/[orderReference]/payments/{razorpay,verify,failure}`, `/api/v1/admin/payments`, `/api/v1/admin/refunds/[id]/execute`), operational Admin `/settings/payments` (`PaymentsTransactionsView`), and website payment relay.
- Updated `backend/src/services/admin/integrations.ts` with `getRazorpayActiveMode` and 24-hour `webhook_secret_previous` retention on webhook secret rotation.
- Fixed refund execution state machine progression (`APPROVED → AWAITING_INITIATION → PROCESSING → COMPLETED`) in `executeRazorpayRefund` and React effect lint compliance in `payments-view.tsx`.
- Verified `verify-phase10a-consolidated.ts` (`7/7 PASS`), `verify-phase10a-integrations-services.ts` (`8/8 PASS`), `prisma validate`/`status`/`diff` (`0`), `catalogue:verify`, `typecheck`/`lint` across all 3 workspaces (`backend`, `admin`, `website`). Added [PHASE_10A_CONSOLIDATED_VERIFICATION.md](PHASE_10A_CONSOLIDATED_VERIFICATION.md).

## Phase 10A Supplementary — 2026-12-21

- Added centralised plug-and-play Admin Integrations (`Settings → Integrations`, `/settings/integrations`) superseding the env-only Razorpay credential limitation.
- Applied additive Prisma migration `20261221001600_admin_integrations` (`ServiceIntegration`, `IntegrationSecret`, `PaymentAttempt.integrationMode`, `PaymentAttempt.providerKeyIdHint`; `16` migrations total, zero schema diff).
- Extended `shared/admin.ts` with `integrations.read` and `integrations.manage` (`60` keys total) and extended `AdminAuditLog` redaction fragments in `backend/src/services/admin/audit.ts`.
- Created `shared/admin-integrations.ts`, `backend/src/security/integration-crypto.ts` (AES-256-GCM with unique 12-byte random nonces, `keyVersion: 1`, `INTEGRATION_ENCRYPTION_KEY_PREVIOUS` rotation fallback, production fail-closed), `backend/src/services/admin/integrations.ts` (deterministic `DB > ENV` precedence, fail-closed on decryption error, step-up TOTP MFA, blank secret preservation, one-time webhook secret rotation, non-destructive Razorpay API test, `assertPaymentAttemptModeMatch`), 4 backend routes under `/api/v1/admin/integrations/*`, same-origin `admin/src/app/api/integrations/[[...slug]]/route.ts`, `IntegrationsView`, and navigation link.
- Verified with `verify-phase10a-integrations-services.ts` (8/8 PASS), `typecheck` (backend/admin/website), `lint` (backend/admin), production `build` (backend/admin), live Edge `verify-phase10a-integrations-browser.ts` (`401` unauthenticated check, 8 widths `360–1920px`, 0 console/page errors, 3 screenshots in `docs/previews/phase-10a-integrations-*.png`), and `phase4e-baseline.ts`.
- Added [CENTRALISED_INTEGRATIONS.md](CENTRALISED_INTEGRATIONS.md) and updated `ADMIN_PERMISSIONS.md`, `DATABASE_ARCHITECTURE.md`, `DEVELOPMENT_STATUS.md`, and `AGENT_HANDOVER.md`.

## Phase 9B — 2026-12-20

- Recorded formal owner approval and closure of Phase 9A (including the redesigned Order Details overview step-by-step fulfilment workflow and Refunds side-panel focus fix).
- Applied additive Prisma migration `20261220001500_phase9b_customers_invoices_reports` (`BusinessCalendarSettings`, `BusinessHoliday`, `SupplierInvoiceSettings`, `DocumentSequence`, `TaxInvoice`, `TaxInvoiceItem`, `CreditNote`, `CreditNoteItem`, `InvoiceDocumentHistory`, `CustomerProfileNote`, and MySQL `CHECK` constraints; `15` migrations up to date, zero diff).
- Extended `shared/admin.ts` with 5 granular permissions (`customers.pii`, `customers.consent`, `invoices.read`, `invoices.issue`, `reports.export`; `58` keys total, synced to `SUPER_ADMIN` only).
- Added `shared/admin-phase9b.ts`, installed `pdf-lib` & `fflate` (`0` vulnerabilities), implemented `backend/src/services/admin/{business-calendar,customers,invoices,invoices-pdf,reports}.ts`, wired `computeRefundInitiationDeadline` into `order-refunds.ts`, added `/api/v1/admin/{customers,invoices,credit-notes,reports,settings/business-calendar,settings/invoicing}*`, protected guest download `/api/v1/orders/[orderReference]/invoice/pdf`, website relay, and admin relays.
- Built `/customers`, `/customers/[key]` (5 tabs), `/orders/invoices`, `/settings/invoicing`, `/settings/business-calendar`, `/reports` (6 report types with CSV/XLSX/PDF exports and formula-injection protection), and contextual invoice links inside `/orders/[id]`.
- Fixed `cancellations-view.tsx` restock checkbox spacing, updated `refunds-view.tsx` copy to accurately state permission-gated financial approvals, updated `order-preview-fixture.ts` cleanup for Phase 9B FKs, added `phase9b:preview-fixture` (`--` PowerShell arg forwarding in root `package.json`), and added `rvbrothers_phase9b_verify` allowlists.
- Completed fresh 15-migration isolated database replay (`rvbrothers_phase9b_verify`: `91` tables, `103` FKs, `84` uniques, `72` `CHECK`s, `208` non-PK indexes, `0` diff), verified `verify-phase9b-services.ts`, sample A4 PDFs, and `18` `docs/previews/phase-9b-*.png` screenshots.
- Completed final zero-fixture Phase 9 verification (2026-12-21): cleaned all temporary Phase 9A, 9B, and cart preview fixtures, re-ran `verify-phase7c-services.ts` (with `dashboard:preview-fixture -- seed`/`clean`) and `verify-phase5d-services.ts` (with `cart:preview-fixture -- seed`/`clean`) with `0` errors, confirmed normal Dashboard/Customer/Invoice/Report queries exclude fixtures, confirmed genuine DB baseline (`4` products `purchaseEnabled: false`, `78` WooCommerce approved reviews, `1` pending owner review, `3` enquiries, `2` genuine admin accounts, `issuanceEnabled: false`), and kept dev servers active on `3000`/`3001`/`3002`.
- Created `ADMIN_CUSTOMER_MANAGEMENT.md`, `ADMIN_CUSTOMER_API.md`, `INVOICE_LEGAL_READINESS.md`, `INVOICE_ARCHITECTURE.md`, `CREDIT_NOTE_ARCHITECTURE.md`, `ADMIN_REPORTS_ARCHITECTURE.md`, `REPORT_METRIC_DEFINITIONS.md`, `BUSINESS_DAY_CALENDAR.md`, `PHASE_9B_VERIFICATION.md`, and `PHASE_9_INTEGRATED_VERIFICATION.md`.

## Phase 9A — 2026-12-20

- Recorded formal owner approval and closure of Phase 8 and the approved Phase 9A order management designs.
- Applied additive Prisma migration `20261219001400_admin_order_management` (`Order` milestones, `OrderStatusHistory` actor/`customerFacing` fields, `CancellationRequest` `UNDER_REVIEW`/policy/reviewer/`refundId`, `OrderAddressCorrection`, `OrderShipment`, `OrderNote`, `ReturnCase*`, `OrderRefund*`, `NotificationEvent`, and 9 MySQL `CHECK` constraints; `14` migrations up to date).
- Extended `shared/admin.ts` with 3 granular permissions (`orders.customer_pii`, `orders.returns`, `orders.refund.approve`; `53` keys total, synced to `SUPER_ADMIN` only) and `shared/orders.ts` with optional customer-facing `shipments`/`timeline`.
- Added `shared/admin-orders.ts`, `backend/src/services/notifications/order-events.ts`, `backend/src/services/admin/{order-refunds,order-returns,orders}.ts`, REST endpoints under `/api/v1/admin/{orders,cancellations,returns,refunds}*`, and same-origin `admin/src/app/api/{orders,cancellations,returns,refunds}/[[...slug]]` relays.
- Built operational admin UI views across `/orders`, `/orders/[id]` (4 tabs: `Overview`, `Fulfilment`, `Activity`, `Requests`), `/orders/cancellations`, `/orders/returns`, and `/orders/refunds` plus dev-only `backend/scripts/order-preview-fixture.ts` (`order:preview-fixture`).
- Updated `dashboard.ts` to deduct only verified `COMPLETED` `OrderRefund` records (preserving `"Unavailable"` for legacy unitemized `PARTIALLY_REFUNDED` orders) and enable Phase 9A pending/quick action links; updated `OrderPreparationView` and `/track-order` on `website/` with manual courier tracking disclosures and session-protected access.
- Created `ADMIN_ORDER_MANAGEMENT.md`, `ADMIN_ORDER_API.md`, `ORDER_STATUS_LIFECYCLE.md`, `ORDER_FULFILMENT_ARCHITECTURE.md`, `CANCELLATION_AND_RETURN_MANAGEMENT.md`, `REFUND_ARCHITECTURE.md`, `REFUND_ACCOUNTING.md`, `ORDER_NOTIFICATION_ARCHITECTURE.md`, `PHASE_9A_VERIFICATION.md`, and `18` `docs/previews/phase-9a-*.png` screenshots; updated core architecture, inventory, dashboard, schema, permission, roadmap, status, readiness, and handover docs.

## Phase 8B — 2026-12-19

- Recorded formal owner approval and closure of Phase 8A, plus owner approval of the Phase 8B review moderation and coupon management designs.
- Applied additive Prisma migration `20261219001300_admin_reviews_coupons_management` (`ReviewModerationHistory` actor fields, `ReviewReply` audit timestamps + `ReviewReplyHistory`, `AdminPreviewSnapshot.revokedAt`, `Coupon.isDraft`/`archivedAt`/`perCustomerUsageLimit` + `CHECK` constraints, and `CouponRedemption` normalized customer email/mobile columns + indexes; `13` migrations up to date).
- Added `shared/admin-reviews.ts` & `shared/admin-coupons.ts`, implemented `backend/src/services/admin/{reviews,coupons}.ts` & `/api/v1/admin/{reviews,coupons}/*`, wired same-origin `admin/` relays (`/api/{reviews,coupons}/[[...slug]]`), and built operational UI modules at `/reviews` (`ReviewsManagementView`, `ReviewDetailPanel`) and `/coupons` (`CouponsManagementView`, `CouponEditorModal`, `CouponUsagePanel`).
- Updated public review responses (`public-response.ts`, `catalogue.ts`) to emit `verifiedPurchase: true` strictly when verified against genuine non-fixture paid orders (omitting the property when `false` to preserve strict public contracts) and rendered official `"Response from RV Brothers"` replies on `/shop/[slug]`.
- Extended `commercial/coupons.ts`, `quote.ts`, `checkout.ts`, and `orders.ts` with draft/archive checks, guest email/mobile `perCustomerUsageLimit` enforcement (including checkout contact-change revalidation), atomic row-locked `SELECT ... FOR UPDATE` concurrency safety, and `usedCount > 0` expiry release protection.
- Hardened preview/media security (`backend/src/services/storage/media-access.ts`, HMAC preview grants, `/shop/preview/[token]` revocation, `private, no-store` / `no-referrer` / `noindex` headers), fixed null-safe `.trim()` handling in `catalogue-products.ts` and `8s` SSR fetch timeout in `website/src/lib/api.ts`, enabled Dashboard `pending-reviews` / `low-stock-variants` / `qa-products` / `qa-reviews` deep links, completed fresh 13-migration isolated replay on `rvbrothers_phase8b_verify`, captured `16` `docs/previews/phase-8b-*.png` screenshots, and added `ADMIN_REVIEW_MANAGEMENT.md`, `ADMIN_COUPON_MANAGEMENT.md`, `ADMIN_REVIEW_API.md`, `ADMIN_COUPON_API.md`, `COUPON_REDEMPTION_LIFECYCLE.md`, `PHASE_8B_VERIFICATION.md`, and `PHASE_8_INTEGRATED_VERIFICATION.md`.

## Phase 8A — 2026-12-19

- Recorded formal owner approval and closure of Phase 7, plus revised two-part Phase 8 roadmap (`8A` Catalogue Management, `8B` Reviews, Coupons & Integrated Verification).
- Applied additive Prisma migration `20261219001200_admin_catalogue_management` (`BACKEND_MEDIA`, brand/category metadata, `Product.featuredOrder`, `ProductVariant.maxOrderQuantity`, `InventoryMovement` reason/notes/actor columns, `ProductSlugHistory`, `CatalogueAttribute`, `CatalogueAttributeValue`, `ProductMediaAsset`, and `AdminPreviewSnapshot`; `12` migrations up to date).
- Added `shared/admin-catalogue.ts`, extended `shared/rich-text.ts` & `website/src/components/shop/rich-text.tsx` (`<u>` underline & `/media/catalogue/` images), updated `backend/src/services/catalogue/{media,inventory,catalogue}.ts`, `backend/src/db/catalogue.ts` (featured ordering, category `displayOrder`, `maxOrderQuantity`), and wired permanent slug redirects (`308`) plus `/shop/preview/[token]` (`noindex`) on `website/`.
- Implemented backend storage abstraction (`backend/src/services/storage/media-storage.ts`), taxonomy/attribute/media/inventory/product admin services (`backend/src/services/admin/catalogue-*.ts`), REST endpoints `/api/v1/admin/catalogue/*`, `/api/v1/media/catalogue/[key]`, `/api/v1/products/preview/[token]`, and same-origin `admin/` relays.
- Built operational admin UI views across `/products`, `/products/new`, `/products/[productId]/edit` (sticky header + unsaved-change protection + 8 tabs including the three independent Short/Long/Supporting Content editors + `AdminSidePanel` variant configurator), `/products/categories`, `/products/brands`, `/products/attributes`, and `/products/inventory` (with movement ledger).
- Created `ADMIN_CATALOGUE_ARCHITECTURE.md`, `ADMIN_CATALOGUE_API.md`, `ADMIN_PRODUCT_EDITOR.md`, `PRODUCT_MEDIA_MANAGEMENT.md`, `INVENTORY_MANAGEMENT.md`, `PHASE_8A_VERIFICATION.md`, and `18` `docs/previews/phase-8a-*.png` screenshots; updated core architecture, schema, permission, roadmap, status, requirements, and handover docs.

## Combined Phases 7C & 7D — 2026-12-18

- Recorded owner approval of Phase 7B (closed) and authorization to combine Phases 7C and 7D.
- Added `shared/admin-dashboard.ts` (`Asia/Kolkata` reporting presets `today`, `yesterday`, `7d`, `30d`, `90d`, `this_month`, `custom`, prior-period comparison, and DTOs) and `backend/src/services/admin/dashboard.ts` (integer-paise Net Sales with Verified Payments / Refunds / Net Collected / Merchandise / GST / Shipping / Coupons, explicit unavailable/incomplete handling when `PARTIALLY_REFUNDED` orders exist, Total Orders, Unique Purchasing Customers strictly across verified paid purchases, Business Enquiries, daily/weekly/monthly Sales Series, Order Status Donut, current Pending Actions, Top-Selling Products, Inventory Alerts with active reservation awareness, Recent Orders/Enquiries privacy projection, strict per-section RBAC filtering, and server-side `NODE_ENV !== "production"` fixture isolation).
- Updated `backend/src/config/database.ts` (`allowPublicKeyRetrieval: true` on non-strict-SSL loopback MySQL) and isolated-DB allowlists in `backend/scripts/{catalogue-import,catalogue-verify,article-import}.ts` for `rvbrothers_phase7d_verify`.
- Completed isolated 11-migration replay on `rvbrothers_phase7d_verify` (`0` initial tables -> `11` migrations, `64` tables / `72` FKs / `61` uniques / `40` `CHECK`s / `134` non-PK indexes, `catalogue:import` x2 + `catalogue:verify`, `article:import` x2, `policy:seed` x2, RBAC + Phase 7A/7C service verification), updated Phase 7C/7D screenshots, and verified clean `rvbrothers` preservation.
- Exposed `GET /api/v1/admin/dashboard` and same-origin `GET /api/dashboard` relay (`Cache-Control: no-store`, cross-origin product thumbnail URL resolution), plus isolated dev-only `backend/scripts/dashboard-preview-fixture.ts` (`npm run dashboard:preview-fixture -- seed|clean`).
- Built operational `DashboardView`, SVG `SalesAnalyticsChart` (Revenue / Order Volume switcher), and SVG `OrderStatusDonutChart` in `admin/src/components/dashboard/`, wired SSR initial loading in `admin/src/app/(shell)/dashboard/page.tsx`, and added responsive KPI/chart styles in `admin/src/app/globals.css`.
- Created `ADMIN_DASHBOARD_ARCHITECTURE.md`, `DASHBOARD_METRIC_DEFINITIONS.md`, `ADMIN_ANALYTICS_API.md`, `PHASE_7C_VERIFICATION.md`, `PHASE_7D_INTEGRATED_VERIFICATION.md`, and `14` `docs/previews/phase-7c-*.png` & `phase-7d-*.png` screenshots; updated `ADMIN_DESIGN_SYSTEM.md`, `ADMIN_ARCHITECTURE.md`, `ADMIN_PERMISSIONS.md`, `ADMIN_SECURITY.md`, `DATABASE_ARCHITECTURE.md`, `BUSINESS_REQUIREMENTS.md`, `DEVELOPMENT_ROADMAP.md`, `DEVELOPMENT_STATUS.md`, `WEBSITE_PRODUCTION_READINESS.md`, and `AGENT_HANDOVER.md`.

## Phase 7B — 2026-12-18

- Recorded owner authorization to proceed beyond Phase 7A and approved Midnight Navy admin design.
- Fixed Windows PowerShell `--` argument forwarding for `npm run admin:provision -- --confirm-super-admin` across root `package.json` (`"admin:provision": "npm run admin:provision --workspace backend --"`) and `backend/scripts/admin-provision.ts` (`hasCliFlag`, root/backend `.env` loading) while preserving explicit unconfirmed refusal; verified zero React hydration warnings in a clean extension-free browser profile (confirming `data-scribe-recorder-ready` and `cz-shortcut-listen` came from browser extensions).
- Implemented shared `(shell)` authenticated App Router layout (`admin/src/app/(shell)/layout.tsx`, `admin/src/components/shell/admin-shell.tsx`), server-side `requireAdminShellSession` & `checkAdminRoutePermission` (`admin/src/lib/admin-auth-guard.ts`), cookie-persisted `240px`/`72px` collapsible Midnight Navy sidebar with thin scrollbar & accessible tooltips, focus-trapped mobile/tablet drawer, sticky white top bar with single responsive toggle, permission-masked breadcrumbs, and account menu (`My Account`, `Security & Audit`, `Sign Out`).
- Implemented single typed navigation catalogue (`admin/src/lib/navigation.ts`) mapping `WORKSPACE`, `COMMERCE`, `BUSINESS & WEBSITE`, and `SYSTEM` (`11` parent modules, `28` module/submodule foundation routes under `(shell)/` + `/account` migrated cleanly into `(shell)/account`) strictly reconciled to Phase 7A's `50`-key permission catalogue without adding unnecessary permissions or new DB migrations.
- Built reusable admin UI component library under `admin/src/components/ui/` (`layout.tsx`, `forms.tsx`, `actions.tsx`, `data-display.tsx`, `data-table.tsx`, `overlays.tsx`, `toast.tsx`, `index.ts`) and isolated dev-only showcase `/preview/components` (`admin/src/app/preview/components/page.tsx`, returning HTTP `404` unconditionally in production builds).
- Created `ADMIN_NAVIGATION_ARCHITECTURE.md`, `ADMIN_COMPONENT_LIBRARY.md`, `PHASE_7B_VERIFICATION.md`, and `12` `docs/previews/phase-7b-*.png` screenshots; updated `ADMIN_DESIGN_SYSTEM.md`, `ADMIN_ACCOUNT_SETUP.md`, `ADMIN_ARCHITECTURE.md`, `ADMIN_PERMISSIONS.md`, `DEVELOPMENT_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, `AGENT_HANDOVER.md`, and `README.md`.

## Phase 7A — 2026-12-18

- Recorded owner approval of Phase 6D (Phases 1–6 formally closed) and owner approval of the Midnight Navy admin design language.
- Activated dedicated `admin/` Next.js App Router workspace (port `3002`) with Midnight Navy tokens (`#102B3F`, `#294B60`, `#F4F6F9`), local `Inter` & `Plus Jakarta Sans` typography, RV Brothers brand logos/favicon, `noindex` layout metadata, and updated root `package.json` (`workspaces`, `dev`, `dev:admin`).
- Added `shared/admin.ts` (`50`-key RBAC permission catalogue, cookie/header constants, password-strength validator, email normalizer, DTOs) and applied additive Prisma migration `20261218001100_admin_auth_rbac_audit` (`AdminUser`, `AdminRole`, `AdminPermission`, `AdminRolePermission`, `AdminUserRole`, `AdminMfaCredential`, `AdminMfaRecoveryCode`, `AdminAuthChallenge`, `AdminSession`, `AdminActionToken`, `AdminAuditLog`, and non-negative failure-counter `CHECK` constraints).
- Implemented backend admin security, cryptography, audit, RBAC, and account/session services (`backend/src/security/admin-config.ts`, `admin-crypto.ts`, `admin-rate-limit.ts`, `backend/src/services/admin/{audit,permissions,auth,accounts}.ts`, `backend/src/http/admin.ts`) supporting `scrypt` password hashing, AES-256-GCM TOTP secrets, OTP step replay rejection (`OTP_REPLAYED`), 10 single-use recovery codes, HMAC-SHA256 sessions (`30`-min sliding idle / `12`-hr absolute lifetime), `SUPER_ADMIN` final-account protection, secret-redacting append-only audit logs, and `13` backend endpoints under `/api/v1/admin/*` (plus strict concurrent `P2002` idempotency in `getMfaEnrolmentSetup` and uniform non-leaking HTTP recovery responses).
- Added interactive owner Super Admin provisioning CLI (`backend/scripts/admin-provision.ts`, `npm run admin:provision -- --confirm-super-admin`) with hidden password input and zero auto-seeded default credentials.
- Built `admin/` same-origin relays (`admin/src/app/api/auth/*`, stripping raw challenge/session tokens into `HttpOnly` cookies), split-panel `AdminAuthShell`, `/login`, `/mfa/enrol`, `/mfa/verify`, `/forgot-password`, `/reset-password`, `/activate`, `/access-denied`, `/session-expired`, and minimal protected `/account` page.
- Created `ADMIN_ARCHITECTURE.md`, `ADMIN_AUTHENTICATION.md`, `ADMIN_PERMISSIONS.md`, `ADMIN_SECURITY.md`, `ADMIN_ACCOUNT_SETUP.md`, `ADMIN_DESIGN_SYSTEM.md`, `PHASE_7A_VERIFICATION.md`, and 7 `docs/previews/phase-7a-*.png` previews; updated shared specification, requirements, schema, roadmap, status, and handover docs.

## Phase 6D — 2026-12-18

- Recorded owner approval of Phase 6C and executed integrated Phase 6D website, SEO, accessibility, performance, eCommerce, policy, security, and database verification.
- Added `website/src/lib/seo.ts` (`getCanonicalOrigin()`, `isSitePubliclyIndexable()`), `website/src/app/robots.ts`, `website/src/app/sitemap.ts` (excluding cart, checkout, orders, API, admin, fixtures, drafts, and incomplete policies), `website/src/app/icon.png` (RV Brothers brand asset), and root `Organization`/`WebSite` JSON-LD + `metadataBase` in `website/src/app/layout.tsx`.
- Fixed `Product` JSON-LD in `website/src/app/(preview)/shop/[slug]/page.tsx` so `Offer`/`AggregateOffer` is emitted only when `product.purchasable === true`.
- Created `WEBSITE_SEO_ARCHITECTURE.md`, `ACCESSIBILITY_VERIFICATION.md`, `WEBSITE_PERFORMANCE_REPORT.md`, `WEBSITE_PRODUCTION_READINESS.md`, `PHASE_6D_INTEGRATED_VERIFICATION.md`, and 9 `docs/previews/phase-6d-*.png` screenshots; resolved `checkout-view.tsx` React hook-dependency warning (`0` lint warnings); completed fresh 10-migration replay, `catalogue:import` x2, `policy:seed` x2, and Phase 5/6 service verification on isolated `rvbrothers_phase6d_verify`; updated status, roadmap, requirements, schema, and handover docs.

## Phase 6C — 2026-12-18

- Recorded owner approval of Phase 6B and all 14 Phase 6C business policy configuration decisions.
- Added `shared/policies.ts` and applied additive Prisma migration `20261218001000_website_policy_architecture` (`WebsitePolicy`, `WebsitePolicyVersion`, `WebsitePolicyAuditLog`, `MarketingConsentRecord`, plus policy version & enquiry retention fields on `Enquiry`, `CheckoutDraft`, and `Order`).
- Implemented `backend/src/services/policies/policies.ts`, `backend/src/http/policies.ts`, `GET /api/v1/policies`, `GET /api/v1/policies/[slug]`, and idempotent `backend/scripts/policy-seed.ts` (`npm --workspace backend run policy:seed`).
- Integrated server-authoritative policy version tracking across enquiries, product reviews, checkout drafts (`409 POLICY_VERSION_CHANGED` detection), and order creation, plus separate unchecked-by-default optional marketing consent (`MarketingConsentRecord`).
- Extended `runExpiryAndPrivacyCleanup` (`backend/src/services/maintenance/cleanup.ts`) for 24-month closed business enquiry anonymization respecting `legalHold`.
- Replaced all 4 policy placeholders with database-driven `PolicyPageView` & `PolicyRichText` pages (`/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, `/return-refund-policy`), added third-party embed privacy notice in `ArticleVideoEmbed`, and updated `CheckoutView` & `OrderPreparationView`.
- Created `WEBSITE_POLICY_ARCHITECTURE.md`, `WEBSITE_POLICY_BUSINESS_REQUIREMENTS.md`, `PRIVACY_AND_DATA_RETENTION.md`, `LEGAL_READINESS_CHECKLIST.md`, `PHASE_6C_VERIFICATION.md`, and 9 `docs/previews/phase-6c-*.png` screenshots; updated shared handover, status, roadmap, spec, and schema docs.

## Phase 6B — 2026-12-18

- Recorded owner formal approval of Phase 6A and the approved contemporary corporate editorial design for Insights.
- Implemented `website/src/lib/articles.ts` (`insightsFunctionalityEnabled()`, server-only data fetchers) and `website/src/lib/article-utils.ts` (210 WPM reading time, UTC date formatting, URL helpers), plus `ENABLE_INSIGHTS_PREVIEW` in `website/.env.example`.
- Built `/insights` (`website/src/app/(preview)/insights/page.tsx`, `insights-listing.tsx`, `insights-controls.tsx`, `article-card.tsx`, `insights.css`) with Soft Stone editorial intro, 54%/46% Featured Insight spotlight (deduplicated from page 1), dynamic category pills, debounced URL-driven search, 3-column `ArticleCard` grid, pagination, and distinct empty/outage/invalid-page states.
- Built `/insights/[slug]` (`website/src/app/(preview)/insights/[slug]/page.tsx`, `article-detail-view.tsx`, `article-rich-text.tsx`, `article-video-embed.tsx`, `article-share-controls.tsx`, `article-detail.css`) with `ArticleSlugHistory` `permanentRedirect`, `BlogPosting` JSON-LD, XSS-safe React rich-text rendering, horizontal-scroll tables, click-to-load YouTube/Vimeo embeds, sharing controls, subordinate compact `ProductCard` related products, and Soft Stone `Related insights.`.
- Replaced static `homeArticles` in `InsightsShowcase` (`website/src/components/home/sections.tsx`, `home.css`) with `getHomepageArticles(3)` and updated `SiteHeader` active state for `/insights/*`.
- Created `docs/PHASE_6B_INSIGHTS_UI_VERIFICATION.md` and `docs/previews/phase-6b-*.png` (12 screenshots); updated design, architecture, status, roadmap, and handover docs.

## Phase 6A — 2026-12-18

- Recorded owner formal approval of Phase 5 (Phases 1–5 closed) and implemented Phase 6A — Insights and Article Architecture.
- Added `shared/article-rich-text.ts` (XSS-safe editorial HTML parser/sanitiser with allowlisted `youtube-nocookie.com` & `player.vimeo.com` `iframe` embeds) and `shared/articles.ts` (editorial summary, detail, category, filter, and validation contracts).
- Applied additive Prisma migration `20261218000900_insights_article_foundation` (`ArticleCategory`, `ArticleTag`, `ArticleAuthor`, `ArticleMedia`, `Article`, `ArticleTagAssignment`, `ArticleProductAssociation`, `ArticleRevision`, `ArticleSlugHistory`, `ArticleStatus`, `BusinessDivision`, `Product.articleAssociations`, and `CHECK` constraints on `displayOrder` and `homepagePriority`).
- Implemented backend editorial services (`backend/src/db/articles.ts`, `backend/src/validation/articles.ts`, `backend/src/services/articles/articles.ts`, `backend/src/http/articles.ts`) and 5 preview-gated (`ENABLE_INSIGHTS_PREVIEW=true` outside development) read-only routes: `GET /api/v1/articles`, `GET /api/v1/articles/featured`, `GET /api/v1/articles/homepage`, `GET /api/v1/articles/[slug]`, and `GET /api/v1/article-categories`.
- Added `backend/scripts/article-import.ts` (`article:import`, skips cleanly when `article-data.json` is absent) and `backend/scripts/article-preview-fixture.ts` (`article:preview-fixture`, blocked in production), updated `backend/.env.example` & `backend/package.json`, created `docs/INSIGHTS_ARCHITECTURE.md`, `docs/ARTICLE_API.md`, `docs/ARTICLE_CONTENT_MANAGEMENT.md`, and `docs/PHASE_6A_VERIFICATION.md`, and updated shared project docs.

## Phase 5E — 2026-12-18

- Recorded Phase 5D owner formal approval and executed integrated Phase 5E verification across cart, guest checkout, commercial calculations, order preparation, concurrency, privacy, security, and production isolation.
- Added idempotent maintenance cleanup service `runExpiryAndPrivacyCleanup` (`backend/src/services/maintenance/cleanup.ts`) and CLI script `maintenance:cleanup` (`backend/scripts/maintenance-cleanup.ts`) for scheduled expiry of overdue `PENDING_PAYMENT` reservations, coupon releases, and abandoned `CheckoutDraft` PII scrubbing; added `currency_mismatch` guard to `recordVerifiedOrderPayment`.
- Compacted sticky desktop Order Summary height in `website/src/components/checkout/checkout.css` & `checkout-view.tsx` (plain `Shipping` label, horizontal `Final payable total`, full fit on `1280×720` laptop viewports).
- Created `docs/PHASE_5E_INTEGRATED_VERIFICATION.md`, `docs/ECOMMERCE_PRODUCTION_READINESS.md`, and `docs/previews/phase-5e-*.png` (8 screenshots); completed fresh 8-migration replay, `catalogue:import` idempotency, and Phase 5E service tests on isolated `rvbrothers_phase5e_verify`; updated handover, status, roadmap, reservation, checkout, and changelog docs.

## Phase 5D — 2026-12-18

- Recorded Phase 5C owner approval and owner-confirmed commercial configuration rules (GST-inclusive product pricing, exclusively weight-based shipping slabs across combined shipment weight without destination/PIN/zone modifiers or free-shipping thresholds, Razorpay online-only payments, fixed & percentage coupons, payment-bound stock reservations, and admin-reviewed cancellation requests).
- Added `shared/orders.ts`, extended `shared/checkout.ts`, and applied additive Prisma migration `20261218000800_order_commercial_foundation` (`CheckoutDraft.appliedCouponCode`, `ShippingWeightSlab`, `Coupon`, `CouponProduct`, `CouponCategory`, `Order`, `OrderAddress`, `OrderItem`, `OrderStatusHistory`, `PaymentAttempt`, `InventoryReservation`, `CouponRedemption`, `CancellationRequest`).
- Implemented exact integer-paise/BigInt commercial calculation services (`backend/src/services/commercial/tax.ts`, `shipping.ts`, `coupons.ts`, `quote.ts`), active reservation availability helpers (`backend/src/db/inventory.ts`), `ReadCommitted` transaction concurrency protection (`backend/src/db/cart.ts`), order lifecycle & cancellation services (`backend/src/services/orders/orders.ts`), and backend routes (`/api/v1/checkout/coupon`, `/api/v1/orders`, `/api/v1/orders/[orderReference]`, `/api/v1/orders/[orderReference]/cancellation-requests`).
- Implemented same-origin website relays (`/api/checkout/coupon`, `/api/orders*` issuing `rvb_order_session` `HttpOnly` cookie), extended `CheckoutView` with interactive coupons, weight-based shipping display, GST split breakdown, and `"Prepare unpaid test order"`, and created `/checkout/orders/[orderReference]` (`OrderPreparationView`) with countdown timer, immutable snapshots, and guest cancellation request form.
- Extended `backend/scripts/cart-preview-fixture.ts` with isolated `isPreviewFixture = true` shipping slabs and coupons (`PREVIEW50`, `PREVIEW10`), created Phase 5D architecture/API/verification docs (`ORDER_ARCHITECTURE.md`, `COMMERCIAL_CALCULATIONS.md`, `SHIPPING_ARCHITECTURE.md`, `ORDER_API.md`, `INVENTORY_RESERVATIONS.md`, `PHASE_5D_VERIFICATION.md`) + 6 preview screenshots, and updated `.env.example` and shared project documentation.

## Phase 5C — 2026-12-18

- Recorded Phase 5B owner approval and owner approval of the revised premium single-page Guest Checkout design.
- Added `shared/checkout.ts` (36 canonical Indian States & UTs, `+91` mobile normalization, 6-digit PIN format check, Modulo-36 GSTIN check-digit validation, Unicode-safe name rules) and additive Prisma migration `20261218000700_guest_checkout_draft` (`CheckoutDraft` with 1-to-1 isolated `cartId` / `directPurchaseIntentId`, 24-hour TTL, and `CheckoutDraft_validated_subtotal_valid` `CHECK` constraint).
- Implemented backend checkout validation, session ownership, PII expiry scrubbing, `summaryRevision` price-change detection, and endpoints `GET /api/v1/checkout`, `PATCH /api/v1/checkout/details`, and `POST /api/v1/checkout/validate`, paired with same-origin website relays (`/api/checkout`, `/api/checkout/details`, `/api/checkout/validate`).
- Replaced the Phase 1 `/checkout` placeholder with the dedicated `(checkout)` App Router group (`website/src/app/(checkout)/layout.tsx`, `checkout/page.tsx`) and single-page `CheckoutView` (`website/src/components/checkout/checkout-view.tsx`, `checkout.css`), extracted shared `payment-trust-strip.css`, enabled `checkoutFunctionalityEnabled()` in development / explicit `ENABLE_CHECKOUT_PREVIEW`, and connected product detail **Buy Now** to `/checkout?source=buy-now`.
- Created `docs/CHECKOUT_ARCHITECTURE.md`, `docs/CHECKOUT_API.md`, `docs/PHASE_5C_CHECKOUT_VERIFICATION.md`, and `docs/previews/phase-5c-*.png` (9 screenshots), and updated `.env.example` files and shared project documentation.

## Phase 5B — 2026-12-17

- Recorded Phase 5A owner approval and owner approval of the revised premium editorial Shopping Cart and Cart Drawer visual direction.
- Implemented dedicated `/cart` Shopping Cart page (`website/src/app/(preview)/cart/page.tsx`, `cart-page-view.tsx`) and global right-side `CartDrawer` (`website/src/components/cart/cart-drawer.tsx`, `cart-ui-context.tsx`, `cart-parts.tsx`, `cart.css`) consuming the shared `CartProvider` / `useCart()` context.
- Extended `website/src/lib/cart-relay.ts` (`getInitialCart()` `{ cart, failed }`) and `website/src/components/cart/cart-context.tsx` (`status`, `stale`, `retry`, `404` re-sync) so backend outages render skeleton loading and a recoverable error state instead of a misleading empty cart.
- Connected `SiteHeader` cart icon (`website/src/components/site/header.tsx`, `website/src/app/globals.css`) to open `CartDrawer` globally, updated `ProductDetailView` (`website/src/components/shop/product-detail-view.tsx`) so confirmed `Add to Cart` persistence opens `CartDrawer` with a Soft Sage product-added banner while failed additions stay on the product page with inline error feedback, and made `.pdp-intro-media` (`website/src/components/shop/product-detail.css`) sticky (`top: 6.5rem`) on desktop within `.pdp-intro-grid`.
- Added opt-in local development preview fixture helper `backend/scripts/cart-preview-fixture.ts` (`npm run cart:preview-fixture -- <seed|clean>`, blocked in `NODE_ENV=production`), keeping all four genuine catalogue products purchase-disabled.
- Created `docs/PHASE_5B_CART_UI_VERIFICATION.md` and `docs/previews/phase-5b-*.png` (10 browser screenshots), and updated `docs/DESIGN_SYSTEM.md`, `docs/CART_ARCHITECTURE.md`, `docs/CART_API.md`, `docs/BUSINESS_REQUIREMENTS.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/DEVELOPMENT_ROADMAP.md`, and `docs/AGENT_HANDOVER.md`.

## Phase 5A — 2026-12-17

- Recorded Phase 4E / 4E.1 owner approval and inspected local MySQL (`rvbrothers_migration_verify` already removed by owner prior to Phase 5A).
- Added `shared/cart.ts`, Prisma models `Cart`, `CartItem`, `CartActionKey`, `DirectPurchaseIntent`, and additive migration `20261217000600_shopping_cart_foundation` with `CHECK` constraints (`CartItem_quantity_positive`, `CartItem_observed_price_valid`, `DirectPurchaseIntent_quantity_positive`, `DirectPurchaseIntent_observed_price_valid`).
- Implemented backend cart session token hashing, 30-day expiry, process-local rate limiting, payload/tamper validation, `SELECT ... FOR UPDATE` row/item locking, backend-authoritative `Decimal` subtotal & price-change calculations, `Buy Now` direct-purchase intent isolation, and `/api/v1/cart*` + `/api/v1/buy-now` route handlers.
- Implemented same-origin website relays (`/api/cart*`, `/api/buy-now`) issuing host-only `HttpOnly` cookies, SSR initial cart loading (`PreviewLayout`), `CartProvider` sequence-guarded client state, live `SiteHeader` cart count badge, and `ProductDetailView` Add to Cart feedback & disabled-until-Phase-5C Buy Now controls.
- Created `docs/CART_ARCHITECTURE.md`, `docs/CART_API.md`, `docs/previews/phase-5a-*.png`, and updated `.env.example` templates and project docs (`BUSINESS_REQUIREMENTS.md`, `PROJECT_SPECIFICATION.md`, `DATABASE_ARCHITECTURE.md`, `DEVELOPMENT_ROADMAP.md`, `DESIGN_SYSTEM.md`, `DEVELOPMENT_STATUS.md`, `AGENT_HANDOVER.md`).

## Phase 4E & 4E.1 — 2026-12-17

- Completed integrated catalogue verification, security/privacy review, SEO/structured-data checks, corporate regression, and 8-width responsive Edge browser verification (`docs/PHASE_4E_CATALOGUE_VERIFICATION.md`).
- Completed Phase 4E.1 fresh migration replay across all `5` tracked Prisma migrations against empty isolated MySQL database `rvbrothers_migration_verify`, verified zero schema diff (`prisma migrate diff --exit-code` = `0`) and all `7` `CHECK` constraints, ran fresh `catalogue:import` + idempotency + admin-edit preservation + `catalogue:verify` against `rvbrothers_migration_verify`, and confirmed working database `rvbrothers` (`4` products, `4` SKUs, `78` WooCommerce reviews, `1` owner pending review, `3` enquiries) remained completely intact.
- Hardened `backend/scripts/catalogue-import.ts` (`needsLegacyBackfill` preservation guard) and added double-keyed `CATALOGUE_VERIFY_ISOLATED_DB=rvbrothers_migration_verify` support to `catalogue-import.ts` and `catalogue-verify.ts` while retaining `/rvbrothers` as the strict default target, plus rollback-only supporting-content/multi-attribute assertions.
- Fixed `.skip-link` visibility inside sticky `<header>` in `website/src/app/globals.css` so Skip to Content stays visually hidden when scrolled or unfocused and appears on `:focus-visible`, verified in `docs/previews/phase-4e-skip-link-scrolled-fix.png`.
- Recorded Phase 4D owner approval, `0` `npm audit` vulnerabilities, default dev smoke test (`npm run dev`), owner cleanup SQL for `rvbrothers_migration_verify`, and Phase 5 readiness requirements across `docs/DEVELOPMENT_STATUS.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/DEVELOPMENT_ROADMAP.md`, and `docs/AGENT_HANDOVER.md`.

## Phase 4D — 2026-12-17

- Added public unauthenticated product review submission (`Write a Review` inline form) inside `website/src/components/shop/product-reviews.tsx` with new `website/src/components/shop/product-review-form.tsx` and explicit Cloudflare Turnstile wrapper `website/src/components/ui/captcha-widget.tsx`.
- Added shared review limits, rating labels, and policy version constants in `shared/reviews.ts`, plus website preview/CAPTCHA config helper `website/src/lib/review-preview.ts`.
- Extended `ProductReview` in `backend/prisma/schema.prisma` with `submissionKey`, `payloadHash`, `duplicateKey`, `privacyAcknowledgedAt`, and `privacyPolicyVersion` via additive migration `20261217000500_product_review_submissions`.
- Implemented Turnstile verification (`backend/src/security/captcha.ts`), process-local review rate limiting (`backend/src/security/review-rate-limit.ts`), submission validation (`backend/src/validation/review.ts`), atomic `PENDING` persistence + moderation history (`backend/src/db/reviews.ts`), and orchestration (`backend/src/services/catalogue/review-submission.ts`).
- Added `POST /api/v1/products/[slug]/reviews` and same-origin website relay `POST /api/products/[slug]/reviews` while preserving all approved-only `GET` endpoints and existing `78` migrated reviews.
- Updated `website/.env.example`, `backend/.env.example`, `backend/scripts/catalogue-verify.ts`, `docs/BUSINESS_REQUIREMENTS.md`, `docs/DESIGN_SYSTEM.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/PRODUCT_CATALOGUE_ARCHITECTURE.md`, `docs/CATALOGUE_API.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/AGENT_HANDOVER.md`, and created `docs/PRODUCT_REVIEW_SUBMISSION.md` plus `docs/previews/phase-4d-*.png`.

## Phase 4C.1 — 2026-12-17

- Added additive Prisma migration `20261217000400_product_supporting_content` (`ProductSupportingContent`), extended `GET /api/v1/products/[slug]` with optional `supportingContent`, and separated preparation/usage guidance out of `Product.description` idempotently.
- Refined `/shop/[slug]` UI to match the approved illustration: 47/53 two-column intro, vertical desktop / horizontal mobile thumbnails when multiple images exist, restrained green check-circle bullets, genuine sale savings pill, `Buy Now` / `Add to Cart` hierarchy, compact `PaymentTrustStrip`, modern underline tabs keeping mobile compact, adaptive two-column/single-column `Description`, grid `Additional Information`, redesigned `Reviews` with initials avatars, and compact horizontal `ProductCard` (`variant="compact"`) for `Related Products`.
- Documented Phase 8 three-part admin description requirements (`Short Description`, `Long Description`, and `Optional Supporting Content`), missing supporting/gallery owner photography, and migrated medical-claim testimonials requiring owner review.

## Phase 4C — 2026-12-16

- Established shared development-agent workflow (`docs/AGENT_WORKFLOW.md`, `docs/AGENT_HANDOVER.md`, and updated `AGENTS.md`).
- Added additive Prisma migration `20261216000300_product_short_description_items` for ordered short-description bullet points, plus `@shared/rich-text` allowlist HTML parsing/sanitisation and idempotent import support for structured bullets and long descriptions.
- Extended `GET /api/v1/products/[slug]` with `shortDescriptionItems`, sanitised `description`, ordered `attributes`, `maxOrderQuantity`, and full `ProductSummary` `related` products with deterministic fallback.
- Replaced temporary `/shop/[slug]` external redirects with database-driven product detail pages featuring an accessible image gallery & lightbox, structured short-description bullets, sanitised rich-text long descriptions, additional information, simple/variable SKU resolution, purchasing controls foundation, configuration-driven Razorpay `PaymentTrustStrip` with official brand SVGs, approved review summary/sorting/pagination via `/api/products/[slug]/reviews`, related products, dynamic SEO/JSON-LD, and validated `/contact?product=<slug>` support links.

## Revised Phase 4B — 2026-12-10

- Replaced Shop navigation with catalogue-powered Products links and added responsive header search.
- Connected the homepage and FMCG product grids to verified catalogue prices, photos and approved review aggregates.
- Deferred the dedicated Shop listing and added temporary redirects to the homepage product section and legacy product destinations.

## Phase 4A — 2026-12-10

- Added a tracked MySQL catalogue and review migration, an idempotent importer and rollback-only verification for variants, inventory rules and review moderation.
- Imported four original products, three brands, one category and 78 published reviews with reconciled source IDs.
- Added five preview-gated, versioned read-only catalogue routes and documented their behavior and source limitations.

## Phase 3D — 2026-12-10

- Added the Contact page with verified contact details, contextual category preselection, and accessible feedback backed by real enquiry storage.
- Applied the initial MySQL enquiry migration covering enquiries, status history and internal notes.
- Added the same-origin website relay and backend submission endpoint with validation, request limits, duplicate protection and a honeypot. Added deferred notification interfaces and kept Contact preview-only.

## Phase 3C — 2026-12-10

- Replaced the three individual business placeholders with dedicated industrial, educational toys, and FMCG pages. Added page-specific SEO, breadcrumbs, contextual Contact links and navigation between the business verticals.
- Kept industrial and toys enquiry-led. The FMCG page reuses the approved product cards, product data and listing destinations.
- Documented the two illustrative photo sources and retained the staging safeguards.

## Phase 3B — 2026-12-10

- Replaced the Businesses overview placeholder with an editorial introduction, three alternating business showcases, shared commitments and a contact CTA.
- Reused the original business photographs and added route metadata. Linked to the existing three business previews, Shop and Contact.
- Verified eight viewport widths, keyboard navigation, and production preview safeguards. Captured desktop, mobile, and showcase screenshots.

## Phase 3A — 2026-12-10

- Replaced the About Us placeholder with the corporate page, including the timeline, original leadership portraits, philosophy, achievements and closing navigation.
- Added About metadata and documented the conflicting founding dates and credentials requiring verification.
- Verified both production builds and the Phase 2C.1 product cards. Captured desktop, mobile, leadership and timeline screenshots.

## Phase 2C.1 — 2026-12-10

- Rebuilt the homepage product showcase with reusable white cards, consistent image framing, aligned prices, linked product names and images, and Midnight Blue View Product actions.
- Verified the layout across eight viewport widths and added updated desktop and mobile product showcase previews.

## Phase 2C — 2026-12-10

- Brightened the existing hero, rebuilt Our Businesses as linked editorial photo panels, and aligned the product catalogue imagery, details, and actions.
- Replaced the homepage leadership portrait with labelled illustrative photography. Refined commitment columns, client logo spacing, and article presentation, and added a panoramic enquiry image.

## Phase 2B — 2026-12-10

- Implemented all eight homepage sections with reusable section components and structured content. Reused the approved header and footer.
- Added licensed Munnar photography and optimised original Insights artwork. Reused original business imagery, product packaging, a leadership portrait, and client marks.
- Added homepage metadata and retained guarded preview access. Verified the homepage at eight widths and captured desktop, mobile, and first-viewport previews.

## Phase 2A — 2026-12-10

- Refined logo sizing, Track Order, cart badge placement, and footer typography. Simplified the mobile drawer and added a collapsed-by-default business submenu while retaining the overview link.
- Verified the refinements across seven widths and keyboard navigation paths, and captured updated header and drawer previews.
- Added original site artwork and a source inventory for company, leadership, catalogue, articles, contacts and policies.
- Implemented semantic Tailwind tokens, local Inter and Plus Jakarta Sans fonts, and the initial layout, action and form components.
- Added the sticky corporate header, desktop business disclosure, mobile navigation drawer, cart access and verified footer contact links.
- Replaced the technical landing page with 16 guarded route previews and moved the website-side backend check to a development-only endpoint.
- Captured desktop, mobile and drawer previews and verified navigation and layout across six viewport widths.
- Verified lint, types, builds, and the production safeguard for both HTML and React Server Component responses.

## Phase 1 — 2026-12-10

- Added independent website and backend Next.js workspaces and reserved the admin directory.
- Added a temporary website page, server-side API client, and application and development database health routes.
- Configured Prisma for MySQL with an empty schema and a reusable server-side client.
- Added environment templates, workspace scripts, repository guidance, and phase documentation.
- Verified local development and production HTTP behavior, lint, TypeScript, builds, and Prisma validation and client generation.
- Confirmed authenticated MySQL access to `rvbrothers`, HTTP 200 from both development health endpoints, and website-to-backend connectivity.
- Removed the MariaDB-only session query timeout from the MySQL adapter. Prisma Migrate reported an unmanaged database and no migration files for the empty schema.
- Pinned a patched version of the Prisma CLI's transitive Effect dependency for [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw).
