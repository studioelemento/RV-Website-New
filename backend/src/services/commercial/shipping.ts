import "server-only";
import type { PublicShippingCalculation } from "@shared/orders";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";
import { Prisma } from "@/generated/prisma/client";

export type ShippingLineInput = {
  sku: string;
  quantity: number;
  unitWeightGrams: Prisma.Decimal | null;
  isPreviewFixture: boolean;
};

export type ShippingSlabRecord = {
  id: string;
  label: string | null;
  minWeightGrams: number;
  maxWeightGrams: number;
  chargeInr: Prisma.Decimal;
  isActive: boolean;
  isPreviewFixture: boolean;
  version: number;
};

export type SlabOverlapIssue = {
  firstSlabId: string;
  secondSlabId: string;
  overlapStartGrams: number;
  overlapEndGrams: number;
};

export type SlabGapIssue = {
  gapStartGrams: number;
  gapEndGrams: number;
};

export type ShippingSlabDiagnostic = {
  valid: boolean;
  overlaps: SlabOverlapIssue[];
  gaps: SlabGapIssue[];
};

/**
 * Inspects a set of slabs (typically active slabs) for overlaps and range gaps across 0 g upwards.
 */
export function analyzeShippingWeightSlabs(slabs: readonly ShippingSlabRecord[]): ShippingSlabDiagnostic {
  const sorted = [...slabs].sort((a, b) =>
    a.minWeightGrams !== b.minWeightGrams
      ? a.minWeightGrams - b.minWeightGrams
      : a.maxWeightGrams - b.maxWeightGrams,
  );

  const overlaps: SlabOverlapIssue[] = [];
  const gaps: SlabGapIssue[] = [];

  if (sorted.length > 0 && sorted[0].minWeightGrams > 0) {
    gaps.push({ gapStartGrams: 0, gapEndGrams: sorted[0].minWeightGrams - 1 });
  }

  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.minWeightGrams > a.maxWeightGrams) break;
      overlaps.push({
        firstSlabId: a.id,
        secondSlabId: b.id,
        overlapStartGrams: Math.max(a.minWeightGrams, b.minWeightGrams),
        overlapEndGrams: Math.min(a.maxWeightGrams, b.maxWeightGrams),
      });
    }
  }

  let coveredMax = sorted.length > 0 ? sorted[0].maxWeightGrams : -1;
  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next.minWeightGrams > coveredMax + 1) {
      gaps.push({ gapStartGrams: coveredMax + 1, gapEndGrams: next.minWeightGrams - 1 });
    }
    if (next.maxWeightGrams > coveredMax) {
      coveredMax = next.maxWeightGrams;
    }
  }

  return {
    valid: overlaps.length === 0,
    overlaps,
    gaps,
  };
}

/**
 * Validates candidate slab bounds before creation or activation inside a transaction,
 * blocking overlapping active ranges or non-whole-gram/invalid boundaries.
 */
export async function validateShippingSlabWrite(
  candidate: {
    id?: string;
    minWeightGrams: number;
    maxWeightGrams: number;
    chargeInr: Prisma.Decimal;
    isActive: boolean;
    isPreviewFixture: boolean;
  },
  db: CartDb = getPrisma(),
): Promise<{ ok: true; gaps: SlabGapIssue[] } | { ok: false; code: string; message: string }> {
  if (!Number.isInteger(candidate.minWeightGrams) || candidate.minWeightGrams < 0) {
    return { ok: false, code: "INVALID_SLAB_BOUNDS", message: "Minimum weight must be a non-negative whole number in grams." };
  }
  if (!Number.isInteger(candidate.maxWeightGrams) || candidate.maxWeightGrams < candidate.minWeightGrams) {
    return { ok: false, code: "INVALID_SLAB_BOUNDS", message: "Maximum weight must be a whole number greater than or equal to minimum weight." };
  }
  if (candidate.chargeInr.lessThan(0)) {
    return { ok: false, code: "INVALID_SLAB_CHARGE", message: "Shipping charge must be zero or positive." };
  }

  const existing = await db.shippingWeightSlab.findMany({
    where: {
      isActive: true,
      isPreviewFixture: candidate.isPreviewFixture,
      ...(candidate.id ? { id: { not: candidate.id } } : {}),
    },
    orderBy: [{ minWeightGrams: "asc" }, { maxWeightGrams: "asc" }],
  });

  if (!candidate.isActive) {
    const diag = analyzeShippingWeightSlabs(existing);
    return { ok: true, gaps: diag.gaps };
  }

  const combined: ShippingSlabRecord[] = [
    ...existing,
    {
      id: candidate.id ?? "__candidate__",
      label: null,
      minWeightGrams: candidate.minWeightGrams,
      maxWeightGrams: candidate.maxWeightGrams,
      chargeInr: candidate.chargeInr,
      isActive: true,
      isPreviewFixture: candidate.isPreviewFixture,
      version: 1,
    },
  ];
  const diag = analyzeShippingWeightSlabs(combined);
  if (diag.overlaps.length > 0) {
    const o = diag.overlaps[0];
    return {
      ok: false,
      code: "SHIPPING_SLAB_OVERLAP",
      message: `Weight slab overlaps existing active range at ${o.overlapStartGrams}–${o.overlapEndGrams} g.`,
    };
  }
  return { ok: true, gaps: diag.gaps };
}

export type ShippingCalculationOutcome = {
  quote: PublicShippingCalculation;
  matchedSlab: ShippingSlabRecord | null;
  totalWeightGramsDecimal: Prisma.Decimal;
  chargeInrDecimal: Prisma.Decimal | null;
};

