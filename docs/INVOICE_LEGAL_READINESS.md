# Invoice Legal Readiness & CBIC Verification

**Verification date**: 2026-12-20

## Verified Official Indian GST Requirements

1. **Tax Invoice Serial Numbering — CGST Rule 46(b)**:
   - Consecutive serial number, max **16 characters**, using only letters, numerals, hyphen (`-`), and slash (`/`), unique per financial year (April 1 – March 31, resolved in `Asia/Kolkata`).
   - Enforced in `formatRule46DocumentNumber` (e.g., `RVB/I/2627/0001`, 15 chars).
   - Source: [CGST Rules, 2017 — Rule 46 (via CBIC / search summary)](https://www.cbic.gov.in/)
2. **HSN Digits Mandate — CBIC Notification No. 78/2020–Central Tax**:
   - Aggregate turnover up to INR 5 Cr: minimum **4 digits** (B2C optional relaxation).
   - Aggregate turnover above INR 5 Cr: minimum **6 digits**.
   - Configurable via `SupplierInvoiceSettings.hsnMinDigits` (`4`, `6`, or `8`).
3. **Credit Notes — CGST Section 34(2)**:
   - Tax-liability reduction deadline: **30th November** following the end of the financial year in which the original supply was made, or date of filing Annual Return (**GSTR-9**), whichever is earlier.
   - Enforced in `resolveCreditNoteStatutoryDeadline`; late notes are classified as `COMMERCIAL_ADJUSTMENT` with zero GST reduction (`taxReductionEligible = false`).
4. **E-Invoicing (IRN/QR) — CBIC Notification No. 10/2023–Central Tax**:
   - Mandatory when PAN-level aggregate annual turnover exceeds **INR 5 crore** in any FY from 2017–18 onward (applies to B2B invoices, credit notes, and debit notes).
   - Tracked via `SupplierInvoiceSettings.eInvoicingApplicable` flag; IRP integration is not implemented yet.
5. **Document Retention — CGST Section 36**:
   - Retain tax invoices, credit notes, and accounts for at least **72 months (6 years)** from the due date of furnishing GSTR-9 for the relevant financial year (or 1 year after disposal of appeal/litigation, whichever is later).

## Outstanding Owner & Accountant Inputs (Blocking Genuine Issuance)
Genuine tax-document issuance remains strictly blocked (`issuanceEnabled = false`) until the owner/accountant verifies and enters:
- Legal business name & trading name.
- Registered business address & postal code.
- GST registration category (`REGULAR`, `COMPOSITION`, or `UNREGISTERED`).
- Verified 15-character GSTIN and PAN.
- Supplier state & 2-letter state code.
- Applicable HSN digit level (`4` vs `6` vs `8`) and shipping-charge GST treatment confirmation.
- E-invoicing (IRN/QR) applicability confirmation (turnover > INR 5 Cr).
- Approved document footer text and invoice/credit note series prefixes.

*Disclaimer: This document summarizes technical safeguards based on official GST provisions and does not constitute legal or tax compliance advice.*
