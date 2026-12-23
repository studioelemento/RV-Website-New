import assert from "node:assert/strict";
import { Prisma } from "../src/generated/prisma/client";
import { evaluatePurchaseReadiness, parseNonNegativeDecimal } from "../src/services/admin/catalogue-product-validation";
import { isPurchasable } from "../src/services/catalogue/inventory";

const variant = {
  sku: "TEST-WEIGHT", isActive: true, regularPrice: "100", salePrice: "", saleStartsAt: "", saleEndsAt: "",
  manageStock: true, allowBackorders: false, stockQuantity: 2,
  weightGrams: "250", lengthMm: "", widthMm: "", heightMm: "",
};
const input = { publication: "PUBLISHED", visibility: "VISIBLE", hsnCode: "1234", gstRate: "5", variants: [variant], hasMatchingShippingSlab: true };
assert.equal(evaluatePurchaseReadiness(input).ready, true, "weight without dimensions is ready");
for (const weight of ["", "0", "-1", "invalid"]) {
  assert.equal(evaluatePurchaseReadiness({ ...input, variants: [{ ...variant, weightGrams: weight }] }).ready, false, `invalid weight ${weight}`);
}
assert.equal(evaluatePurchaseReadiness({ ...input, hasMatchingShippingSlab: false }).ready, false, "shipping slab remains required");
assert.equal(Number.isNaN(parseNonNegativeDecimal("-1", false)), true, "invalid supplied dimensions remain rejected");
const decimal = (n: number) => new Prisma.Decimal(n);
const product = { purchaseEnabled: true, hsnCode: "1234", gstRate: decimal(5) };
const stock = { isActive: true, manageStock: true, allowBackorders: false, stockQuantity: 2, weightGrams: decimal(250), lengthMm: null, widthMm: null, heightMm: null };
assert.equal(isPurchasable(product, stock, decimal(100)), true, "storefront accepts missing dimensions");
assert.equal(isPurchasable(product, { ...stock, weightGrams: null }, decimal(100)), false, "storefront requires weight");
assert.equal(isPurchasable(product, { ...stock, weightGrams: decimal(0) }, decimal(100)), false, "storefront rejects zero weight");
assert.equal(isPurchasable({ ...product, purchaseEnabled: false }, stock, decimal(100)), false, "activation gate remains in force");
console.log("Weight-only readiness and storefront purchase checks passed.");
