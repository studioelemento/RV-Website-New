# Cookie Consent Architecture

## Categories

1. **Necessary cookies** (always active): Required for security, guest cart (`HttpOnly`), checkout drafts, session cookies, and order tracking.
2. **Analytics cookies** (optional, **off by default**): Enables consent-gated GA4 telemetry only after explicit visitor opt-in. No advertising or remarketing cookies are used.

## Interface & Controls (`website/src/components/privacy/cookie-consent.tsx`)

- Clean, unobtrusive bottom banner presenting equally prominent **Accept Optional** and **Reject Optional** actions plus **Customize**.
- Links directly to the published Privacy Policy (`/privacy-policy`).
- Preferences modal lets visitors toggle optional analytics and click **Save Preferences** or **Reject Optional**.
- **Persistent Footer Trigger**: `CookiePreferencesButton` lets visitors reopen preferences and withdraw consent at any time.
- **Withdrawal**: Immediately stops future optional tracking and clears first-party `_ga`, `_ga_*`, `_gid`, and `_gat` cookies.

## Persistence & Policy Versioning

- Stored client-side in `localStorage` (`rvb_cookie_consent_v1`) and first-party cookie `rvb_cookie_consent` (`SameSite=Lax`, `Secure` on HTTPS).
- Includes `version` (configurable under **Settings → Website → Cookie Consent**) and `expiresAt` (`30–365` days, default `180`). Bumping `cookiePolicyVersion` re-prompts visitors cleanly.

## Independence from Marketing Consent

- Cookie consent is strictly separate from the optional unchecked-by-default checkout marketing communication consent (`MarketingConsentRecord`). Accepting analytics cookies **never** grants marketing email consent.
- *Note*: Existence of a cookie banner alone does not constitute formal legal compliance; formal policy text and legal review remain outstanding pre-launch items.
