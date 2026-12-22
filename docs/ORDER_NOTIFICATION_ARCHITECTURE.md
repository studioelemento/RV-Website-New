# Order Notification Outbox Architecture (Phase 9A)

## Overview

Phase 9A introduces an idempotent transactional notification outbox (`NotificationEvent`) via `enqueueOrderNotificationEvent` (`backend/src/services/notifications/order-events.ts`) so order, fulfilment, cancellation, return, and refund events are captured reliably before live transactional email/SMS delivery activates in **Phase 10**.

## Event Types

- `ORDER_CONFIRMED`
- `ORDER_PROCESSING`
- `ORDER_PACKED`
- `ORDER_SHIPPED`
- `ORDER_DELIVERED`
- `ORDER_TRACKING_UPDATED`
- `CANCELLATION_ACKNOWLEDGED`
- `CANCELLATION_DECIDED`
- `RETURN_ACKNOWLEDGED`
- `RETURN_RESOLVED`
- `REFUND_INITIATED` *(emitted on approval awaiting provider initiation)*
- `REFUND_COMPLETED`
- `REFUND_FAILED`

## Guarantees & Phase 10 Boundary

- **Idempotency**: Each event uses a deterministic unique `eventKey` (e.g., `order:<id>:status:SHIPPED`, `refund:<id>:completed`) upserted with `update: {}` inside the originating database transaction.
- **Consent independence**: Transactional order notifications are strictly independent of optional `MarketingConsentRecord` opt-ins.
- **Development safety**: Outside `NODE_ENV=production`, events persist with status `SKIPPED_DEV` (in production: `PENDING`). Zero live emails are sent during Phase 9A, and no notification is marked `DISPATCHED` without verified delivery.
