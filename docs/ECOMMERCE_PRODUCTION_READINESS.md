# RV Brothers eCommerce Production Readiness Checklist

Phase 5 establishes the technical shopping cart, guest checkout, weight-based shipping, GST-inclusive extraction, coupon, order snapshot, and reservation architecture. **Phase 5 completion is a development milestone only—the platform is NOT authorized to accept live customer payments or orders until all items below are confirmed and implemented across Phases 7–12.**

## 1. Unresolved Owner Commercial & Tax Configuration

- **Genuine product commercial attributes**: Confirm and configure `stockQuantity`, `manageStock`, `allowBackorders`, SKU shipping `weightGrams`, `lengthMm`, `widthMm`, `heightMm`, `hsnCode`, `gstRate`, and `purchaseEnabled = true` for all 4 genuine products (plus any new SKUs in Phase 8).
- **Verified supplier GST configuration**: Confirm legal registration and set `SUPPLIER_GST_STATE_CODE` in production (replacing preview-only `PREVIEW_SUPPLIER_STATE_CODE`), confirming CGST/SGST/UTGST/IGST rules with the company's accountant.
- **Legally applicable shipping GST treatment**: Confirm with the accountant whether configured weight-based shipping charges require explicit tax extraction or separate GST breakdown; extend the existing snapshot fields without altering historical orders.
- **Production shipping weight slabs**: Define and activate verified whole-gram `ShippingWeightSlab` ranges (`isPreviewFixture = false`) in Phase 9/Admin Shipping Settings without gaps or overlaps.
- **Promotional shipping & coupon rules**: Confirm whether any free-shipping thresholds or shipping-discount coupons will ever be supported in the future (currently excluded), finalize coupon business rules, and confirm whether preview fixture rows must stay scrubbed in production.
- **Inventory reservation duration**: Confirm production TTL (currently `INVENTORY_RESERVATION_TTL_MINUTES = 15` development default).
- **PIN-code serviceability**: Integrate courier/postal PIN serviceability checks in Phase 10 cleanly as an independent delivery eligibility rule without changing weight-based shipping rates.

## 2. Payments, Fulfillment, Notifications & Legal Approvals

- **Live Razorpay integration (Phase 10)**: Provision verified Razorpay credentials, implement Razorpay Order creation, Checkout SDK callback verification, HMAC-SHA256 webhook verification mapping into `recordVerifiedOrderPayment`, refund workflows (including manual review for `late_payment_expired_reservation`), and set `RAZORPAY_INTEGRATION_VERIFIED=true`.
- **Live shipping carrier integration (Phase 10)**: Connect shipping provider tracking/AWB workflows and status updates.
- **Email delivery**: Integrate SMTP/transactional email provider for enquiry acknowledgements, order preparation/confirmation receipts, shipping updates, and cancellation decisions.
- **Tax invoice compliance**: Confirm B2C retail & B2B GSTIN invoice numbering/PDF format before generating legal invoices.
- **Legal policy approval**: Replace preview placeholder copy and approve final **Terms & Conditions**, **Privacy Policy**, **Shipping Policy**, and **Return & Refund Policy** pages, plus review migrated product testimonials containing medical claims.

## 3. Operational, Infrastructure & Security Controls

- **Scheduled background jobs**: Configure an OS cron, container worker, or scheduled runner executing `npm --workspace backend run maintenance:cleanup` (`runExpiryAndPrivacyCleanup`) every 1–5 minutes so overdue `PENDING_PAYMENT` reservations release stock/coupons and expired `CheckoutDraft` PII is scrubbed even if visitors never return.
- **Fresh database migration replay**: Completed against isolated `rvbrothers_phase5e_verify` (8 migrations, zero schema diff); ensure temporary verification schema is dropped cleanly (`DROP DATABASE IF EXISTS rvbrothers_phase5e_verify`) prior to production release.
- **Admin authentication & panels (Phases 7–9)**: Build separate authenticated `admin/` tools for Catalogue/Pricing/Reviews moderation (Phase 8), Orders/Cancellations/Shipping Slabs/Coupons management (Phase 9), and Content/SEO/Enquiries (Phase 11).
- **Shared rate limiting & CAPTCHA**: Replace process-local rate limiters with shared Redis/edge rate limiting, configure live domain Cloudflare Turnstile credentials, rotate production DB/app credentials, configure `/favicon.ico` & production monitoring, and initialize project `.git` repository backups.
