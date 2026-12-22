import "server-only";
import { createHash } from "node:crypto";
import type { PublicCommercialQuote } from "@shared/orders";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";
import { Prisma } from "@/generated/prisma/client";
import { cataloguePrice } from "@/services/catalogue/pricing";
import { resolveCouponDiscount } from "./coupons";
import { calculateWeightBasedShipping, type ShippingSlabRecord } from "./shipping";
import {
  extractInclusiveGstPaise,
  getTaxComponentMode,
  paiseToInrString,
  parseInrToPaise,
  resolveConfiguredSupplierStateCode,
} from "./tax";

export type QuoteLineSource = {
  variantId: string;
  productId: string;
  categoryIds: readonly string[];
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  variationSummary: string | null;
  packageInformation: string | null;
  quantity: number;
  hsnCode: string | null;
  gstRate: Prisma.Decimal | null;
  regularPrice: Prisma.Decimal | null;
  salePrice: Prisma.Decimal | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  weightGrams: Prisma.Decimal | null;
  isPreviewFixture: boolean;
  purchasable: boolean;
  requiresAttention: boolean;
};

export type ComputedOrderLineFinancials = {
  variantId: string;
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  variationSummary: string | null;
  packageInformation: string | null;
  quantity: number;
  hsnCode: string | null;
  gstRate: Prisma.Decimal | null;
  unitRegularPricePaise: number;
  unitEffectivePricePaise: number;
  lineGrossPaise: number;
  couponDiscountAllocatedPaise: number;
  lineDiscountedGrossPaise: number;
  taxablePaise: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  utgstPaise: number;
  igstPaise: number;
  unitShippingWeightGrams: Prisma.Decimal | null;
  lineShippingWeightGrams: Prisma.Decimal | null;
};

export type ComputedCommercialQuote = {
  quote: PublicCommercialQuote;
  lineFinancials: ComputedOrderLineFinancials[];
  matchedSlab: ShippingSlabRecord | null;
  couponId: string | null;
  productSubtotalPaise: number;
  includedSaleSavingsPaise: number;
  couponDiscountPaise: number;
  discountedProductTotalPaise: number;
  taxableTotalPaise: number;
  gstTotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  utgstTotalPaise: number;
  igstTotalPaise: number;
  shippingChargePaise: number | null;
  finalPayablePaise: number | null;
  totalShippingWeightDecimal: Prisma.Decimal;
};

