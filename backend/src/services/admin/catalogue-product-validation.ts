import "server-only";
import { sanitizeRichTextHtml } from "@shared/rich-text";
import {
  isValidCatalogueSlug,
  isValidHsnCode,
  isValidSkuCode,
  maxProductGalleryImages,
  maxVariableCombinations,
  normalizeCatalogueSlug,
  type AdminProductEditorTab,
  type AdminProductPurchaseReadinessDto,
  type AdminProductSavePayload,
} from "@shared/admin-catalogue";
import { catalogueCombinationKey } from "@/services/catalogue/variants";
import { resolveCatalogueMediaUrl } from "@/services/catalogue/media";
import type { CatalogueMediaSource } from "@/generated/prisma/client";

export type ProductValidationIssue = {
  tab: AdminProductEditorTab;
  field: string;
  message: string;
};

export function parseNonNegativeDecimal(raw: string, allowZero = true): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return Number.NaN;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || (!allowZero && num <= 0)) return Number.NaN;
  return num;
}

export function evaluatePurchaseReadiness(input: {
  publication: string;
  visibility: string;
  hsnCode: string;
  gstRate: string;
  variants: {
    sku: string;
    isActive: boolean;
    regularPrice: string;
    salePrice: string;
    saleStartsAt: string;
    saleEndsAt: string;
    manageStock: boolean;
    allowBackorders: boolean;
    stockQuantity: number | null;
    weightGrams: string;
    lengthMm: string;
    widthMm: string;
    heightMm: string;
  }[];
  hasMatchingShippingSlab?: boolean;
}): AdminProductPurchaseReadinessDto {
  const reasons: string[] = [];

  if (input.publication !== "PUBLISHED" || input.visibility !== "VISIBLE") {
    reasons.push("Product must be Published and Visible in catalogue.");
  }
  if (!input.hsnCode.trim() || !isValidHsnCode(input.hsnCode)) {
    reasons.push("Valid 4, 6, or 8-digit HSN code is required.");
  }
  const gst = parseNonNegativeDecimal(input.gstRate, true);
  if (gst === null || Number.isNaN(gst) || gst < 0 || gst > 100) {
    reasons.push("Valid GST rate (0–100%) is required.");
  }

  const activeVariants = input.variants.filter((v) => v.isActive);
  if (activeVariants.length === 0) {
    reasons.push("At least one active SKU variant is required.");
  }

  for (const v of activeVariants) {
    const reg = parseNonNegativeDecimal(v.regularPrice, false);
    if (reg === null || Number.isNaN(reg)) {
      reasons.push(`SKU ${v.sku || "(unnamed)"} requires a positive Regular Price.`);
    }
    if (!v.manageStock || v.stockQuantity === null) {
      reasons.push(`SKU ${v.sku || "(unnamed)"} requires stock management enabled with an initial stock count.`);
    } else if (v.stockQuantity <= 0 && !v.allowBackorders) {
      reasons.push(`SKU ${v.sku || "(unnamed)"} has zero stock and backorders disabled.`);
    }
    const wg = parseNonNegativeDecimal(v.weightGrams, false);
    const l = parseNonNegativeDecimal(v.lengthMm, false);
    const w = parseNonNegativeDecimal(v.widthMm, false);
    const h = parseNonNegativeDecimal(v.heightMm, false);
    if (
      wg === null || Number.isNaN(wg) ||
      l === null || Number.isNaN(l) ||
      w === null || Number.isNaN(w) ||
      h === null || Number.isNaN(h)
    ) {
      reasons.push(`SKU ${v.sku || "(unnamed)"} requires positive weight (g) and package dimensions (mm).`);
    }
  }

  if (input.hasMatchingShippingSlab === false) {
    reasons.push("No active weight-based ShippingWeightSlab matches one or more variant shipment weights.");
  }

  return { ready: reasons.length === 0, reasons };
}

