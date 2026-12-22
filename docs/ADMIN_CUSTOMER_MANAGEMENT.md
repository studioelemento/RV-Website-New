# Admin Customer Management

## Purpose
Operational guest-checkout customer directory and profile views replacing the `/customers` foundation route without introducing mandatory customer accounts or authentication.

## Identity Model & Deduplication Rules
- Built dynamically from normalized guest order emails (`normalizeGuestCustomerEmail`) across `Order` records, separating `PURCHASING` customers (`PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`) from `UNPAID_ONLY` contacts.
- **No automatic merging**: Shared phone numbers across distinct emails are flagged (`hasPotentialDuplicatePhone: true`) for human review rather than merged automatically.
- **Immutable historical snapshots**: `Order` and `OrderAddress` snapshots are never rewritten. Non-destructive current display/note overlays live in `CustomerProfileNote` (protected by `customers.consent`).
- **Permissions**:
  - `customers.read` — Directory and aggregate profile counts (emails/phones masked).
  - `customers.pii` — Full email, phone, historical addresses, business legal name, and GSTIN.
  - `customers.consent` — Updating current `CustomerProfileNote` overlays and recording marketing consent **withdrawals only**. Administrators cannot invent or grant customer marketing consent.

## Privacy & Retention
- Absence of a `MarketingConsentRecord` is surfaced as `NOT_RECORDED`, never converted into consent.
- Transactional communications remain independent of marketing preferences.
- Preview fixture orders (`isPreviewFixtureOrder = true`) are excluded from genuine views unless `?fixturePreview=1` is passed in non-production environments.