export async function buildCommercialQuote(params: {
  lines: readonly QuoteLineSource[];
  couponCode?: string | null;
  customerIdentity?: { email?: string | null; mobile?: string | null };
  placeOfSupplyStateCode?: string | null;
  supplierStateCodeOverride?: string | null;
  lockCoupon?: boolean;
  db?: CartDb;
  now?: Date;
}): Promise<ComputedCommercialQuote> {
  const {
    lines,
    couponCode,
    customerIdentity,
    placeOfSupplyStateCode,
    supplierStateCodeOverride,
    lockCoupon = false,
    db = getPrisma(),
    now = new Date(),
  } = params;

  const eligibleLines = lines.filter((l) => !l.requiresAttention && l.purchasable);
  const effectiveSupplierState = resolveConfiguredSupplierStateCode(supplierStateCodeOverride);
  const normalizedPosState = placeOfSupplyStateCode?.trim().toUpperCase() || null;
  const { supplyType, componentMode } = getTaxComponentMode(effectiveSupplierState, normalizedPosState);

  let productSubtotalPaise = 0;
  let includedSaleSavingsPaise = 0;
  let allTaxConfigured = eligibleLines.length > 0;
  let allFixtures = eligibleLines.length > 0;

  const linePrices = eligibleLines.map((line) => {
    if (!line.isPreviewFixture) allFixtures = false;
    const offer = cataloguePrice(
      {
        regularPrice: line.regularPrice,
        salePrice: line.salePrice,
        saleStartsAt: line.saleStartsAt,
        saleEndsAt: line.saleEndsAt,
      },
      now,
    );
    const effectivePaise = offer.effective ? parseInrToPaise(offer.effective) : 0;
    const regularPaise = offer.regular ? parseInrToPaise(offer.regular) : effectivePaise;
    const lineGrossPaise = effectivePaise * line.quantity;
    productSubtotalPaise += lineGrossPaise;
    if (regularPaise > effectivePaise) {
      includedSaleSavingsPaise += (regularPaise - effectivePaise) * line.quantity;
    }

    const lineTaxOk =
      Boolean(line.hsnCode && /^(?:\d{4}|\d{6}|\d{8})$/.test(line.hsnCode))
      && line.gstRate !== null
      && line.gstRate.greaterThanOrEqualTo(0)
      && line.gstRate.lessThanOrEqualTo(100);
    if (!lineTaxOk) allTaxConfigured = false;

    return {
      line,
      effectivePaise,
      regularPaise,
      lineGrossPaise,
      lineTaxOk,
    };
  });

  // Coupon discount calculation (product subtotal only; never alters shipping weight or shipping charge)
  const couponOutcome = await resolveCouponDiscount({
    rawCode: couponCode,
    lines: linePrices.map((lp) => ({
      variantId: lp.line.variantId,
      productId: lp.line.productId,
      categoryIds: lp.line.categoryIds,
      lineGrossPaise: lp.lineGrossPaise,
      isPreviewFixture: lp.line.isPreviewFixture,
    })),
    customerIdentity,
    db,
    now,
    lockCoupon,
  });

  let taxableTotalPaise = 0;
  let gstTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let utgstTotalPaise = 0;
  let igstTotalPaise = 0;

  const lineFinancials: ComputedOrderLineFinancials[] = linePrices.map((lp, index) => {
    const couponAllocated = couponOutcome.lineAllocationsPaise[index] ?? 0;
    const taxResult = lp.lineTaxOk && lp.line.gstRate !== null
      ? extractInclusiveGstPaise({
          lineGrossPaise: lp.lineGrossPaise,
          couponDiscountAllocatedPaise: couponAllocated,
          gstRatePercent: lp.line.gstRate,
          componentMode,
        })
      : {
          discountedGrossPaise: Math.max(0, lp.lineGrossPaise - couponAllocated),
          taxablePaise: Math.max(0, lp.lineGrossPaise - couponAllocated),
          totalGstPaise: 0,
          cgstPaise: 0,
          sgstPaise: 0,
          utgstPaise: 0,
          igstPaise: 0,
        };

    taxableTotalPaise += taxResult.taxablePaise;
    gstTotalPaise += taxResult.totalGstPaise;
    cgstTotalPaise += taxResult.cgstPaise;
    sgstTotalPaise += taxResult.sgstPaise;
    utgstTotalPaise += taxResult.utgstPaise;
    igstTotalPaise += taxResult.igstPaise;

    const unitWeight = lp.line.weightGrams;
    const lineWeight = unitWeight ? unitWeight.mul(lp.line.quantity) : null;

    return {
      variantId: lp.line.variantId,
      sku: lp.line.sku,
      productSlug: lp.line.productSlug,
      productName: lp.line.productName,
      brandName: lp.line.brandName,
      variationSummary: lp.line.variationSummary,
      packageInformation: lp.line.packageInformation,
      quantity: lp.line.quantity,
      hsnCode: lp.line.hsnCode,
      gstRate: lp.line.gstRate,
      unitRegularPricePaise: lp.regularPaise,
      unitEffectivePricePaise: lp.effectivePaise,
      lineGrossPaise: lp.lineGrossPaise,
      couponDiscountAllocatedPaise: couponAllocated,
      lineDiscountedGrossPaise: taxResult.discountedGrossPaise,
      taxablePaise: taxResult.taxablePaise,
      gstPaise: taxResult.totalGstPaise,
      cgstPaise: taxResult.cgstPaise,
      sgstPaise: taxResult.sgstPaise,
      utgstPaise: taxResult.utgstPaise,
      igstPaise: taxResult.igstPaise,
      unitShippingWeightGrams: unitWeight,
      lineShippingWeightGrams: lineWeight,
    };
  });

  const discountedProductTotalPaise = Math.max(0, productSubtotalPaise - couponOutcome.discountPaise);

  // Exclusively weight-based shipping calculation across eligible items
  const shippingResult = await calculateWeightBasedShipping(
    eligibleLines.map((l) => ({
      sku: l.sku,
      quantity: l.quantity,
      unitWeightGrams: l.weightGrams,
      isPreviewFixture: l.isPreviewFixture,
    })),
    db,
  );

  const shippingChargePaise =
    shippingResult.quote.ok && shippingResult.chargeInrDecimal !== null
      ? parseInrToPaise(shippingResult.chargeInrDecimal)
      : null;

  const taxSplitConfigured = supplyType !== "UNCONFIGURED";
  const couponErrorFree = !couponCode?.trim() || !couponOutcome.summary.error;

  let taxNote: string | null = null;
  if (!allTaxConfigured) {
    taxNote = "Tax configuration (HSN code and GST rate) is incomplete for one or more items.";
  } else if (!effectiveSupplierState) {
    taxNote = "Displayed prices include GST. CGST/SGST vs IGST split activates once supplier registration state is confirmed.";
  } else if (!normalizedPosState) {
    taxNote = "Displayed prices include GST. Select your delivery state to view CGST/SGST or IGST breakdown.";
  } else {
    taxNote = "Displayed product prices include GST. Shipping tax treatment remains pending accountant confirmation.";
  }

  const commercialReady = Boolean(
    eligibleLines.length > 0
    && eligibleLines.length === lines.length
    && shippingResult.quote.ok
    && shippingChargePaise !== null
    && allTaxConfigured
    && taxSplitConfigured
    && couponErrorFree,
  );

  const finalPayablePaise =
    shippingResult.quote.ok && shippingChargePaise !== null && allTaxConfigured
      ? discountedProductTotalPaise + shippingChargePaise
      : null;

  const quoteFingerprint = [
    ...lineFinancials.map((lf) =>
      [lf.sku, lf.quantity, lf.unitEffectivePricePaise, lf.couponDiscountAllocatedPaise, lf.gstPaise].join(":"),
    ),
    couponOutcome.summary.code ?? "",
    couponOutcome.discountPaise,
    shippingResult.matchedSlab?.id ?? "",
    shippingResult.matchedSlab?.version ?? 0,
    shippingChargePaise ?? "null",
    supplyType,
    effectiveSupplierState ?? "",
    normalizedPosState ?? "",
    finalPayablePaise ?? "null",
  ].join("|");

  const quoteRevision = createHash("sha256").update(quoteFingerprint).digest("hex");

  return {
    lineFinancials,
    matchedSlab: shippingResult.matchedSlab,
    couponId: couponOutcome.couponId,
    productSubtotalPaise,
    includedSaleSavingsPaise,
    couponDiscountPaise: couponOutcome.discountPaise,
    discountedProductTotalPaise,
    taxableTotalPaise,
    gstTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    utgstTotalPaise,
    igstTotalPaise,
    shippingChargePaise,
    finalPayablePaise,
    totalShippingWeightDecimal: shippingResult.totalWeightGramsDecimal,
    quote: {
      currency: "INR",
      productSubtotal: paiseToInrString(productSubtotalPaise),
      includedSaleSavings: includedSaleSavingsPaise > 0 ? paiseToInrString(includedSaleSavingsPaise) : null,
      coupon: couponOutcome.summary,
      discountedProductTotal: paiseToInrString(discountedProductTotalPaise),
      tax: {
        inclusive: true,
        supplyType,
        componentMode,
        taxableAmount: paiseToInrString(taxableTotalPaise),
        totalGstAmount: paiseToInrString(gstTotalPaise),
        cgstAmount: paiseToInrString(cgstTotalPaise),
        sgstAmount: paiseToInrString(sgstTotalPaise),
        utgstAmount: paiseToInrString(utgstTotalPaise),
        igstAmount: paiseToInrString(igstTotalPaise),
        supplierStateCode: effectiveSupplierState,
        placeOfSupplyStateCode: normalizedPosState,
        configComplete: allTaxConfigured && taxSplitConfigured,
        note: taxNote,
      },
      shipping: shippingResult.quote,
      finalPayableAmount: finalPayablePaise !== null ? paiseToInrString(finalPayablePaise) : null,
      commercialReady,
      isPreviewFixtureQuote: allFixtures,
      quoteRevision,
    },
  };
}
