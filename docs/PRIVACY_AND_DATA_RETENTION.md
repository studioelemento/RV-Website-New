# Privacy, Cookies & Data Retention

## Essential Cookies & Guest Sessions

Only strictly essential, host-only `HttpOnly` cookies are used in the guest shopping workflow; non-essential advertising or behavioural tracking cookies are not enabled:

| Cookie / Session | Purpose | Configured Lifetime | Storage & Cleanup |
| --- | --- | --- | --- |
| `rvb_cart_session` | Guest shopping cart persistence across refreshes/browser restarts | 30 days (`CART_SESSION_TTL_DAYS`) | SHA-256 hash in `Cart`; expired carts marked `EXPIRED` by `runExpiryAndPrivacyCleanup` |
| `rvb_buy_now_session` | Isolated single-SKU Buy Now direct checkout | 24 hours (`BUY_NOW_TTL_HOURS`) | SHA-256 hash in `DirectPurchaseIntent`; expired intents marked `EXPIRED` |
| `rvb_order_session` | Protects guest unpaid order view & cancellation requests | 24h / order access | SHA-256 hash in `Order.guestAccessTokenHash` |
| `CheckoutDraft` PII | Temporary guest contact/delivery/billing/GST draft | 24 hours (`CHECKOUT_DRAFT_TTL_HOURS`) | PII columns scrubbed to `NULL` on expiry by `scrubExpiredCheckoutDraftData` / `runExpiryAndPrivacyCleanup` |

## Closed Business Enquiry 24-Month Retention

- `Enquiry` includes `resolvedAt`, `anonymizedAt`, and `legalHold` (`default: false`).
- `runExpiryAndPrivacyCleanup` (`backend/src/services/maintenance/cleanup.ts`) queries `RESOLVED` / `CLOSED` enquiries where `legalHold === false`, `anonymizedAt IS NULL`, and `(resolvedAt ?? updatedAt) <= now - 24 months`.
- Eligible records have PII anonymized (`fullName: "Anonymized"`, `organisation: null`, `email: "anonymized@redacted.local"`, `mobile: "0000000000"`, `message: "[Redacted after 24-month closed enquiry retention]"`, `anonymizedAt: now`) while preserving non-PII `reference`, `category`, `status`, and audit timestamps.
- Completed `Order` and tax/accounting records are **never** deleted by abandoned-checkout or enquiry retention rules.

## Third-Party Disclosures

- **Cloudflare Turnstile**: Used on public product review submission for automated spam prevention (`POST /api/v1/products/[slug]/reviews`).
- **Razorpay (Planned Phase 10)**: Not active in current preview; RV Brothers will never store card numbers, CVV, UPI PINs, or net-banking credentials.
- **YouTube / Vimeo Editorial Embeds**: Insights articles use click-to-load `ArticleVideoEmbed` containers (`youtube-nocookie.com`, `player.vimeo.com`) with a Privacy Policy disclosure (`/privacy-policy#third-party-embeds`) so third-party connections occur only on explicit user click.
