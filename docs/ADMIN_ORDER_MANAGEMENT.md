# Admin Order Management Architecture (Phase 9A)

## Overview

Phase 9A replaces the Orders foundation routes with operational order, cancellation, return/replacement, and refund workflows under `admin/src/app/(shell)/orders/**`, backed by centralized Prisma/MySQL services in `backend/src/services/admin/` (`orders.ts`, `order-returns.ts`, `order-refunds.ts`) and shared contracts in `shared/admin-orders.ts`.

## Navigation & Routes

- **`/orders`** (`OrdersListView`): Summary metrics (`Total Orders`, `Requiring Processing`, `Packed Ready to Ship`, `Pending Cancellations`), server-driven search (`orderReference`, `customerName`, plus `customerEmail`/`customerMobile` only with `orders.customer_pii`), filters (order status, payment status, refund filter, date range), sorting, pagination, and exception indicators.
- **`/orders/[id]`** (`OrderDetailView`): Approved 4-tab layout (`Overview`, `Fulfilment`, `Activity`, `Requests`) with immutable historical snapshots, customer/billing/shipping/GST details, pre-dispatch address correction history (`OrderAddressCorrection`), payment attempt records, accepted policy versions, manual shipment details, private internal notes (`OrderNote`), and contextual next actions.
- **`/orders/cancellations`** (`CancellationsView`): Pre-dispatch manual cancellation review queue with SidePanel inspection (`PENDING_REVIEW`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN`).
- **`/orders/returns`** (`ReturnsView`): Post-dispatch returns & replacements queue supporting issue categories (`DAMAGED`, `INCORRECT`, `MISSING`, `DEFECTIVE`, `LEGAL_OTHER`, `CHANGE_OF_MIND`), RV-paid return shipping flag, physical inventory reconciliation (`RESTOCKED_SELLABLE` vs `QUARANTINED_DAMAGED`/`EXPIRED_WRITEOFF`/`NOT_RETURNED`), and linked replacement shipments.
- **`/orders/refunds`** (`RefundsView`): Full and partial refund ledger with dual-control financial approval (`orders.refund.approve`), 5-business-day initiation deadline display, and explicit Phase 10 provider settlement safeguard.

## Data Isolation & Preview Fixtures

- Genuine order lists, summaries, and dashboard KPIs strictly filter `isPreviewFixtureOrder = false` / `isPreviewFixture = false`.
- Development-only preview fixtures are managed via `npm --workspace backend run order:preview-fixture -- seed|clean` (blocked in `NODE_ENV=production`) and viewed exclusively via `?fixturePreview=1`.
