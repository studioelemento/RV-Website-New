# Inventory management (Phase 8A)

## Authoritative stock & reservation model

- Implemented across [catalogue-inventory.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/src/services/admin/catalogue-inventory.ts) and [inventory-view.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/catalogue/inventory-view.tsx) (`/products/inventory`).
- **Physical vs available stock**: For each `ProductVariant`, `reservedQuantity` sums active unpaid/processing `InventoryReservation` holds (`getActiveReservedQuantityMap`), and `availableQuantity = max(0, stockQuantity - reservedQuantity)`.
- **Stock classification**: `IN_STOCK`, `LOW_STOCK` (when `lowStockThreshold !== null && available <= lowStockThreshold`), `OUT_OF_STOCK`, `BACKORDER`, `UNCONFIGURED` (`!manageStock || stockQuantity === null`), and `INACTIVE`.
- All four genuine products retain their unconfigured / purchase-disabled state (`manageStock = false`, `stockQuantity = null`) until explicitly configured by the owner.

## Transactional stock adjustments & ledger

- Authorised administrators (`inventory.adjust`) adjust stock via `POST /api/v1/admin/catalogue/inventory/adjust` supporting:
  - `INCREASE` (`+ units`, `RECEIPT` / `RETURN` / `ADJUSTMENT`)
  - `DECREASE` (`- units`, `ADJUSTMENT`)
  - `SET_COUNT` (physical recount reconciliation / initial `OPENING_STOCK`)
- Every adjustment acquires a MySQL InnoDB row lock (`SELECT id FROM ProductVariant WHERE id = ? FOR UPDATE`), verifies optimistic concurrency (`expectedUpdatedAt`), blocks negative resulting stock (`NEGATIVE_STOCK_BLOCKED`), blocks reducing physical stock below active `reservedQuantity` (`INSUFFICIENT_STOCK_FOR_RESERVATIONS`), writes an immutable `InventoryMovement` with `reason`, `notes`, `actorAdminId`, and `actorEmail`, and logs `INVENTORY_ADJUSTED` in `AdminAuditLog`.
- Editing general, content, media, pricing, or SEO fields inside the Product Editor **never** modifies `ProductVariant.stockQuantity`.

## Phase 9A Cancellation, Return & Replacement Reconciliation

- **Unpaid cancellations**: Release active `InventoryReservation` holds (`RELEASED` + `RELEASE` movement) without modifying physical `stockQuantity`.
- **Paid pre-dispatch cancellations**: Restore physical stock (`RETURN` movement) only when explicitly requested (`restorePhysicalStock = true`) and authorized (`inventory.adjust`).
- **Returns (`reconcileReturnItemInventory`)**: Requires `orders.returns` + `inventory.adjust` and explicit disposition reason. Only `RESTOCKED_SELLABLE` increments `stockQuantity`; `QUARANTINED_DAMAGED`, `EXPIRED_WRITEOFF`, and `NOT_RETURNED` never add sellable stock (`NON_SELLABLE_RESTOCK_BLOCKED`). Cumulative `restockedQuantity <= quantity` blocks double restocking.
- **Replacements (`recordReplacementShipment`)**: Consumes replacement SKU stock atomically (`ADJUSTMENT` movement) under sorted `FOR UPDATE` row locks without creating a duplicate paid order or reusing coupons.
