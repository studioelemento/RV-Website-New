# Report Metric Definitions

All reporting boundaries resolve in **`Asia/Kolkata` (IST, UTC+05:30)** using exact integer-paise arithmetic.

| Metric | Definition |
| --- | --- |
| Original Purchase Period (Cohort) | Verified paid orders (`PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`) grouped by `paidAt` (fallback `confirmedAt`). Later confirmed refunds reduce the historical cohort net figure. |
| Payment & Refund Activity | Payments grouped by payment date; `OrderRefund` rows with `status = 'COMPLETED'` grouped by actual `completedAt` date, independent of original purchase date. Not bank settlement or business profit. |
| Unitemized Legacy Partial Refund | When `paymentStatus = 'PARTIALLY_REFUNDED'` without matching `COMPLETED` `OrderRefund` rows, cohort net displays `"Unavailable"` instead of assuming zero. |
| Unique Purchasing Customers | Distinct normalized guest emails (`trim().toLowerCase()`) across verified paid orders. Unpaid/expired orders are excluded. |
| Completed Coupon Redemptions | Remain consumed following cancellation or refund; unused `APPLIED` reservations are released by expiry/unpaid cancellation cleanup. |
| Dispatch / Delivery Duration | Measured elapsed hours from `paidAt`/`confirmedAt` → `shippedAt` and `shippedAt` → `deliveredAt` (distinct from estimated delivery dates). |
