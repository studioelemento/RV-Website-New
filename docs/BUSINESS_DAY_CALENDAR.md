# Business Day Calendar

## Configuration (`BusinessCalendarSettings` & `BusinessHoliday`)
- Default timezone: **`Asia/Kolkata`**.
- Default operating weekdays: **Monday–Friday** (`workdaysMask = 31`; Saturday & Sunday excluded).
- Default SLA windows:
  - Dispatch: **1–2 business days** (`dispatchMinBusinessDays = 1`, `dispatchMaxBusinessDays = 2`).
  - Refund initiation: **5 business days** (`refundInitiationBusinessDays = 5`).
- Configurable holiday dates stored in `BusinessHoliday` (managed under **Settings → Business Calendar**, `/settings/business-calendar`, audited via `BUSINESS_HOLIDAY_*` events). No invented default company holiday list is seeded in production.

## Integration & Historical Preservation
- `computeRefundInitiationDeadline` is called during `decideOrderRefund` (`APPROVE` action) so new approvals honor active weekday masks and holiday exclusions.
- Existing historical `OrderRefund.initiationDeadlineAt` and `Order` timestamps are never retroactively recalculated when calendar rules change.
- Statutory calendar-day deadlines (e.g., CGST Section 34(2) credit note deadline) remain distinct from business-day SLAs.
