# Database architecture

MySQL is the project database. The backend owns `prisma.config.ts`, `prisma/schema.prisma`, and the tracked `prisma/migrations/` history. The schema declares the MySQL provider and client generator. Phase 1 started with zero business models and migrations.

The backend reads `DATABASE_URL` on the server. Its lazy Prisma client uses the MySQL-compatible Prisma driver adapter and reuses a single client across development reloads. The development-only database health route uses a table-free `SELECT 1` probe. API responses use an `ok` flag and either `data` or a public `error`.

Phase 1 live verification confirmed the authenticated session selected `rvbrothers` using `SELECT DATABASE()`. The development health endpoint returned HTTP 200 after executing its probe through Prisma Client. The adapter retains connection and pool acquisition timeouts. The driver's MariaDB-specific session query timeout was removed to allow MySQL connections.

In Phase 1, `npm run prisma:status` reached the database and reported no migration files and an unmanaged database (exit code 1).

## Phase 3D enquiry schema

- `Enquiry` stores an internal ID, unique server-generated reference, name, optional organisation, email, normalised mobile number, category, subject, message, status, acknowledgement timestamp, allowlisted source path and created/updated timestamps. It stores no user IP. References have the form `RVB-YYYYMMDD-<random hex>` with a UTC date and a unique index.
- Categories map to the six options in the form. Statuses are New, In Progress, Awaiting Response, Resolved, Closed and Spam. Prisma and the MySQL schema default to New. Indexes support status and category queues ordered by creation time.
- `EnquiryStatusHistory` and `EnquiryNote` are internal tables with restricted-delete foreign keys and chronological indexes. Creation records the initial New status in the same Prisma write. Note authorship and further status operations belong to the authenticated administration phase.
- A unique submission key makes exact retries idempotent. A unique time-bucket fingerprint rejects separately keyed copies of the same normalised enquiry within the same 10-minute bucket, including concurrent requests. Identical submissions on opposite sides of a bucket boundary can be accepted. The stable payload hash checks that a retry with an existing key has the same content.

## Migration

`20261210000100_initial_enquiries` was generated from the empty schema with Prisma Migrate diff, reviewed for additive SQL, and applied to the configured local `rvbrothers` database with `npm run prisma:deploy`. It creates the three enquiry tables, indexes and foreign keys. This deploy workflow uses the tracked migration and requires no shadow database. Prisma validation, client generation and migration status passed. The runtime account needs enquiry read and insert access. Run migration deployment using a suitably privileged database account.

Generate the client when the schema changes. Generated output is ignored. Check the target and review migration SQL before deployment. Use a separate, disposable MySQL shadow database if a future Prisma development workflow calls for one.

## Phase 4A catalogue and reviews

The additive migration `20261210000200_product_catalogue` introduced 17 tables for products, SKU options, taxonomy, media, pricing, inventory, SEO and reviews. The local schema matches Prisma and both migrations are applied. A MySQL compatibility error on a check using cascading foreign-key columns was repaired in place by removing that unsupported check from the migration, applying the remaining rating constraint, comparing the database against the Prisma schema and recording the migration as applied. The enquiry snapshot matched before and after, with 3 enquiries, 0 notes and 3 history rows.

## Phase 4C & Phase 4C.1 product descriptions

The additive migration `20261216000300_product_short_description_items` adds `ProductShortDescriptionItem` (`id`, `productId`, `content`, `position`, `createdAt`, `updatedAt`, indexed on `[productId, position]`, `onDelete: Restrict`) so short-description bullet points are stored as an independent, ordered structured list suitable for future Phase 8 administration without manual HTML or bullet symbols.

The additive migration `20261217000400_product_supporting_content` adds `ProductSupportingContent` (`productId` PK/FK, `enabled`, optional `imageId` referencing `ProductImage`, optional `imageSource`/`imageKey`/`imageAlt`, optional `heading`, optional `description`, `createdAt`, `updatedAt`, `onDelete: Restrict`) for optional right-column description content.

`Product.description` (`TEXT`) stores the separate sanitised rich-text long description, while `Product.sourceDescription` preserves the original imported WooCommerce text unmodified and `Product.shortDescription` retains the single-line summary for compact cards and search compatibility. Existing imported products were populated idempotently via `npm run catalogue:import` (updating `supportingContent` and separating preparation/usage text out of `description` only when `supportingContent` did not yet exist), leaving all 4 products, 78 approved reviews, and 3 enquiries intact.