export function validateProductSavePayload(
  payload: AdminProductSavePayload,
):
  | {
      ok: true;
      normalizedSlug: string;
      sanitizedDescription: string | null;
      sanitizedSupportingDescription: string | null;
      combinationKeys: string[];
    }
  | { ok: false; issues: ProductValidationIssue[] } {
  const issues: ProductValidationIssue[] = [];

  const name = payload.name?.trim() ?? "";
  if (name.length < 2 || name.length > 200) {
    issues.push({ tab: "general", field: "name", message: "Product name must be 2–200 characters." });
  }

  const normalizedSlug = normalizeCatalogueSlug(payload.slug?.trim() || name);
  if (!isValidCatalogueSlug(normalizedSlug)) {
    issues.push({ tab: "general", field: "slug", message: "Product slug must contain lowercase letters, numbers, and hyphens only." });
  }
  if (normalizedSlug.startsWith("preview-fixture-")) {
    issues.push({ tab: "general", field: "slug", message: "Slugs starting with 'preview-fixture-' are reserved for automated test fixtures." });
  }

  if (!payload.brandId?.trim()) {
    issues.push({ tab: "general", field: "brandId", message: "Select a valid brand." });
  }

  if (payload.type !== "SIMPLE" && payload.type !== "VARIABLE") {
    issues.push({ tab: "general", field: "type", message: "Product type must be SIMPLE or VARIABLE." });
  }

  if (payload.publication !== "DRAFT" && payload.publication !== "PUBLISHED" && payload.publication !== "ARCHIVED") {
    issues.push({ tab: "general", field: "publication", message: "Invalid publication status." });
  }

  if (payload.visibility !== "VISIBLE" && payload.visibility !== "HIDDEN") {
    issues.push({ tab: "general", field: "visibility", message: "Invalid visibility status." });
  }

  if (payload.publication === "PUBLISHED" && (!Array.isArray(payload.categoryIds) || payload.categoryIds.length === 0)) {
    issues.push({ tab: "general", field: "categoryIds", message: "Published products must belong to at least one category." });
  }

  if (!Number.isInteger(payload.featuredOrder) || payload.featuredOrder < 0) {
    issues.push({ tab: "general", field: "featuredOrder", message: "Featured display priority must be a non-negative integer." });
  }

  if ((payload.packageInformation?.trim().length ?? 0) > 240) {
    issues.push({ tab: "general", field: "packageInformation", message: "Package information must not exceed 240 characters." });
  }

  for (let i = 0; i < (payload.specifications?.length ?? 0); i += 1) {
    const spec = payload.specifications[i];
    if (!spec.label.trim() || !spec.value.trim()) {
      issues.push({ tab: "general", field: `specifications.${i}`, message: "Each specification row requires both a label and value." });
    }
  }

  // Content tab
  if ((payload.shortDescription?.trim().length ?? 0) > 500) {
    issues.push({ tab: "content", field: "shortDescription", message: "Summary text must not exceed 500 characters." });
  }
  if ((payload.shortDescriptionItems?.length ?? 0) > 20) {
    issues.push({ tab: "content", field: "shortDescriptionItems", message: "Short description supports up to 20 bullet points." });
  }
  for (let i = 0; i < (payload.shortDescriptionItems?.length ?? 0); i += 1) {
    const content = payload.shortDescriptionItems[i].content.trim();
    if (!content) {
      issues.push({ tab: "content", field: `shortDescriptionItems.${i}`, message: "Remove or fill blank short-description bullets." });
    } else if (content.length > 500) {
      issues.push({ tab: "content", field: `shortDescriptionItems.${i}`, message: "Each bullet point must not exceed 500 characters." });
    }
  }

  const sanitizedDescription = sanitizeRichTextHtml(payload.description);
  const sanitizedSupportingDescription = sanitizeRichTextHtml(payload.supportingContent?.description);

  if (payload.supportingContent?.enabled) {
    if ((payload.supportingContent.heading?.trim().length ?? 0) > 200) {
      issues.push({ tab: "content", field: "supportingContent.heading", message: "Supporting heading must not exceed 200 characters." });
    }
    if (payload.supportingContent.imageKey) {
      const src = (payload.supportingContent.imageSource ?? (payload.supportingContent.imageKey.startsWith("/") ? "WEBSITE_PUBLIC" : "BACKEND_MEDIA")) as CatalogueMediaSource;
      if (!resolveCatalogueMediaUrl(src, payload.supportingContent.imageKey)) {
        issues.push({ tab: "content", field: "supportingContent.imageKey", message: "Invalid supporting image media key." });
      }
    }
  }

  // Media tab
  if ((payload.images?.length ?? 0) > maxProductGalleryImages) {
    issues.push({ tab: "media", field: "images", message: `Maximum ${maxProductGalleryImages} gallery images allowed per product.` });
  }
  const seenKeys = new Set<string>();
  for (let i = 0; i < (payload.images?.length ?? 0); i += 1) {
    const img = payload.images[i];
    if (!resolveCatalogueMediaUrl(img.source as CatalogueMediaSource, img.storageKey)) {
      issues.push({ tab: "media", field: `images.${i}`, message: `Invalid image source/storageKey at position ${i + 1}.` });
    }
    if (seenKeys.has(img.storageKey)) {
      issues.push({ tab: "media", field: `images.${i}`, message: "Duplicate image in product gallery." });
    }
    seenKeys.add(img.storageKey);
  }

  // Pricing & Taxation
  if (payload.hsnCode?.trim() && !isValidHsnCode(payload.hsnCode)) {
    issues.push({ tab: "pricing", field: "hsnCode", message: "HSN code must be 4, 6, or 8 numeric digits." });
  }
  const gstVal = parseNonNegativeDecimal(payload.gstRate ?? "", true);
  if (Number.isNaN(gstVal) || (gstVal !== null && (gstVal < 0 || gstVal > 100))) {
    issues.push({ tab: "pricing", field: "gstRate", message: "GST rate must be between 0 and 100%." });
  }

  // Variants, Combinations, Per-SKU Pricing & Shipping
  const variants = payload.variants ?? [];
  if (variants.length === 0) {
    issues.push({
      tab: payload.type === "VARIABLE" ? "variations" : "pricing",
      field: "variants",
      message: "At least one SKU record is required.",
    });
  }
  if (payload.type === "SIMPLE" && variants.length > 1) {
    issues.push({ tab: "variations", field: "variants", message: "Simple products support exactly one canonical SKU." });
  }
  if (variants.length > maxVariableCombinations) {
    issues.push({ tab: "variations", field: "variants", message: `Maximum ${maxVariableCombinations} variants supported per product.` });
  }

  const seenSkus = new Set<string>();
  const seenCombos = new Set<string>();
  const combinationKeys: string[] = [];

  for (let i = 0; i < variants.length; i += 1) {
    const v = variants[i];
    const cleanSku = v.sku.trim();
    const variantTab: AdminProductEditorTab = payload.type === "VARIABLE" ? "variations" : "pricing";

    if (!isValidSkuCode(cleanSku)) {
      issues.push({ tab: variantTab, field: `variants.${i}.sku`, message: `Variant ${i + 1}: SKU must be 2–100 alphanumeric characters (._- allowed).` });
    } else if (seenSkus.has(cleanSku.toUpperCase())) {
      issues.push({ tab: variantTab, field: `variants.${i}.sku`, message: `Duplicate SKU "${cleanSku}" within product.` });
    }
    seenSkus.add(cleanSku.toUpperCase());

    const regPrice = parseNonNegativeDecimal(v.regularPrice ?? "", false);
    if (Number.isNaN(regPrice)) {
      issues.push({ tab: variantTab, field: `variants.${i}.regularPrice`, message: `SKU ${cleanSku || i + 1}: Regular price must be a positive INR amount.` });
    }
    if (payload.publication === "PUBLISHED" && regPrice === null && v.isActive) {
      // Allowed for unpriced showcase items only if purchaseEnabled is false, or require positive price? Existing genuine products all have prices. Allow null in drafts; require valid number if entered.
    }

    const salePrice = parseNonNegativeDecimal(v.salePrice ?? "", true);
    if (Number.isNaN(salePrice)) {
      issues.push({ tab: variantTab, field: `variants.${i}.salePrice`, message: `SKU ${cleanSku || i + 1}: Sale price must be non-negative INR.` });
    } else if (salePrice !== null && regPrice !== null && !Number.isNaN(regPrice) && salePrice > regPrice) {
      issues.push({ tab: variantTab, field: `variants.${i}.salePrice`, message: `SKU ${cleanSku || i + 1}: Sale price cannot exceed regular price.` });
    }

    const startDt = v.saleStartsAt?.trim() ? new Date(v.saleStartsAt) : null;
    const endDt = v.saleEndsAt?.trim() ? new Date(v.saleEndsAt) : null;
    if (startDt && Number.isNaN(startDt.getTime())) {
      issues.push({ tab: variantTab, field: `variants.${i}.saleStartsAt`, message: `SKU ${cleanSku || i + 1}: Invalid sale start date.` });
    }
    if (endDt && Number.isNaN(endDt.getTime())) {
      issues.push({ tab: variantTab, field: `variants.${i}.saleEndsAt`, message: `SKU ${cleanSku || i + 1}: Invalid sale end date.` });
    }
    if (startDt && endDt && !Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime()) && startDt >= endDt) {
      issues.push({ tab: variantTab, field: `variants.${i}.saleEndsAt`, message: `SKU ${cleanSku || i + 1}: Sale end time must be after sale start time.` });
    }

    if (v.lowStockThreshold !== null && (!Number.isInteger(v.lowStockThreshold) || v.lowStockThreshold < 0)) {
      issues.push({ tab: "inventory", field: `variants.${i}.lowStockThreshold`, message: `SKU ${cleanSku || i + 1}: Low-stock threshold must be a non-negative integer.` });
    }
    if (v.maxOrderQuantity !== null && (!Number.isInteger(v.maxOrderQuantity) || v.maxOrderQuantity < 1 || v.maxOrderQuantity > 50)) {
      issues.push({ tab: variantTab, field: `variants.${i}.maxOrderQuantity`, message: `SKU ${cleanSku || i + 1}: Max order quantity must be between 1 and 50.` });
    }

    const weight = parseNonNegativeDecimal(v.weightGrams ?? "", false);
    const l = parseNonNegativeDecimal(v.lengthMm ?? "", false);
    const w = parseNonNegativeDecimal(v.widthMm ?? "", false);
    const h = parseNonNegativeDecimal(v.heightMm ?? "", false);
    if (Number.isNaN(weight)) {
      issues.push({ tab: "shipping", field: `variants.${i}.weightGrams`, message: `SKU ${cleanSku || i + 1}: Shipment weight must be positive grams.` });
    }
    if (Number.isNaN(l) || Number.isNaN(w) || Number.isNaN(h)) {
      issues.push({ tab: "shipping", field: `variants.${i}.dimensions`, message: `SKU ${cleanSku || i + 1}: Package dimensions must be positive mm.` });
    }

    // Combination key verification
    if (payload.type === "SIMPLE") {
      combinationKeys.push(catalogueCombinationKey([]));
    } else {
      if (!v.selections || v.selections.length === 0) {
        issues.push({ tab: "variations", field: `variants.${i}.selections`, message: `SKU ${cleanSku || i + 1}: Variable SKU must select option values.` });
        combinationKeys.push("");
      } else {
        try {
          const comboKey = catalogueCombinationKey(
            v.selections.map((s) => ({ attribute: s.attributeKey, value: s.valueKey })),
          );
          if (seenCombos.has(comboKey)) {
            issues.push({ tab: "variations", field: `variants.${i}.selections`, message: `Duplicate variation combination on SKU "${cleanSku}".` });
          }
          seenCombos.add(comboKey);
          combinationKeys.push(comboKey);
        } catch (err) {
          issues.push({ tab: "variations", field: `variants.${i}.selections`, message: (err as Error).message });
          combinationKeys.push("");
        }
      }
    }
  }

  // SEO tab
  const seo = payload.seo;
  if ((seo?.title?.trim().length ?? 0) > 180) {
    issues.push({ tab: "seo", field: "seo.title", message: "SEO title must not exceed 180 characters." });
  }
  if ((seo?.description?.trim().length ?? 0) > 320) {
    issues.push({ tab: "seo", field: "seo.description", message: "Meta description must not exceed 320 characters." });
  }
  if (seo?.canonicalUrl?.trim()) {
    try {
      const parsed = new URL(seo.canonicalUrl.trim());
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
        issues.push({ tab: "seo", field: "seo.canonicalUrl", message: "Canonical URL must be an HTTPS URL without credentials." });
      }
    } catch {
      issues.push({ tab: "seo", field: "seo.canonicalUrl", message: "Invalid canonical URL format." });
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    normalizedSlug,
    sanitizedDescription,
    sanitizedSupportingDescription,
    combinationKeys,
  };
}
