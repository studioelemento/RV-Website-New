# Website Policy Architecture

## Overview

Phase 6C implements a database-driven, versioned website policy and consent architecture for RV Brothers Business Consortium:
- **Shared contracts**: `shared/policies.ts` (`PolicyType`, `PolicyVersionStatus`, `MarketingConsentSource`, `PublicPolicyDocument`, `CheckoutPolicyVersions`, `extractPolicyHeadings` with HTML-entity decoding).
- **Database models**: `backend/prisma/schema.prisma` & migration `20261218001000_website_policy_architecture` (`WebsitePolicy`, `WebsitePolicyVersion`, `WebsitePolicyAuditLog`, `MarketingConsentRecord`, plus policy-version & retention fields on `Enquiry`, `CheckoutDraft`, `Order`).
- **Backend services & read-only API**: `backend/src/services/policies/policies.ts`, `backend/src/http/policies.ts`, `GET /api/v1/policies`, `GET /api/v1/policies/[slug]`.
- **Idempotent draft seed**: `backend/scripts/policy-seed.ts` (`npm --workspace backend run policy:seed`).
- **Premium website pages**: `website/src/lib/policies.ts`, `website/src/components/policies/` (`PolicyPageView`, `PolicyRichText`, `renderPolicyRoute`), and routes `/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, `/return-refund-policy`.

## Versioning, Immutability & Effective-Date Resolution

- `WebsitePolicy` holds one record per `PolicyType` (`PRIVACY_POLICY`, `TERMS_AND_CONDITIONS`, `SHIPPING_POLICY`, `RETURN_REFUND_POLICY`) and unique `slug`.
- `WebsitePolicyVersion` enforces `@@unique([policyId, versionNumber])` and `CHECK (versionNumber >= 1)`.
- `resolveEffectivePolicyByType` selects the latest `PUBLISHED` version where `effectiveAt IS NULL OR effectiveAt <= now` (`effectiveAt DESC, versionNumber DESC`). In `NODE_ENV=production`, `isCompleteLegalText === true` is strictly required; incomplete legal drafts can never become effective in production.
- `publishPolicyVersion` and `restorePolicyVersionAsDraft` run inside Prisma transactions (`WebsitePolicyAuditLog` records `CREATED`, `DRAFT_UPDATED`, `PUBLISHED`, `ARCHIVED`, `RESTORED_AS_DRAFT`). Published versions are immutable; restoring a historical version creates a new `DRAFT` version (`versionNumber + 1`).
- `policy:seed` seeds initial `v1.0-draft` (`isCompleteLegalText: false`, `ownerEdited: false`) drafts and never overwrites `PUBLISHED` or `ownerEdited = true` records.

## Acknowledgement & Consent Integration

- **Enquiries (`POST /api/v1/enquiries`)** & **Product Reviews (`POST /api/v1/products/[slug]/reviews`)**: resolve `PRIVACY_POLICY` version server-side and record `privacyPolicyVersion` + `privacyAcknowledgedAt` without fabricating legacy records.
- **Guest Checkout (`GET/PATCH/POST /api/v1/checkout*`) & Order Creation (`POST /api/v1/orders`)**: resolve all 4 policy versions (`termsVersion`, `privacyPolicyVersion`, `shippingPolicyVersion`, `returnRefundPolicyVersion`). If a policy changes between presentation and submission, `validateCheckoutSubmission` and `createOrderFromCheckout` return HTTP `409 POLICY_VERSION_CHANGED` requesting fresh acknowledgement rather than silently substituting a newer version.
- **Optional Marketing Consent**: `CheckoutView` presents an independent, unchecked-by-default marketing consent checkbox (`marketingConsentOptIn`, wording `mc-v1.0`). Orders record `MarketingConsentRecord` when opted in, completely separate from `termsAndPrivacyAcknowledgedAt` and transactional communications.

## Future Admin Requirements (Website Management > Website Policies)

1. List all 4 policies with current published & draft statuses.
2. Create and edit drafts via XSS-safe rich-text editor, SEO title/description, and effective-date scheduling.
3. Preview drafts, require explicit publish confirmation (`isCompleteLegalText = true`), and view/compare immutable version history.
4. Restore any historical version as a new draft with full `WebsitePolicyAuditLog` attribution.
5. Inspect exact policy versions recorded on `Order` details, manage `MarketingConsentRecord` opt-ins/withdrawals, and manage consumer grievances with complaint tracking references and recorded copies.
