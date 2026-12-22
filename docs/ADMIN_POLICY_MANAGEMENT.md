# Admin Policy Management

- **Route**: `/website/policies` (`admin/src/app/(shell)/website/policies/page.tsx`)
- **Permissions**: `policies.read`, `policies.update`, `policies.publish`.
- **Backend Service**: `backend/src/services/admin/policies.ts` activating existing Phase 6C `WebsitePolicy`, `WebsitePolicyVersion`, and `WebsitePolicyAuditLog` models.
- **Immutability & Completeness Locks**:
  - Published versions return `409 IMMUTABLE_PUBLISHED_VERSION` if edited directly.
  - Publishing fails with `422 POLICY_INCOMPLETE` unless `isCompleteLegalText === true`.
  - Publishing fails with `422 EFFECTIVE_DATE_REQUIRED` unless `effectiveAt` is set.
  - Publishing atomically archives any previously published version, sets `currentPublishedVersionId`, and logs audit records.