/**
 * Calculates shipping strictly from combined shipment weight across all items and active ShippingWeightSlab rows.
 * Destination PIN, state, zone, courier, and free-shipping thresholds are NEVER consulted.
 */
export async function calculateWeightBasedShipping(
  lines: readonly ShippingLineInput[],
  db: CartDb = getPrisma(),
): Promise<ShippingCalculationOutcome> {
  if (lines.length === 0) {
    return {
      matchedSlab: null,
      totalWeightGramsDecimal: new Prisma.Decimal(0),
      chargeInrDecimal: null,
      quote: {
        ok: false,
        calculationMethod: "WEIGHT_SLAB_ONLY",
        totalWeightGrams: "0.00",
        matchedSlab: null,
        chargeInr: null,
        errorCode: "EMPTY_SELECTION",
        errorMessage: "Shipping cannot be calculated for an empty selection.",
      },
    };
  }

  let totalWeight = new Prisma.Decimal(0);
  let allFixtures = true;

  for (const line of lines) {
    if (!line.isPreviewFixture) allFixtures = false;
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      return {
        matchedSlab: null,
        totalWeightGramsDecimal: new Prisma.Decimal(0),
        chargeInrDecimal: null,
        quote: {
          ok: false,
          calculationMethod: "WEIGHT_SLAB_ONLY",
          totalWeightGrams: "0.00",
          matchedSlab: null,
          chargeInr: null,
          errorCode: "INVALID_QUANTITY",
          errorMessage: `Invalid item quantity for SKU ${line.sku}.`,
        },
      };
    }
    if (!line.unitWeightGrams || !line.unitWeightGrams.greaterThan(0)) {
      return {
        matchedSlab: null,
        totalWeightGramsDecimal: new Prisma.Decimal(0),
        chargeInrDecimal: null,
        quote: {
          ok: false,
          calculationMethod: "WEIGHT_SLAB_ONLY",
          totalWeightGrams: "0.00",
          matchedSlab: null,
          chargeInr: null,
          errorCode: "SHIPPING_WEIGHT_MISSING",
          errorMessage: `Shipping weight is not configured for SKU ${line.sku}. Order placement is blocked.`,
        },
      };
    }
    totalWeight = totalWeight.add(line.unitWeightGrams.mul(line.quantity));
  }

  // Isolate fixture shipping slabs strictly to fixture items; genuine items only ever read genuine slabs.
  const activeSlabs = await db.shippingWeightSlab.findMany({
    where: {
      isActive: true,
      isPreviewFixture: allFixtures,
    },
    orderBy: [{ minWeightGrams: "asc" }, { maxWeightGrams: "asc" }],
  });

  const diag = analyzeShippingWeightSlabs(activeSlabs);
  if (diag.overlaps.length > 0) {
    return {
      matchedSlab: null,
      totalWeightGramsDecimal: totalWeight,
      chargeInrDecimal: null,
      quote: {
        ok: false,
        calculationMethod: "WEIGHT_SLAB_ONLY",
        totalWeightGrams: totalWeight.toFixed(2),
        matchedSlab: null,
        chargeInr: null,
        errorCode: "SHIPPING_CONFIGURATION_CONFLICT",
        errorMessage: "Shipping configuration contains overlapping active weight slabs.",
      },
    };
  }

  const matching = activeSlabs.filter(
    (slab) =>
      totalWeight.greaterThanOrEqualTo(slab.minWeightGrams)
      && totalWeight.lessThanOrEqualTo(slab.maxWeightGrams),
  );

  if (matching.length > 1) {
    return {
      matchedSlab: null,
      totalWeightGramsDecimal: totalWeight,
      chargeInrDecimal: null,
      quote: {
        ok: false,
        calculationMethod: "WEIGHT_SLAB_ONLY",
        totalWeightGrams: totalWeight.toFixed(2),
        matchedSlab: null,
        chargeInr: null,
        errorCode: "SHIPPING_CONFIGURATION_CONFLICT",
        errorMessage: "Multiple shipping weight slabs matched this shipment weight.",
      },
    };
  }

  if (matching.length === 0) {
    return {
      matchedSlab: null,
      totalWeightGramsDecimal: totalWeight,
      chargeInrDecimal: null,
      quote: {
        ok: false,
        calculationMethod: "WEIGHT_SLAB_ONLY",
        totalWeightGrams: totalWeight.toFixed(2),
        matchedSlab: null,
        chargeInr: null,
        errorCode: "SHIPPING_SLAB_UNAVAILABLE",
        errorMessage: `No active weight-based shipping rate is configured for ${totalWeight.toFixed(0)} g.`,
      },
    };
  }

  const matched = matching[0];
  return {
    matchedSlab: matched,
    totalWeightGramsDecimal: totalWeight,
    chargeInrDecimal: matched.chargeInr,
    quote: {
      ok: true,
      calculationMethod: "WEIGHT_SLAB_ONLY",
      totalWeightGrams: totalWeight.toFixed(2),
      matchedSlab: {
        minWeightGrams: matched.minWeightGrams,
        maxWeightGrams: matched.maxWeightGrams,
        chargeInr: matched.chargeInr.toFixed(2),
        label: matched.label,
        isPreviewFixture: matched.isPreviewFixture,
      },
      chargeInr: matched.chargeInr.toFixed(2),
      errorCode: null,
      errorMessage: null,
    },
  };
}
