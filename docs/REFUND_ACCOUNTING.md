# Refund Accounting & Dashboard Reconciliation (Phase 9A)

## Integer-Paise Accounting (`computeOrderRefundAccounting`)

All refund totals are computed in exact integer paise (`1 INR = 100 paise`) before formatting to MySQL `DECIMAL(12, 2)`:

- **`confirmedRefundedPaise`**: Sum of `confirmedRefundedAmountInr` across `COMPLETED` `OrderRefund` rows only (for legacy `REFUNDED` orders with `0` `OrderRefund` rows, defaults to `finalPayableAmountInr`).
- **`approvedUncompletedPaise`**: Sum of `approvedAmountInr ?? requestedAmountInr` across `APPROVED`, `AWAITING_INITIATION`, and `PROCESSING` rows. Prevents double-approving funds while **not** prematurely reducing Net Sales.
- **`remainingRefundablePaise`**: `max(0, finalPayableAmountInr - (confirmedRefundedPaise + approvedUncompletedPaise))`. Enforced inside `SELECT ... FROM Order WHERE id = ? FOR UPDATE` transactions so concurrent requests can never over-refund.
- **`netCollectedAmountInr`**: `finalPayableAmountInr - confirmedRefundedPaise` when calculable.

## Legacy Partial Refund Safeguard

- If an order has `paymentStatus = "PARTIALLY_REFUNDED"` with **zero** `COMPLETED` `OrderRefund` ledger records, `hasUnknownLegacyPartialRefund` is `true`, `netSalesCalculable` returns `false`, and affected dashboard totals/buckets render `"Unavailable"` rather than assuming unknown partial refund amounts equal zero.

## Reporting Date Semantics (`dashboard.ts`)

- Sales KPIs remain anchored to the order's verified payment capture timestamp (`paidAt`) in `Asia/Kolkata` (`+05:30`).
- Only `COMPLETED` `OrderRefund` records reduce `Net Sales` and `Net Collected Payments` inside the order's `paidAt` cohort. Approved-but-uncompleted refunds do **not** reduce Net Sales.
- Partial refunds without itemized GST/shipping tax-refund splits do **not** fabricate reduced CGST/SGST/IGST/shipping figures; tax/shipping credit notes belong to Phase 9B/10.
- Cross-period refund cash-flow views (bucketing by `OrderRefund.completedAt`) remain deferred to full financial reporting in Phase 9B/10.
