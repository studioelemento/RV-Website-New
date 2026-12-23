# Weight-Based Shipping Architecture (Phase 5D)

## Owner-Confirmed Shipping Policy

Per explicit RV Brothers business rules:

- Shipping is calculated **exclusively** using configurable **weight-based slabs (`ShippingWeightSlab`)** evaluated against the **combined total shipment weight** of the order in whole grams.
- Package dimensions are optional; when entered they must be positive. They are not used for the current shipping slab calculation.
- **Strictly excluded**: Customer destination state, city, district, PIN code, delivery distance, courier zone, or carrier rate quotations **never** modify shipping charges.
- **No per-item rate multiplication**: Multiple items share a single slab rate for the combined order weight.
- **No free-shipping thresholds**: High-value orders still evaluate strictly against `ShippingWeightSlab`.
- **Independent PIN-code serviceability**: PIN-code validation remains syntactic in Phase 5D and will remain an independent eligibility check when courier serviceability is integrated in Phase 10, never altering shipping pricing.

## Weight & Slab Calculation Service

Implemented in `calculateWeightBasedShipping` (`backend/src/services/commercial/shipping.ts`):

1. **Line shipping weight**: For every purchasable line, $\text{lineWeight} = \text{variant.weightGrams} \times \text{quantity}$. Missing, zero, or negative `weightGrams` immediately blocks commercial readiness (`SHIPPING_WEIGHT_MISSING`) rather than defaulting to zero or substituting package display labels.
2. **Combined weight**: $\text{totalWeightGrams} = \sum \text{lineWeight}$.
3. **Slab matching**: Queries active `ShippingWeightSlab` records matching the cart's fixture isolation boundary (`isPreviewFixture` boolean must match).
4. **Overlap & gap handling**:
   - `analyzeShippingWeightSlabs` detects overlapping ranges or missing gram intervals.
   - Overlaps (`SHIPPING_CONFIGURATION_CONFLICT`) or missing matching slabs (`SHIPPING_SLAB_UNAVAILABLE`) block order placement completely—never extrapolating, approximating a nearby slab, or assuming ₹0 shipping.
5. **Immutable order snapshot**: `Order` stores `totalShippingWeightGrams`, `shippingSlabId` (`ON DELETE RESTRICT`), `shippingSlabMinGrams`, `shippingSlabMaxGrams`, `shippingSlabVersion`, and `shippingChargeInr`.

## Database Model (`ShippingWeightSlab`) & Concurrency Safety

- Columns: `id`, `label`, `minWeightGrams` (Int, whole grams `>= 0`), `maxWeightGrams` (Int, `>= minWeightGrams`), `chargeInr` (`Decimal(12,2) >= 0`), `isActive`, `isPreviewFixture`, `version`, timestamps, and MySQL `CHECK` constraints (`ShippingWeightSlab_bounds_valid`, `ShippingWeightSlab_charge_nonneg`).
- `validateShippingSlabWrite` rejects invalid bounds, negative charges, or overlapping active ranges before persistence/activation.
- Preview fixtures (`cart:preview-fixture`) seed isolated `isPreviewFixture = true` slabs (`0–499 g: ₹50`, `500–999 g: ₹60`, `1000–5000 g: ₹90`) solely for development testing; genuine product shipping remains unconfigured until owner rate activation.

## Future Administration Requirements (Phase 9 / Shipping Settings)

When the Admin Shipping Settings module is built, administrators must be able to:

- View active and inactive weight slabs sorted by ascending weight.
- Create, edit bounds/charges, activate, deactivate, and safely retire unused slabs (`onDelete: Restrict` preserves historical order integrity).
- View diagnostic warnings for any gaps between slabs and prevent activation of overlapping ranges.
- Test shipping charges against sample gram weights in the admin panel without code deployments.

*Shipping tax treatment note*: Configured slab charges currently act as customer-facing shipping totals (`chargeInr`); future GST breakdown fields remain cleanly extensible once the owner's accountant confirms shipping GST treatment.