## Phase 4D public review submission schema

The additive migration `20261217000500_product_review_submissions` alters `ProductReview` to add nullable `submissionKey` (`CHAR(36)`, unique), `payloadHash` (`CHAR(64)`), `duplicateKey` (`CHAR(64)`, unique), `privacyAcknowledgedAt` (`DATETIME(3)`), and `privacyPolicyVersion` (`VARCHAR(40)`). Legacy WooCommerce reviews retain `NULL` for these fields (allowed by MySQL unique indexes), while new `WEBSITE` submissions persist atomically with `status = PENDING` and an initial `ReviewModerationHistory` entry.

## Phase 4E.1 fresh migration replay verification

All five tracked migrations (`20261210000100_initial_enquiries` through `20261217000500_product_review_submissions`) were replayed cleanly in chronological order against the empty owner-provisioned temporary database `rvbrothers_migration_verify` (`prisma migrate deploy`, `prisma migrate status`, `prisma migrate diff --exit-code` = `0`, `23` tables, `26` foreign keys, `24` unique constraints, `47` non-primary indexes, all `7` MySQL `CHECK` constraints verified active). `backend/scripts/catalogue-import.ts` and `backend/scripts/catalogue-verify.ts` support process-scoped `DATABASE_URL` targeting `rvbrothers_migration_verify` only when `CATALOGUE_VERIFY_ISOLATED_DB="rvbrothers_migration_verify"` is also set, keeping `rvbrothers` strictly enforced by default. Working database `rvbrothers` remained untouched throughout (`4` products, `4` SKUs, `78` `WOOCOMMERCE` reviews, `1` `WEBSITE` `PENDING` review, `3` enquiries).

## Phase 5A shopping cart schema

The additive migration `20261217000600_shopping_cart_foundation` adds `Cart`, `CartItem`, `CartActionKey`, and `DirectPurchaseIntent` with `CartStatus` (`ACTIVE`, `EXPIRED`, `CONVERTED`, `ABANDONED`) and `DirectPurchaseStatus` (`ACTIVE`, `EXPIRED`, `CONVERTED`, `CANCELLED`). `Cart` stores a unique SHA-256 `sessionTokenHash` and configurable expiry (`expiresAt`); `CartItem` enforces unique `[cartId, variantId]`, positive integer quantity (`CHECK quantity >= 1`), non-authoritative `observedUnitPrice` snapshots (`CHECK observedUnitPrice IS NULL OR > 0`), and `ON DELETE RESTRICT` integrity; `CartActionKey` provides atomic idempotency keys per cart; and `DirectPurchaseIntent` stores isolated single-SKU Buy Now state (`tokenHash`, optional `actionKey`).

## Phase 5C guest checkout draft schema

The additive migration `20261218000700_guest_checkout_draft` adds `CheckoutDraft` with `CheckoutSource` (`CART`, `BUY_NOW`) and `CheckoutDraftStatus` (`ACTIVE`, `VALIDATED`, `EXPIRED`, `CONVERTED`). Each draft links 1-to-1 via nullable `@unique` foreign keys to either `Cart` (`cartId`, `ON DELETE RESTRICT`) or `DirectPurchaseIntent` (`directPurchaseIntentId`, `ON DELETE RESTRICT`) so regular cart and Buy Now checkout drafts remain isolated. It stores optional contact, Indian delivery address, `billingSameAsDelivery` + separate billing address, optional business GST (`businessLegalName`, `gstin`), policy acknowledgement timestamps/versions, `validatedSubtotal` (`CHECK validatedSubtotal IS NULL OR > 0`), `validationKey`, and a 24-hour `expiresAt` (`CHECKOUT_DRAFT_TTL_HOURS`, with automatic PII scrubbing to `NULL` upon expiry). Zero `Order` or `InventoryMovement` records are created during Phase 5C.

## Phase 5D commercial, order & reservation schema

