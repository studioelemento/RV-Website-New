import { isValidCouponCodeFormat, normalizeCouponCode } from "./orders";

export type AdminCouponDiscountType = "FIXED" | "PERCENTAGE";

export type AdminCouponScope = "ALL" | "SELECTED_PRODUCTS" | "SELECTED_CATEGORIES";

export type AdminCouponEffectiveStatus =
  | "DRAFT"
  | "ACTIVE"
  | "SCHEDULED"
  | "EXPIRED"
  | "USAGE_LIMIT_REACHED"
  | "INACTIVE"
  | "ARCHIVED";

export type AdminCouponLifecycleAction = "ACTIVATE" | "DEACTIVATE" | "ARCHIVE" | "RESTORE";

export type AdminCouponSortKey =
  | "newest"
  | "code_asc"
  | "code_desc"
  | "usage_desc"
  | "ends_asc";

export const adminCouponLimits = {
  descriptionMax: 240,
  maxFixedDiscountInr: 100000,
  maxPercentage: 100,
  maxMinPurchaseInr: 1000000,
  maxUsageLimit: 1000000,
} as const;

export function deriveEffectiveCouponStatus(
  input: {
    isDraft: boolean;
    isActive: boolean;
    archivedAt: Date | string | null;
    startsAt: Date | string | null;
    endsAt: Date | string | null;
    usageLimit: number | null;
    usedCount: number;
    reservedOrRedeemedCount?: number;
  },
  now = new Date(),
): AdminCouponEffectiveStatus {
  if (input.archivedAt !== null) return "ARCHIVED";
  if (input.isDraft) return "DRAFT";
  if (!input.isActive) return "INACTIVE";

  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  if (endsAt && !Number.isNaN(endsAt.getTime()) && now >= endsAt) {
    return "EXPIRED";
  }

  const effectiveUsed = Math.max(input.usedCount, input.reservedOrRedeemedCount ?? 0);
  if (input.usageLimit !== null && effectiveUsed >= input.usageLimit) {
    return "USAGE_LIMIT_REACHED";
  }

  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  if (startsAt && !Number.isNaN(startsAt.getTime()) && now < startsAt) {
    return "SCHEDULED";
  }

  return "ACTIVE";
}

export function formatCouponStatusLabel(status: AdminCouponEffectiveStatus): string {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "ACTIVE":
      return "Active";
    case "SCHEDULED":
      return "Scheduled";
    case "EXPIRED":
      return "Expired";
    case "USAGE_LIMIT_REACHED":
      return "Usage limit reached";
    case "INACTIVE":
      return "Inactive";
    case "ARCHIVED":
      return "Archived";
  }
}

export function computeCouponPreview(params: {
  discountType: AdminCouponDiscountType;
  discountValue: string | number;
  maxDiscountInr: string | number | null;
  minPurchaseInr: string | number | null;
  eligibleSubtotalInr: string | number;
}): {
  eligible: boolean;
  reason: string | null;
  discountInr: string;
  finalProductTotalInr: string;
} {
  const toPaise = (v: string | number | null | undefined): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).trim());
    if (!Number.isFinite(n)) return null;
    return Math.round(n * 100);
  };
  const fmt = (paise: number) => (paise / 100).toFixed(2);

  const subtotalPaise = Math.max(0, toPaise(params.eligibleSubtotalInr) ?? 0);
  const valNum = typeof params.discountValue === "number"
    ? params.discountValue
    : Number(String(params.discountValue).trim());

  if (!Number.isFinite(valNum) || valNum <= 0) {
    return {
      eligible: false,
      reason: "Enter a positive discount value to preview savings.",
      discountInr: "0.00",
      finalProductTotalInr: fmt(subtotalPaise),
    };
  }

  const minPaise = toPaise(params.minPurchaseInr);
  if (minPaise !== null && minPaise > 0 && subtotalPaise < minPaise) {
    return {
      eligible: false,
      reason: `Eligible merchandise subtotal is below minimum ₹${fmt(minPaise)}.`,
      discountInr: "0.00",
      finalProductTotalInr: fmt(subtotalPaise),
    };
  }

  let rawDiscountPaise = 0;
  if (params.discountType === "FIXED") {
    rawDiscountPaise = Math.round(valNum * 100);
  } else {
    const rateBps = Math.round(Math.min(100, valNum) * 100);
    const totalBig = BigInt(subtotalPaise) * BigInt(rateBps);
    rawDiscountPaise = Number((totalBig + BigInt(5000)) / BigInt(10000));
  }

  const maxCapPaise = toPaise(params.maxDiscountInr);
  if (maxCapPaise !== null && maxCapPaise > 0 && rawDiscountPaise > maxCapPaise) {
    rawDiscountPaise = maxCapPaise;
  }

  const appliedPaise = Math.max(0, Math.min(rawDiscountPaise, subtotalPaise));
  return {
    eligible: true,
    reason: null,
    discountInr: fmt(appliedPaise),
    finalProductTotalInr: fmt(Math.max(0, subtotalPaise - appliedPaise)),
  };
}

