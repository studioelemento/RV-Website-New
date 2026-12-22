# Google Analytics 4 Integration

## Overview

Phase 11B activates **Google Analytics 4 (GA4)** as an optional, consent-gated integration under **Settings → Integrations → Google Analytics 4**, stored in the existing `ServiceIntegration` table (`provider = "GOOGLE_ANALYTICS"`). No Google Tag Manager or arbitrary tracking scripts are permitted.

## Strict Privacy & Consent Controls

- **Disabled by default**: Zero scripts load, zero requests are made, and zero cookies are created until:
  1. `enabled === true`,
  2. a valid GA4 Measurement ID (`G-XXXXXXXXXX`) is saved,
  3. the visitor explicitly grants optional **Analytics cookies** consent,
  4. `process.env.NODE_ENV === "production"` (development traffic never hits GA4), AND
  5. the route is **not** excluded (`/admin`, `/api`, `/cms-preview`, `/track-order`, `/shop/preview`).
- **URL Sanitization** (`sanitizeAnalyticsUrl` in `shared/website-settings.ts`): Strips sensitive query parameters (`token`, `otp`, `email`, `phone`, `mobile`, `orderReference`, `grant`, `sig`, `session`, `name`, `address`) and masks `/checkout/orders/[order]` and `/cms-preview/[preview]`.
- **No PII**: Customer email, phone, name, address, OTPs, and private links are never transmitted.
- **Signals disabled**: `anonymize_ip: true`, `allow_google_signals: false`, `allow_ad_personalization_signals: false`.

## Supported Lifecycle Events

- `page_view` (sanitized URLs), `add_to_cart`, `remove_from_cart`, `generate_lead` (after successful Enquiry API response), and `purchase` (strictly after server-verified `paymentStatus === "PAID"` with `localStorage` `transaction_id` deduplication in `trackVerifiedPurchaseOnce`).
- Additional flags (`viewItem`, `selectItem`, `viewCart`, `beginCheckout`, `shippingPayment`, `refund`) are stored in `ServiceIntegration.configJson` for extensibility.
- The internal MySQL `Order` and Reports database remains the sole authoritative accounting source.