The additive migration `20261218000800_order_commercial_foundation` adds `CheckoutDraft.appliedCouponCode` plus `ShippingWeightSlab`, `Coupon`, `CouponProduct`, `CouponCategory`, `Order`, `OrderAddress`, `OrderItem`, `OrderStatusHistory`, `PaymentAttempt`, `InventoryReservation`, `CouponRedemption`, and `CancellationRequest` (alongside enums `CouponDiscountType`, `CouponRedemptionStatus`, `OrderStatus`, `PaymentStatus`, `PaymentGateway`, `OrderAddressType`, `TaxSupplyType`, `InventoryReservationStatus`, `CancellationRequestStatus`). All order-linked financial totals (`productSubtotalInr`, `shippingChargeInr`, `taxableAmount`, GST components, `finalPayableAmountInr`) store authoritative `DECIMAL(12, 2)` snapshots, order foreign keys enforce `ON DELETE RESTRICT`, `InventoryReservation` tracks payment-window stock holds independently of `ProductVariant.stockQuantity`, and `withCartTx` runs under `Prisma.TransactionIsolationLevel.ReadCommitted` with deterministic `SELECT ... FOR UPDATE` row locks. See [Order architecture](ORDER_ARCHITECTURE.md), [Commercial calculations](COMMERCIAL_CALCULATIONS.md), [Shipping architecture](SHIPPING_ARCHITECTURE.md), [Inventory reservations](INVENTORY_RESERVATIONS.md), [Cart architecture](CART_ARCHITECTURE.md), [Checkout architecture](CHECKOUT_ARCHITECTURE.md), [Product catalogue architecture](PRODUCT_CATALOGUE_ARCHITECTURE.md), and [review reconciliation](PRODUCT_REVIEW_MIGRATION.md).

## Phase 6A Insights & article schema

