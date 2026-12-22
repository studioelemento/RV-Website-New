import "server-only";
import { normalizeIndianMobile } from "@shared/checkout";
import { isValidCouponCodeFormat, normalizeCouponCode, type PublicCouponSummary } from "@shared/orders";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";
import { allocateProRataPaise, paiseToInrString, parseInrToPaise } from "./tax";

export type CouponLineContext = {
  variantId: string;
  productId: string;
  categoryIds: readonly string[];
  lineGrossPaise: number;
  isPreviewFixture: boolean;
};

export type CouponResolutionOutcome = {
  summary: PublicCouponSummary;
  couponId: string | null;
  discountPaise: number;
  lineAllocationsPaise: number[];
};

export async function resolveCouponDiscount(params: {
  rawCode: string | null | undefined;
  lines: readonly CouponLineContext[];
  customerIdentity?: { email?: string | null; mobile?: string | null };
  db?: CartDb;
  now?: Date;
  lockCoupon?: boolean;
}): Promise<CouponResolutionOutcome> {
  const { rawCode, lines, customerIdentity, db = getPrisma(), now = new Date(), lockCoupon = false } = params;
  const zeroAlloc = lines.map(() => 0);

  if (!rawCode || !rawCode.trim()) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: null,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: null,
      },
    };
  }

  const normalized = normalizeCouponCode(rawCode);
  if (!isValidCouponCodeFormat(normalized)) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: normalized,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: "Enter a valid coupon code.",
      },
    };
  }

  if (lockCoupon && "$queryRaw" in db) {
    await db.$queryRaw`SELECT id FROM Coupon WHERE code = ${normalized} FOR UPDATE`;
  }

  const coupon = await db.coupon.findUnique({
    where: { code: normalized },
    include: {
      products: { select: { productId: true } },
      categories: { select: { categoryId: true } },
    },
  });

  if (!coupon) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: normalized,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${normalized}" was not found.`,
      },
    };
  }

  const allFixtures = lines.length > 0 && lines.every((l) => l.isPreviewFixture);
  if (coupon.isPreviewFixture && !allFixtures) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: "This preview coupon can only be used with isolated preview fixture items.",
      },
    };
  }

  if (coupon.archivedAt !== null) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${coupon.code}" has been archived and can no longer be used.`,
      },
    };
  }

  if (coupon.isDraft || !coupon.isActive) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${coupon.code}" is not active.`,
      },
    };
  }

  if (coupon.startsAt && now < coupon.startsAt) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${coupon.code}" is not active yet.`,
      },
    };
  }

  if (coupon.endsAt && now >= coupon.endsAt) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${coupon.code}" has expired.`,
      },
    };
  }

  if (coupon.usageLimit !== null) {
    const activeOrRedeemed = await db.couponRedemption.count({
      where: {
        couponId: coupon.id,
        status: { in: ["APPLIED", "REDEEMED"] },
      },
    });
    if (activeOrRedeemed >= coupon.usageLimit) {
      return {
        couponId: null,
        discountPaise: 0,
        lineAllocationsPaise: zeroAlloc,
        summary: {
          applied: false,
          code: coupon.code,
          discountType: null,
          discountAmount: "0.00",
          description: null,
          message: null,
          error: `Coupon "${coupon.code}" has reached its maximum usage limit.`,
        },
      };
    }
  }

  if (coupon.perCustomerUsageLimit !== null) {
    const normalizedEmail = customerIdentity?.email?.trim().toLowerCase() || null;
    const normalizedMobile = normalizeIndianMobile(customerIdentity?.mobile ?? "");
    const identityClauses = [
      ...(normalizedEmail
        ? [{ customerEmailNormalized: normalizedEmail }, { order: { customerEmail: normalizedEmail } }]
        : []),
      ...(normalizedMobile
        ? [{ customerMobileNormalized: normalizedMobile }, { order: { customerMobile: normalizedMobile } }]
        : []),
    ];
    if (identityClauses.length > 0) {
      const customerUsedCount = await db.couponRedemption.count({
        where: {
          couponId: coupon.id,
          status: { in: ["APPLIED", "REDEEMED"] },
          OR: identityClauses,
        },
      });
      if (customerUsedCount >= coupon.perCustomerUsageLimit) {
        return {
          couponId: null,
          discountPaise: 0,
          lineAllocationsPaise: zeroAlloc,
          summary: {
            applied: false,
            code: coupon.code,
            discountType: null,
            discountAmount: "0.00",
            description: null,
            message: null,
            error: `Coupon "${coupon.code}" has reached its per-customer usage limit (${coupon.perCustomerUsageLimit}).`,
          },
        };
      }
    }
  }

  const allowedProductIds = new Set(coupon.products.map((p) => p.productId));
  const allowedCategoryIds = new Set(coupon.categories.map((c) => c.categoryId));
  const hasEligibilityFilter = allowedProductIds.size > 0 || allowedCategoryIds.size > 0;

  const eligibleWeights = lines.map((line) => {
    if (!hasEligibilityFilter) return line.lineGrossPaise;
    const matchesProduct = allowedProductIds.has(line.productId);
    const matchesCategory = line.categoryIds.some((cid) => allowedCategoryIds.has(cid));
    return matchesProduct || matchesCategory ? line.lineGrossPaise : 0;
  });

  const eligibleSubtotalPaise = eligibleWeights.reduce((sum, w) => sum + w, 0);
  if (eligibleSubtotalPaise <= 0) {
    return {
      couponId: null,
      discountPaise: 0,
      lineAllocationsPaise: zeroAlloc,
      summary: {
        applied: false,
        code: coupon.code,
        discountType: null,
        discountAmount: "0.00",
        description: null,
        message: null,
        error: `Coupon "${coupon.code}" does not apply to the selected items.`,
      },
    };
  }

  if (coupon.minPurchaseInr !== null) {
    const minPurchasePaise = parseInrToPaise(coupon.minPurchaseInr);
    if (eligibleSubtotalPaise < minPurchasePaise) {
      const shortfallPaise = minPurchasePaise - eligibleSubtotalPaise;
      return {
        couponId: null,
        discountPaise: 0,
        lineAllocationsPaise: zeroAlloc,
        summary: {
          applied: false,
          code: coupon.code,
          discountType: null,
          discountAmount: "0.00",
          description: null,
          message: null,
          error: `Minimum eligible order value of ₹${paiseToInrString(minPurchasePaise)} required for "${coupon.code}" (add ₹${paiseToInrString(shortfallPaise)} more).`,
        },
      };
    }
  }

  let rawDiscountPaise = 0;
  if (coupon.discountType === "FIXED") {
    rawDiscountPaise = parseInrToPaise(coupon.discountValue);
  } else {
    // PERCENTAGE: discountValue is percentage 0..100 with up to 2 decimals -> bps = round(pct * 100)
    const rateBps = Math.round(Number(coupon.discountValue.toFixed(2)) * 100);
    const totalBig = BigInt(eligibleSubtotalPaise) * BigInt(rateBps);
    rawDiscountPaise = Number((totalBig + BigInt(5000)) / BigInt(10000));
  }

  if (coupon.maxDiscountInr !== null) {
    const maxCapPaise = parseInrToPaise(coupon.maxDiscountInr);
    if (rawDiscountPaise > maxCapPaise) {
      rawDiscountPaise = maxCapPaise;
    }
  }

  const finalDiscountPaise = Math.max(0, Math.min(rawDiscountPaise, eligibleSubtotalPaise));
  const lineAllocationsPaise = allocateProRataPaise(finalDiscountPaise, eligibleWeights);

  return {
    couponId: coupon.id,
    discountPaise: finalDiscountPaise,
    lineAllocationsPaise,
    summary: {
      applied: true,
      code: coupon.code,
      discountType: coupon.discountType,
      discountAmount: paiseToInrString(finalDiscountPaise),
      description: coupon.description ?? null,
      message: `Coupon "${coupon.code}" applied (₹${paiseToInrString(finalDiscountPaise)} off products).`,
      error: null,
    },
  };
}
