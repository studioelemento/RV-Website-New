import "server-only";
import { resolveTaxSupplyComponents, type TaxComponentMode, type TaxSupplyType } from "@shared/orders";
import { Prisma } from "@/generated/prisma/client";

export function parseInrToPaise(value: Prisma.Decimal | string | number): number {
  const str = value instanceof Prisma.Decimal ? value.toFixed(2) : String(value).trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(str);
  if (!match) {
    throw new Error(`Invalid monetary amount: ${str}`);
  }
  const sign = match[1] ? -1 : 1;
  const whole = Number(match[2]);
  const frac = Number((match[3] ?? "").padEnd(2, "0"));
  const result = sign * (whole * 100 + frac);
  if (!Number.isSafeInteger(result)) {
    throw new Error(`Monetary amount exceeds safe integer range: ${str}`);
  }
  return result;
}

export function paiseToInrString(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new Error(`Non-integer paise amount: ${paise}`);
  }
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

export function paiseToDecimal(paise: number): Prisma.Decimal {
  return new Prisma.Decimal(paiseToInrString(paise));
}

/**
 * Largest-remainder (Hamilton) allocation in integer paise so sum(allocated) === totalPaise strictly.
 */
export function allocateProRataPaise(totalPaise: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  if (totalPaise <= 0) return weights.map(() => 0);

  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (totalWeight <= 0) return weights.map(() => 0);

  const totalBig = BigInt(totalPaise);
  const weightSumBig = BigInt(totalWeight);

  const entries = weights.map((rawWeight, index) => {
    const w = BigInt(Math.max(0, rawWeight));
    const numerator = totalBig * w;
    const base = Number(numerator / weightSumBig);
    const remainder = numerator % weightSumBig;
    return { index, base, remainder };
  });

  const allocated = entries.map((e) => e.base);
  const remaining = totalPaise - allocated.reduce((a, b) => a + b, 0);

  if (remaining > 0) {
    const ranked = [...entries].sort((a, b) => {
      if (b.remainder > a.remainder) return 1;
      if (b.remainder < a.remainder) return -1;
      return a.index - b.index;
    });
    for (let i = 0; i < remaining; i++) {
      allocated[ranked[i].index] += 1;
    }
  }

  return allocated;
}

export type LineTaxExtractionResult = {
  discountedGrossPaise: number;
  taxablePaise: number;
  totalGstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  utgstPaise: number;
  igstPaise: number;
};

/**
 * Extracts taxable value and GST from a GST-inclusive amount using exact integer/BigInt arithmetic.
 * Never adds GST on top of an already tax-inclusive price.
 */
export function extractInclusiveGstPaise(params: {
  lineGrossPaise: number;
  couponDiscountAllocatedPaise: number;
  gstRatePercent: Prisma.Decimal | string | number;
  componentMode: TaxComponentMode;
}): LineTaxExtractionResult {
  const { lineGrossPaise, couponDiscountAllocatedPaise, gstRatePercent, componentMode } = params;
  const discountedGrossPaise = Math.max(0, lineGrossPaise - couponDiscountAllocatedPaise);

  const rateStr = gstRatePercent instanceof Prisma.Decimal ? gstRatePercent.toFixed(2) : String(gstRatePercent);
  const rateBps = Math.round(Number(rateStr) * 100);
  if (!Number.isFinite(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw new Error(`Invalid GST rate: ${rateStr}`);
  }

  if (discountedGrossPaise === 0 || rateBps === 0) {
    return {
      discountedGrossPaise,
      taxablePaise: discountedGrossPaise,
      totalGstPaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      utgstPaise: 0,
      igstPaise: 0,
    };
  }

  const grossBig = BigInt(discountedGrossPaise);
  const denomBig = BigInt(10000 + rateBps);
  // Half-up exact division: taxable = round(gross * 10000 / (10000 + rateBps))
  const taxableBig = (grossBig * BigInt(10000) + denomBig / BigInt(2)) / denomBig;
  const taxablePaise = Number(taxableBig);
  const totalGstPaise = discountedGrossPaise - taxablePaise;

  let cgstPaise = 0;
  let sgstPaise = 0;
  let utgstPaise = 0;
  let igstPaise = 0;

  if (componentMode === "INTRA_STATE_SGST") {
    cgstPaise = Math.floor(totalGstPaise / 2);
    sgstPaise = totalGstPaise - cgstPaise;
  } else if (componentMode === "INTRA_STATE_UTGST") {
    cgstPaise = Math.floor(totalGstPaise / 2);
    utgstPaise = totalGstPaise - cgstPaise;
  } else if (componentMode === "INTER_STATE_IGST") {
    igstPaise = totalGstPaise;
  }

  return {
    discountedGrossPaise,
    taxablePaise,
    totalGstPaise,
    cgstPaise,
    sgstPaise,
    utgstPaise,
    igstPaise,
  };
}

export function resolveConfiguredSupplierStateCode(override?: string | null): string | null {
  const candidate = override !== undefined
    ? override
    : (process.env.SUPPLIER_GST_STATE_CODE ?? process.env.PREVIEW_SUPPLIER_STATE_CODE ?? null);
  const trimmed = candidate?.trim().toUpperCase();
  if (!trimmed || !/^[A-Z]{2}$/.test(trimmed)) return null;
  return trimmed;
}

export function getTaxComponentMode(
  supplierStateCode: string | null | undefined,
  placeOfSupplyStateCode: string | null | undefined,
): { supplyType: TaxSupplyType; componentMode: TaxComponentMode } {
  return resolveTaxSupplyComponents(supplierStateCode, placeOfSupplyStateCode);
}