export type AdminCouponSavePayload = {
  code: string;
  description: string | null;
  discountType: AdminCouponDiscountType;
  discountValue: string;
  maxDiscountInr: string | null;
  minPurchaseInr: string | null;
  isDraft: boolean;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerUsageLimit: number | null;
  scope: AdminCouponScope;
  productIds: string[];
  categoryIds: string[];
  expectedUpdatedAt?: string | null;
};

export type CouponValidationIssue = {
  field: string;
  message: string;
};

function parsePositiveInrString(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

export function validateCouponSavePayload(
  raw: AdminCouponSavePayload,
): { ok: true; data: AdminCouponSavePayload } | { ok: false; issues: CouponValidationIssue[] } {
  const issues: CouponValidationIssue[] = [];
  const code = normalizeCouponCode(typeof raw.code === "string" ? raw.code : "");
  if (!isValidCouponCodeFormat(code)) {
    issues.push({
      field: "code",
      message: "Coupon code must be 3–40 characters using A–Z, 0–9, hyphens, or underscores.",
    });
  }

  const description = typeof raw.description === "string" && raw.description.trim()
    ? raw.description.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, adminCouponLimits.descriptionMax)
    : null;
  if (description && /[<>]/.test(description)) {
    issues.push({
      field: "description",
      message: "Internal description must not contain HTML angle brackets.",
    });
  }

  const discountType: AdminCouponDiscountType = raw.discountType === "PERCENTAGE" ? "PERCENTAGE" : "FIXED";
  if (raw.discountType !== "FIXED" && raw.discountType !== "PERCENTAGE") {
    issues.push({ field: "discountType", message: "Discount type must be FIXED or PERCENTAGE." });
  }

  const parsedValue = parsePositiveInrString(raw.discountValue);
  if (parsedValue === null || parsedValue <= 0) {
    issues.push({ field: "discountValue", message: "Discount value must be a positive number with up to 2 decimal places." });
  } else if (discountType === "PERCENTAGE" && parsedValue > adminCouponLimits.maxPercentage) {
    issues.push({ field: "discountValue", message: "Percentage discount cannot exceed 100%." });
  } else if (discountType === "FIXED" && parsedValue > adminCouponLimits.maxFixedDiscountInr) {
    issues.push({
      field: "discountValue",
      message: `Fixed discount cannot exceed ₹${adminCouponLimits.maxFixedDiscountInr}.`,
    });
  }

  let normalizedMaxDiscount: string | null = null;
  if (discountType === "PERCENTAGE" && raw.maxDiscountInr !== null && String(raw.maxDiscountInr).trim() !== "") {
    const maxCap = parsePositiveInrString(raw.maxDiscountInr);
    if (maxCap === null || maxCap <= 0) {
      issues.push({ field: "maxDiscountInr", message: "Maximum discount cap must be a positive INR amount." });
    } else if (maxCap > adminCouponLimits.maxFixedDiscountInr) {
      issues.push({
        field: "maxDiscountInr",
        message: `Maximum discount cap cannot exceed ₹${adminCouponLimits.maxFixedDiscountInr}.`,
      });
    } else {
      normalizedMaxDiscount = maxCap.toFixed(2);
    }
  }

  let normalizedMinPurchase: string | null = null;
  if (raw.minPurchaseInr !== null && String(raw.minPurchaseInr).trim() !== "") {
    const minPurchase = parsePositiveInrString(raw.minPurchaseInr);
    if (minPurchase === null || minPurchase < 0) {
      issues.push({ field: "minPurchaseInr", message: "Minimum eligible subtotal must be 0 or greater." });
    } else if (minPurchase > adminCouponLimits.maxMinPurchaseInr) {
      issues.push({
        field: "minPurchaseInr",
        message: `Minimum eligible subtotal cannot exceed ₹${adminCouponLimits.maxMinPurchaseInr}.`,
      });
    } else {
      normalizedMinPurchase = minPurchase.toFixed(2);
    }
  }

  const startsAtDate = raw.startsAt ? new Date(raw.startsAt) : null;
  if (raw.startsAt && (!startsAtDate || Number.isNaN(startsAtDate.getTime()))) {
    issues.push({ field: "startsAt", message: "Enter a valid start date and time." });
  }
  const endsAtDate = raw.endsAt ? new Date(raw.endsAt) : null;
  if (raw.endsAt && (!endsAtDate || Number.isNaN(endsAtDate.getTime()))) {
    issues.push({ field: "endsAt", message: "Enter a valid expiry date and time." });
  }
  if (startsAtDate && endsAtDate && endsAtDate <= startsAtDate) {
    issues.push({ field: "endsAt", message: "Expiry date and time must be after the start date and time." });
  }

  let usageLimit: number | null = null;
  if (raw.usageLimit !== null && raw.usageLimit !== undefined) {
    if (!Number.isInteger(raw.usageLimit) || raw.usageLimit < 1 || raw.usageLimit > adminCouponLimits.maxUsageLimit) {
      issues.push({ field: "usageLimit", message: "Total usage limit must be a whole number of at least 1." });
    } else {
      usageLimit = raw.usageLimit;
    }
  }

  let perCustomerUsageLimit: number | null = null;
  if (raw.perCustomerUsageLimit !== null && raw.perCustomerUsageLimit !== undefined) {
    if (
      !Number.isInteger(raw.perCustomerUsageLimit)
      || raw.perCustomerUsageLimit < 1
      || raw.perCustomerUsageLimit > adminCouponLimits.maxUsageLimit
    ) {
      issues.push({
        field: "perCustomerUsageLimit",
        message: "Per-customer usage limit must be a whole number of at least 1.",
      });
    } else if (usageLimit !== null && raw.perCustomerUsageLimit > usageLimit) {
      issues.push({
        field: "perCustomerUsageLimit",
        message: "Per-customer limit cannot exceed the total usage limit.",
      });
    } else {
      perCustomerUsageLimit = raw.perCustomerUsageLimit;
    }
  }

  const scope: AdminCouponScope =
    raw.scope === "SELECTED_PRODUCTS" || raw.scope === "SELECTED_CATEGORIES" ? raw.scope : "ALL";
  const productIds = scope === "SELECTED_PRODUCTS" ? Array.from(new Set(raw.productIds.filter(Boolean))) : [];
  const categoryIds = scope === "SELECTED_CATEGORIES" ? Array.from(new Set(raw.categoryIds.filter(Boolean))) : [];

  if (scope === "SELECTED_PRODUCTS" && productIds.length === 0) {
    issues.push({ field: "productIds", message: "Select at least one eligible product or switch scope to All products." });
  }
  if (scope === "SELECTED_CATEGORIES" && categoryIds.length === 0) {
    issues.push({ field: "categoryIds", message: "Select at least one eligible category or switch scope to All products." });
  }

  if (issues.length > 0 || parsedValue === null) {
    return { ok: false, issues };
  }

  const isDraft = Boolean(raw.isDraft);
  const isActive = isDraft ? false : Boolean(raw.isActive);

  return {
    ok: true,
    data: {
      code,
      description,
      discountType,
      discountValue: parsedValue.toFixed(2),
      maxDiscountInr: normalizedMaxDiscount,
      minPurchaseInr: normalizedMinPurchase,
      isDraft,
      isActive,
      startsAt: startsAtDate ? startsAtDate.toISOString() : null,
      endsAt: endsAtDate ? endsAtDate.toISOString() : null,
      usageLimit,
      perCustomerUsageLimit,
      scope,
      productIds,
      categoryIds,
      expectedUpdatedAt: raw.expectedUpdatedAt ?? null,
    },
  };
}

