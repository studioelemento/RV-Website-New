# Invoice & Document Numbering Architecture

## Database Models (`20261220001500_phase9b_customers_invoices_reports`)
- `SupplierInvoiceSettings`: Singleton legal entity identity, GSTIN, registration category, series prefixes (`RVB/I`, `RVB/C`), HSN minimum digits, e-invoicing flag, and `issuanceEnabled` gate.
- `DocumentSequence`: Atomic FY-scoped counter partitioned by `(documentType, financialYear, seriesPrefix, isPreviewFixture)` using `SELECT ... FOR UPDATE` row locks so concurrent issuance never collides and fixture previews (`FX/I`, `FX/C`) never consume genuine sequence numbers.
- `TaxInvoice` & `TaxInvoiceItem`: Immutable snapshots of supplier identity, recipient identity, billing/delivery addresses, HSN, quantities, taxable amounts, discounts, CGST/SGST/UTGST/IGST splits, and weight-based shipping charges derived strictly from the historical `Order` snapshot.
- `InvoiceDocumentHistory`: Append-only lifecycle log for every invoice and credit note.

## Issuance & PDF Rendering
- `issueTaxInvoiceForOrder` enforces paid-order status, idempotency (`idempotencyKey` and existing `ISSUED`/`DRAFT` invoice lookup), non-`UNCONFIGURED` tax supply type, valid HSN codes, and complete `SupplierInvoiceSettings` for non-fixture orders.
- `invoices-pdf.ts` generates A4 branded PDFs using `pdf-lib` with the genuine RV Brothers logo, Midnight Navy (`#102B3F`) styling, multi-page repeated table headers, WinAnsi-safe formatting (`INR ` prefix), and diagonal red `"SAMPLE / DRAFT - NOT A TAX INVOICE"` watermarks on draft/fixture documents.

## Secure Document Downloads
- Admin: `GET /api/v1/admin/invoices/[id]/pdf` (`invoices.read`, `Cache-Control: private, no-store`, audited).
- Guest: `GET /api/v1/orders/[orderReference]/invoice/pdf` (via website relay `/api/orders/[orderReference]/invoice/pdf`), strictly requiring valid `rvb_order_session` ownership and only serving `ISSUED` documents.
