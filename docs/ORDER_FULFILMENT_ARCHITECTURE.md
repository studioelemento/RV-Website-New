# Order Fulfilment & Guest Tracking Architecture (Phase 9A)

## Manual Shipment Recording (`OrderShipment`)

- Administrators record manual courier details (`courierName`, optional `trackingNumber`, optional `trackingUrl`, `dispatchDate`, `estimatedDeliveryDate`, `notes`) on `/orders/[id]` -> **Fulfilment**.
- `validateSafeTrackingUrl` (`shared/admin-orders.ts`) strictly allows `http:` and `https:` URLs without embedded credentials and rejects script/data schemes.
- Every manually recorded entry sets `isManualEntry = true` and is labelled `"Manual tracking entry"` on both admin and customer-facing views so it is never confused with live carrier API webhooks (deferred to Phase 10).
- Replacement shipments link via `returnCaseId` and set `isReplacementShipment = true`, keeping original delivery tracking intact.

## Pre-Dispatch Address Corrections (`OrderAddressCorrection`)

- Authorized administrators holding both `orders.update` and `orders.customer_pii` may correct `DELIVERY` or `BILLING` addresses strictly prior to dispatch (`SHIPPED` / `DELIVERED` / `CANCELLED` / `EXPIRED` blocked).
- The original snapshot is preserved immutably in `OrderAddressCorrection.originalSnapshotJson` alongside `correctedSnapshotJson`, `reason`, `actorAdminId`, and `actorEmail`.

## Protected Guest Order Tracking (`website/`)

- `/checkout/orders/[orderReference]` (`OrderPreparationView`) displays customer-facing `shipments` and `timeline` entries (`customerFacing = true` or `GUEST`/`SYSTEM`), strictly protected by the `rvb_order_session` `HttpOnly` cookie hash check.
- `/track-order` explicitly documents that an order reference alone does **not** expose personal contact, address, or payment information and guides customers to contact support for remote cross-device tracking until email/OTP lookup activates in Phase 10.
- Private internal notes (`OrderNote`), administrator email addresses, and internal audit metadata are never returned by public order APIs.