export type AdminCouponOptionRef = {
  id: string;
  label: string;
  slug: string;
};

export type AdminCouponListItemDto = {
  id: string;
  code: string;
  description: string | null;
  discountType: AdminCouponDiscountType;
  discountValue: string;
  maxDiscountInr: string | null;
  minPurchaseInr: string | null;
  scope: AdminCouponScope;
  eligibleProductCount: number;
  eligibleCategoryCount: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerUsageLimit: number | null;
  reservedCount: number;
  completedCount: number;
  releasedCount: number;
  usedCount: number;
  isDraft: boolean;
  isActive: boolean;
  archivedAt: string | null;
  effectiveStatus: AdminCouponEffectiveStatus;
  updatedAt: string;
  createdAt: string;
};

export type AdminCouponDetailDto = AdminCouponListItemDto & {
  productIds: string[];
  categoryIds: string[];
  products: AdminCouponOptionRef[];
  categories: AdminCouponOptionRef[];
  canEditCode: boolean;
};

export type AdminCouponRedemptionItemDto = {
  id: string;
  orderReference: string;
  orderStatus: string;
  paymentStatus: string;
  redemptionStatus: "APPLIED" | "REDEEMED" | "RELEASED";
  discountAmountInr: string;
  customerLabel: string;
  customerEmailMasked: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminCouponUsageReportDto = {
  coupon: AdminCouponDetailDto;
  summary: {
    usageLimit: number | null;
    perCustomerUsageLimit: number | null;
    reservedCount: number;
    completedCount: number;
    releasedCount: number;
    remainingAvailableUsage: number | null;
    confirmedDiscountTotalInr: string;
    reservedDiscountTotalInr: string;
  };
  redemptions: AdminCouponRedemptionItemDto[];
  orderNavigationLimitation: string;
};

export type AdminCouponStatsDto = {
  total: number;
  active: number;
  scheduled: number;
  draft: number;
  expired: number;
  inactive: number;
  archived: number;
};

export type AdminCouponListResponseDto = {
  items: AdminCouponListItemDto[];
  stats: AdminCouponStatsDto;
  availableProducts: { id: string; name: string; slug: string; publication: string }[];
  availableCategories: { id: string; name: string; slug: string }[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
