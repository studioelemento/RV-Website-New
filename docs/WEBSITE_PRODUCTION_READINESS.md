# Website Production Readiness Register

## A. Completed & Verified Customer-Facing Functionality
- Corporate website (`/`, `/about`, `/businesses`, 3 division pages, `/contact` with MySQL enquiry persistence & reference numbers).
- Product catalogue & PDPs (`/shop/[slug]`, simple/variable SKUs, gallery + lightbox, structured short description, sanitised long description, optional supporting content, 78 approved reviews + Turnstile-protected public review submission).
- Guest Cart, Cart Drawer, Single-Page Guest Checkout, Weight-Based Shipping engine, GST-inclusive extraction, Coupons, Payment-Window Inventory Reservations, Guest Order Preparation (`/checkout/orders/[orderReference]`), and Cancellation Requests.
- Insights & Articles (`/insights`, `/insights/[slug]`, dynamic homepage `InsightsShowcase`, XSS-safe rich text, click-to-load YouTube/Vimeo embeds, `ArticleSlugHistory` redirects).
- Database-driven Website Policies (`/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, `/return-refund-policy`), policy version tracking, optional marketing consent, and 24-month closed enquiry retention cleanup (`runExpiryAndPrivacyCleanup`).
- Technical SEO (`robots.ts`, `sitemap.ts`, `icon.png`, `Organization`/`WebSite`/`Product`/`BlogPosting` JSON-LD).

## B. Remaining Owner Inputs Required
- Genuine SKU commercial fields (`stockQuantity`, `hsnCode`, `gstRate`, `weightGrams`, `lengthMm`, `widthMm`, `heightMm`, `purchaseEnabled`) and verified `SUPPLIER_GST_STATE_CODE`.
- Approved production `ShippingWeightSlab` rates (current preview slabs `0–499 g: ₹50`, etc. are isolated fixtures only).
- Additional product gallery & supporting lifestyle photography.
- Genuine verified Insights article bodies, publication dates, and author attributions (to replace `isPreviewFixture` fixtures).
- Final legal & owner review of all 4 policy texts (`isCompleteLegalText = true`), verified legal business registration details, return warehouse address, and designated Grievance Officer credentials.
- Owner compliance review of migrated WooCommerce testimonials containing health/medical claims.

## C. Admin Panel Status & Deferred Operations (Phases 7–11)
- Phase 7 (7A Authentication/MFA/RBAC, 7B Midnight Navy Shell & Component Library, 7C Operational Dashboard & Analytics, 7D integrated verification & `rvbrothers_phase7d_verify` replay): Approved and closed. Production activation requires `ADMIN_SESSION_SECRET`, `ADMIN_MFA_ENCRYPTION_KEY`, HTTPS `ADMIN_URL`, shared rate limiting, and transactional email delivery for admin invites/resets.
- Phase 8: **8A** (Product/Category/Brand/Attribute/Media/Inventory management) and **8B** (Product Review moderation & `"Response from RV Brothers"` official replies, Coupon management & row-locked concurrency, preview/media access hardening, `rvbrothers_phase8b_verify` 13-migration replay) — **Approved and closed**.
- Phase 9: **9A** (Complete Order Management: `/orders`, `/orders/[id]`, `/orders/cancellations`, `/orders/returns`, `/orders/refunds`, manual tracking, dual-control refunds, inventory reconciliation, confirmed-refund dashboard accounting, `NotificationEvent` outbox — implemented & awaiting owner approval) and **9B** (Customers directory, GST invoices/credit notes, report exports, fresh 14-migration isolated replay — next).
- Phase 11: Editorial Insights/Articles, Corporate SEO, Website Policies publishing, Marketing Consent withdrawals, and Consumer Grievance tracking.

## D. Deferred Payment & Fulfilment Integrations (Phase 10)
- Live Razorpay merchant KYC, checkout SDK, webhook verification, and `RAZORPAY_INTEGRATION_VERIFIED=true` / `PaymentTrustStrip` activation.
- Live courier / PIN-code serviceability & shipment tracking integration.
- Production transactional email provider (order confirmation, cancellation, enquiry alerts).

## E. Final Deployment & Operations Requirements
- Fresh 11-migration replay on isolated `rvbrothers_phase7d_verify` (pending owner schema creation; see `PHASE_7D_INTEGRATED_VERIFICATION.md`; `rvbrothers_phase6d_verify` 10-migration replay passed previously and awaits owner cleanup).
- Live Cloudflare Turnstile site/secret keys (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`).
- Shared edge/Redis rate limiting across replicas (replacing process-local rate limiters).
- HTTPS enforcement, secret rotation, scheduled `maintenance:cleanup` cron job, automated MySQL backups, National Consumer Helpline (NCH) convergence prior to 1 Jan 2027, and Git repository initialization.
