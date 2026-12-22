# Admin Customer API

All endpoints sit behind `guardAdminRequest`, active MFA-verified `AdminSession`, and same-origin `admin/src/app/api/customers/[[...slug]]/route.ts` relays.

| Endpoint | Method | Permission | Purpose |
| --- | --- | --- | --- |
| `/api/v1/admin/customers` | `GET` | `customers.read` (`customers.pii` unmasks contacts) | Search, filter (`activity`, `consent`, `fromDate`, `toDate`), sort, paginate normalized guest customers |
| `/api/v1/admin/customers/[key]` | `GET` | `customers.read` (`customers.pii` unmasks contacts/addresses/GST) | Individual profile (`metrics`, `orders`, `addresses`, `cancellations`, `returns`, `refunds`, `consentHistory`, `activity`) |
| `/api/v1/admin/customers/[key]` | `PATCH` | `customers.consent` | Update non-destructive `CustomerProfileNote` overlay (never modifies `Order` snapshots) |
| `/api/v1/admin/customers/[key]/consent/withdraw` | `POST` | `customers.consent` | Record audited marketing consent withdrawal (`reason` required) |

`[key]` is the base64url-encoded normalized email identifier (`encodeCustomerKey` / `decodeCustomerKey`).