The additive migration `20261218000900_insights_article_foundation` adds `ArticleCategory`, `ArticleTag`, `ArticleAuthor`, `ArticleMedia`, `Article`, `ArticleTagAssignment`, `ArticleProductAssociation`, `ArticleRevision`, and `ArticleSlugHistory`, enums `ArticleStatus` (`DRAFT`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`) and `BusinessDivision` (`INDUSTRIAL_FASTENERS`, `EDUCATIONAL_TOYS`, `FMCG_HEALTH`), `Product.articleAssociations`, and `CHECK` constraints (`ArticleCategory_displayOrder_nonneg`, `Article_homepagePriority_nonneg`). See [Insights architecture](INSIGHTS_ARCHITECTURE.md).

## Phase 6C website policy & marketing consent schema

The additive migration `20261218001000_website_policy_architecture` adds `WebsitePolicy`, `WebsitePolicyVersion` (`CHECK (versionNumber >= 1)`, unique `[policyId, versionNumber]`), `WebsitePolicyAuditLog`, and `MarketingConsentRecord`, plus enums `PolicyType`, `PolicyVersionStatus`, `PolicyAuditAction`, and `MarketingConsentSource`. It also extends `Enquiry` (`privacyPolicyVersion`, `resolvedAt`, `anonymizedAt`, `legalHold`), `CheckoutDraft` (`shippingPolicyVersion`, `returnRefundPolicyVersion`, `marketingConsentOptIn`, `marketingConsentVersion`, `marketingConsentAt`), and `Order` (`shippingPolicyVersion`, `returnRefundPolicyVersion`). See [Website policy architecture](WEBSITE_POLICY_ARCHITECTURE.md).

## Phase 6D database integrity & fresh replay status

`rvbrothers` holds all 10 applied migrations (`prisma migrate status` and `prisma migrate diff` report zero differences), with genuine baseline records intact (`4` products, `4` SKUs, `78` WooCommerce approved reviews, `1` owner pending review, `3` enquiries). Fresh 10-migration replay against isolated empty `rvbrothers_phase6d_verify` passed cleanly (`53` tables, `62` FKs, `53` uniques, `38` `CHECK` constraints, `116` non-PK indexes, `0` schema diff, fresh `catalogue:import` x2 idempotency, `article:import`, `policy:seed` x2 idempotency, and all Phase 5/6 service suites). Temporary schema `rvbrothers_phase6d_verify` awaits owner `REVOKE` + `DROP DATABASE`; see [Phase 6D integrated verification](PHASE_6D_INTEGRATED_VERIFICATION.md).

## Phase 7A admin authentication, RBAC & audit schema

The additive migration `20261218001100_admin_auth_rbac_audit` introduces `AdminUser`, `AdminRole`, `AdminPermission`, `AdminRolePermission`, `AdminUserRole`, `AdminMfaCredential`, `AdminMfaRecoveryCode`, `AdminAuthChallenge`, `AdminSession`, `AdminActionToken`, and `AdminAuditLog` alongside enums `AdminAccountStatus`, `AdminAuthChallengePurpose`, `AdminActionTokenPurpose`, and `AdminAuditOutcome`, plus non-negative failure-counter `CHECK` constraints (`AdminUser_failed_login_nonneg`, `AdminMfaCredential_failed_mfa_nonneg`). Password hashes (`scrypt$v1$`), AES-256-GCM MFA ciphertext/IV/tag, and HMAC-SHA256 hashed tokens/recovery codes remain strictly in MySQL without exposing plaintext credentials. `rvbrothers` held all `11` applied migrations prior to Phase 8A, and `rvbrothers_phase7d_verify` completed fresh 11-migration replay verification in Phase 7D; see [Phase 7D integrated verification](PHASE_7D_INTEGRATED_VERIFICATION.md).

## Phase 8A admin catalogue management schema

The additive migration `20261219001200_admin_catalogue_management` extends `CatalogueMediaSource` (`BACKEND_MEDIA`), adds optional `Brand` (`description`, `logoSource`, `logoKey`, `logoAlt`), `Category` (`description`, `displayOrder`, `CHECK displayOrder >= 0`), `Product` (`featuredOrder`, `CHECK featuredOrder >= 0`), `ProductVariant` (`maxOrderQuantity`, `CHECK maxOrderQuantity IS NULL OR >= 1`), and `InventoryMovement` (`reason`, `notes`, `actorAdminId`, `actorEmail`, indexed on `createdAt`), and introduces `ProductSlugHistory`, `CatalogueAttribute`, `CatalogueAttributeValue`, `ProductMediaAsset` (`CHECK sizeBytes > 0`, unique `sha256` & `storageKey`), and `AdminPreviewSnapshot`. See [Admin catalogue architecture](ADMIN_CATALOGUE_ARCHITECTURE.md).

## Phase 8B review moderation, coupon management & preview hardening schema

The additive migration `20261219001300_admin_reviews_coupons_management` adds `actorAdminId` & `actorEmail` (indexed) on `ReviewModerationHistory`; adds `updatedAt`, `publishedAt`, `unpublishedAt`, `createdByAdminId`, `createdByEmail`, `updatedByAdminId`, `updatedByEmail`, and immutable `ReviewReplyHistory` snapshots (`AUTHORED`, `EDITED`, `PUBLISHED`, `UNPUBLISHED`) on `ReviewReply`; adds `revokedAt` (indexed) on `AdminPreviewSnapshot`; and extends `Coupon` (`isDraft`, `archivedAt`, `perCustomerUsageLimit`, plus `CHECK` constraints `Coupon_discountValue_positive`, `Coupon_maxDiscountInr_positive`, `Coupon_minPurchaseInr_nonneg`, `Coupon_usageLimit_positive`, `Coupon_perCustomerUsageLimit_positive`, `Coupon_usedCount_nonneg`) alongside normalized per-customer identity tracking columns (`customerEmailNormalized`, `customerMobileNormalized`, indexed) on `CouponRedemption`. See [Admin review management](ADMIN_REVIEW_MANAGEMENT.md), [Admin coupon management](ADMIN_COUPON_MANAGEMENT.md), and [Phase 8 integrated verification](PHASE_8_INTEGRATED_VERIFICATION.md).

## Phase 9A complete order management schema

The additive migration `20261219001400_admin_order_management` adds `packedAt`, `shippedAt`, and `deliveredAt` on `Order`; `actorAdminId`, `actorEmail`, and `customerFacing` on `OrderStatusHistory`; `UNDER_REVIEW`, `scope`, `policyVersion`, `reviewedByAdminId`, `reviewedByEmail`, and `refundId` on `CancellationRequest`; and introduces `OrderAddressCorrection`, `OrderShipment`, `OrderNote`, `ReturnCase`, `ReturnCaseItem` (`CHECK quantity >= 1`, `CHECK restockedQuantity >= 0 AND restockedQuantity <= quantity`), `ReturnCaseEvent`, `ReturnCaseEvidence` (`CHECK sizeBytes > 0`), `OrderRefund` (`CHECK requestedAmountInr > 0`, `approvedAmountInr > 0`, `confirmedRefundedAmountInr >= 0`), `OrderRefundItem` (`CHECK quantity >= 1`, `allocatedAmountInr >= 0`), `OrderRefundStatusHistory`, and `NotificationEvent` (`CHECK attempts >= 0`). `rvbrothers` holds all `14` applied migrations (`prisma migrate status` up to date, `prisma migrate diff` = `0`). See [Admin order management](ADMIN_ORDER_MANAGEMENT.md) and [Refund architecture](REFUND_ARCHITECTURE.md).

## Phase 10A supplementary — centralised admin integrations schema

The additive migration `20261221001600_admin_integrations` adds `integrationMode IntegrationMode?` and `providerKeyIdHint String? @db.VarChar(32)` on `PaymentAttempt` (so outstanding payments/refunds stay strictly pinned to the Razorpay environment they were initiated in), introduces enums `IntegrationProvider` (`RAZORPAY`, `SMTP`, `CLOUDFLARE_TURNSTILE`, `GOOGLE_ANALYTICS`) and `IntegrationMode` (`TEST`, `LIVE`), and adds `ServiceIntegration` (provider configuration, non-secret `configJson`, verification timestamps/status/messages) and `IntegrationSecret` (AES-256-GCM encrypted `ciphertext`, unique 12-byte `iv`, `authTag`, `keyVersion`, `maskedHint`, unique `[integrationId, environment, secretKey]`). `rvbrothers` holds all `16` applied migrations (`prisma migrate status` up to date, `prisma migrate diff` = `0`). See [Centralised integrations](CENTRALISED_INTEGRATIONS.md).

## Phase 11A — Website CMS schema (`20261221001900_phase11a_website_cms`)

The additive migration `20261221001900_phase11a_website_cms` introduces:
- `enum MediaAssetScope { CATALOGUE WEBSITE }`, plus `scope` (default `CATALOGUE`), `caption`, and `@@index([scope, isArchived])` on `ProductMediaAsset`.
- `enum CmsVersionStatus { DRAFT PUBLISHED ARCHIVED }`.
- `CmsPage` (`slug` unique, `title`, `draftVersion`, `publishedVersion`, editor metadata).
- `CmsPageSection` (`@@unique([pageId, sectionKey])`, `label`, `displayOrder`, `isVisible`, `draftJson`, `publishedJson`).
- `CmsPageVersion` (`@@unique([pageId, version])`, immutable `snapshotJson`, `status`, `note`, `publishedAt`).
- `CmsPreviewToken` (`tokenHash` unique SHA-256 hash, `expiresAt`, `revokedAt`).

`rvbrothers` holds all `19` tracked migrations (`prisma migrate status` up to date, `prisma migrate diff --exit-code` = `0`). See [Website CMS architecture](WEBSITE_CMS_ARCHITECTURE.md).

## Phase 11B — Website Settings, SEO & Redirects schema (`20261222002000_phase11b_settings_seo_consent`)

The additive, MariaDB-compatible migration `20261222002000_phase11b_settings_seo_consent` adds:
- `WebsiteSettings` (`key = "default"` singleton): public website identity, contact info, branding logo/favicon/OG URLs, `headerNavJson`, `footerConfigJson`, global SEO defaults, `gscVerificationToken`, `robotsExtraDisallowJson`, and cookie consent banner settings (`cookiePolicyVersion`, `cookieExpiryDays`).
- `SeoPageMetadata` (`pageKey` unique): per-page SEO title, meta description, canonical override, Open Graph overrides, `noIndex`, and sitemap priority/changefreq (product/article SEO remain in `ProductSeo` and `Article`).
- `UrlRedirect` (`sourcePath` unique): safe permanent redirects (`301`/`308`) with loop/chain/conflict prevention.
- Reuses existing `ServiceIntegration` (`provider = "GOOGLE_ANALYTICS"`) for optional consent-gated GA4 configuration (`configJson`).

`rvbrothers` holds all `20` tracked migrations (`prisma migrate status` up to date, `prisma migrate diff --exit-code` = `0`). See [Website settings architecture](WEBSITE_SETTINGS_ARCHITECTURE.md).
