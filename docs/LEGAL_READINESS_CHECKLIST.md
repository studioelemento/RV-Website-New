# Legal Readiness Checklist (India)

**Verification Date**: 2026-12-18  
**Important Note**: Owner approval of the 14 Phase 6C business configuration decisions is **not** final legal approval of complete statutory policy text. Draft policies (`v1.0-draft`, `isCompleteLegalText: false`) are previewable in development/staging and blocked from production publication until final legal and owner sign-off.

## Applicable Statutory Sources Verified

1. **Consumer Protection Act, 2019 & Consumer Protection (E-Commerce) Rules, 2020** (Notified 23 July 2020, G.S.R. 462(E), Department of Consumer Affairs): <https://consumeraffairs.gov.in/>
2. **Consumer Protection (E-Commerce) (Amendment) Rules, 2026** (Notified 9 September 2026; effective **1 January 2027**): requires National Consumer Helpline (NCH) convergence, 48-hour grievance acknowledgement with written complaint copy & 1-month resolution, "prior price" (30-day lowest price) discount disclosures, express consent for personalised preferential display, and prominent seller legal name/address/GSTIN/country-of-origin disclosures.
3. **Digital Personal Data Protection Act, 2023 & Digital Personal Data Protection Rules, 2025** (Notified 13 November 2025, G.S.R. 846(E), MeitY; phased commencement through May 13, 2027): itemised plain-language privacy notices (Rule 3), Consent Managers (Rule 4), breach notifications, and data principal grievance/withdrawal rights.
4. **FSSAI Food Safety & Labelling Requirements**: Applicable to FMCG food/nutritional products once commercial listings & packaging claims are finalised.

## Outstanding Owner & Legal Actions Required Before Production Launch

- [ ] Verified legal business entity name, CIN/LLPIN/registration details, and principal registered & operational addresses.
- [ ] Designated Grievance Officer name, designation, email, phone, and complaint-tracking reference workflow (providing complainants a written recorded copy of their complaint).
- [ ] National Consumer Helpline (NCH) convergence readiness prior to 1 January 2027 enforcement.
- [ ] Verified return warehouse/pickup address and live courier/fulfilment partner contracts (Phase 10).
- [ ] Live Razorpay merchant KYC & verified payment integration (Phase 10).
- [ ] 30-day "prior price" tracking review before advertising sale discounts in live production.
- [ ] Formal legal counsel and owner review of all 4 policy texts, then flipping `isCompleteLegalText = true` and publishing via `WebsitePolicyVersion`.
