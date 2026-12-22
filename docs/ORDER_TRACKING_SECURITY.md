# Customer Order Tracking & Security Architecture

## 1. Access Methods (Zero Mandatory Accounts)

1. **Existing Checkout Session**: Customers arriving immediately from checkout retain their `HttpOnly` `rvb_order_session` cookie.
2. **Email OTP Verification** (`POST /api/v1/tracking/otp/request`, `POST /api/v1/tracking/otp/verify`):
   - Customer submits `orderReference` + checkout `email`.
   - **Anti-enumeration**: Always returns the exact same generic message regardless of whether the order/email match.
   - **Security defaults** (configurable via backend env): 10-minute expiry (`TRACKING_OTP_VALIDITY_MINUTES`), 60-second resend cooldown (`TRACKING_OTP_COOLDOWN_SECONDS`), max 5 attempts (`TRACKING_OTP_MAX_ATTEMPTS`).
   - Invalidates previously active OTPs when a new code is issued.
   - Stores keyed HMAC-SHA256 hash (`OrderTrackingOtpChallenge.otpHash`), never plaintext OTP.
   - Atomic single-use claim (`consumedAt` updateMany guard) issues a fresh restricted `HttpOnly` `rvb_order_session` cookie.
   - Protected by **Persistent DB Rate Limiting** (`PersistentRateLimit`).
3. **Scanner-Safe Secure Email Tracking Links** (`/track-order?token=...` → `POST /api/v1/tracking/link/exchange`):
   - Cryptographically random token hashed with SHA-256 (`OrderTrackingAccessLink.tokenHash`).
   - **Two-step scanner protection**: Loading the page via `GET` **never** consumes the token. The user clicks **Open Order Tracking**, triggering a `POST` exchange that sets the `HttpOnly` cookie and immediately strips `?token=` from the browser URL via `window.history.replaceState`.

## 2. Customer-Visible Data & Manual Tracking Disclosure

- Displays only authorized order summary, fulfilment status, courier name, AWB (with copy button), external `https://` `Track Shipment with Courier` button (unsafe schemes rejected), estimated delivery (3–7 business days after dispatch), and support/policy links.
- Never exposes internal admin notes, payment secrets, or other customers' data.
- Clearly states shipment status updates are **manually updated**, not real-time courier API tracking.
