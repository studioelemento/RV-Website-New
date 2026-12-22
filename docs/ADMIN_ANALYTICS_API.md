# Admin analytics API

## Endpoints

### `GET /api/v1/admin/dashboard` (Backend) / `GET /api/dashboard` (Admin Same-Origin Relay)

- **Authentication**: Requires valid `rvb_admin_session` cookie (`AdminSession` active, non-expired, non-revoked, `mfaEnabled === true`).
- **Authorization**: Requires `dashboard.read`; individual payload sections return `null` (or `[]` for `pendingActions` / `quickActions`) whenever the caller lacks that module's permission (`reports.read`, `orders.read`, `orders.cancel`, `customers.read`, `enquiries.read`, `reviews.read`, `inventory.read`, `products.read`, `articles.read`).
- **Caching**: `dynamic = "force-dynamic"`, `Cache-Control: no-store`.

### Query parameters

| Parameter | Values | Validation |
| --- | --- | --- |
| `preset` | `today`, `yesterday`, `7d`, `30d` (default), `90d`, `this_month`, `custom` | Unknown values return HTTP `422 INVALID_DATE_RANGE` |
| `from`, `to` | `YYYY-MM-DD` (`Asia/Kolkata`, required when `preset=custom`) | Rejects invalid calendar dates, `from > to`, and spans `> 366` days (`422 INVALID_DATE_RANGE`) |
| `fixtureScope` | `genuine` (default), `isolated_preview` | `isolated_preview` is honoured **only** when `NODE_ENV !== "production"` |

### Response shape (`AdminDashboardPayloadDto`)

- `fixtureMode`: `boolean`
- `range`: `{ preset, timezone, fromDate, toDate, previousFromDate, previousToDate, dayCount, granularity }`
- `kpis`: `{ netSales | null, orders | null, customers | null, enquiries | null }`
- `salesSeries`: `{ granularity, canViewRevenue, canViewVolume, buckets[] } | null`
- `orderStatusBreakdown`: `{ totalOrders, slices[] } | null`
- `pendingActions`: `DashboardPendingActionDto[]`
- `topProducts`: `{ byUnits[], byRevenue[] } | null`
- `inventoryAlerts`: `DashboardInventorySummaryDto | null`
- `recentOrders`: `DashboardRecentOrderDto[] | null` (excludes addresses, emails, mobile numbers, GSTINs)
- `enquiryOverview`: `{ actionableNewCount, divisionBreakdown[], recent[] } | null` (excludes message body, email, mobile)
- `quickActions`: `DashboardQuickActionDto[]`
