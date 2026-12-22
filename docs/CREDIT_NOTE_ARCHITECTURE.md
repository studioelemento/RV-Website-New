# Credit Note Architecture

## Models & Separation of Concerns
- `CreditNote` & `CreditNoteItem`: Linked to `TaxInvoice`, `Order`, optional `ReturnCase`, and optional `OrderRefund`.
- Distinguishes **`GST_CREDIT_NOTE`** (tax-liability reduction under CGST Section 34(2) when within the statutory deadline) from **`COMMERCIAL_ADJUSTMENT`** (commercial refund/goodwill adjustment with zero GST reduction).
- Any `GST_CREDIT_NOTE` issued after the Section 34(2) deadline (30 November following the FY of original invoice) automatically sets `taxReductionEligible = false` and zeroes GST adjustments.

## Controls & Integrity
- Line-level remaining quantity validation rejects over-crediting (`EXCEEDS_CREDITABLE_QTY`).
- Final partial credit note closing out a line uses exact integer-paise remainder subtraction (`original - sumPrior`) to eliminate rounding drift across partial adjustments.
- Idempotency keys and row-locked order/sequence transactions prevent duplicate document creation.
- Branded A4 PDFs render via `renderCreditNotePdf` (`GET /api/v1/admin/credit-notes/[id]/pdf`). Live Razorpay refund settlement remains deferred to Phase 10.
