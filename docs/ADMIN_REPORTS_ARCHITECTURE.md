# Admin Reports Architecture

## Implemented Route & API
- UI: `/reports` (`admin/src/components/reports/reports-view.tsx`)
- Data API: `GET /api/v1/admin/reports/[type]?preset=...&fromDate=...&toDate=...` (`reports.read`)
- Export API: `GET /api/v1/admin/reports/[type]/export?format=csv|xlsx|pdf&...` (`reports.export`)
- Relays: `admin/src/app/api/reports/[[...slug]]/route.ts`

## Six Report Types (`Asia/Kolkata` IST)
1. **Sales** (`sales`): Side-by-side **Original Purchase Period (`paidAt` cohort)** and **Payment & Refund Activity (actual payment & completion dates)**.
2. **Orders** (`orders`): Lifecycle breakdown, verified paid vs unpaid, returns/refund counts, actual measured hours to dispatch & delivery.
3. **Products** (`products`): SKU sales ranking from historical `OrderItem` snapshots (excluding replacement shipments as new sales), returned qty, allocated discounts & confirmed refunds.
4. **Customers** (`customers`): Unique purchasing customers, new vs returning segments, verified spending, refunds, AOV (email omitted without `customers.pii`).
5. **Taxes** (`taxes`): Operational HSN & GST-rate summary from `TaxInvoice` / `CreditNote` snapshots (explicitly disclaimed as **not** a filed statutory GST return).
6. **Inventory** (`inventory`): Live physical stock, active `InventoryReservation` holds, available stock, low/out/unconfigured counts, restocked & non-sellable return dispositions.

## Export Security
- **CSV**: RFC-4180 quoted cells sanitized via `sanitizeSpreadsheetCell` (prefixes `=`, `+`, `-`, `@`, `\t`, `\r` with `'`).
- **Excel (`.xlsx`)**: Pure OOXML workbook generated with `fflate` (`t="inlineStr"` + formula neutralization, zero native deps, 0 CVEs).
- **PDF**: Landscape A4 summary tables via `pdf-lib`.
- All exports use `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, recognizable filenames, and `REPORT_EXPORTED` audit logging.
