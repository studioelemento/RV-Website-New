export type AdminProductType = "SIMPLE" | "VARIABLE";
export type AdminPublicationStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type AdminVisibilityStatus = "VISIBLE" | "HIDDEN";
export type AdminMediaSourceType = "WEBSITE_PUBLIC" | "LEGACY_HTTPS" | "BACKEND_MEDIA";

export type AdminStockAlertState =
  | "IN_STOCK"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "BACKORDER"
  | "UNCONFIGURED"
  | "INACTIVE";

export type AdminInventoryAdjustmentMode = "INCREASE" | "DECREASE" | "SET_COUNT";

export const adminInventoryReasons = [
  { value: "RESTOCK", label: "Supplier restock / inward receipt" },
  { value: "RECOUNT", label: "Physical stock recount reconciliation" },
  { value: "DAMAGED", label: "Damaged / expired / write-off" },
  { value: "RETURNED", label: "Customer return restocked" },
  { value: "CORRECTION", label: "Administrative data correction" },
  { value: "OPENING_STOCK", label: "Initial opening stock entry" },
] as const;

export type AdminInventoryReasonCode = (typeof adminInventoryReasons)[number]["value"];

export type AdminProductEditorTab =
  | "general"
  | "content"
  | "media"
  | "pricing"
  | "inventory"
  | "variations"
  | "shipping"
  | "seo";

export const productSeoGuidance = {
  titleRecommendedMax: 60,
  titleMax: 180,
  descriptionRecommendedMax: 160,
  descriptionMax: 320,
} as const;

export const maxProductGalleryImages = 12;
export const maxVariableCombinations = 60;
export const maxHomepageFeaturedProducts = 4;

export function normalizeCatalogueSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function isValidCatalogueSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 160 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function isValidSkuCode(sku: string): boolean {
  return sku.length >= 2 && sku.length <= 100 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(sku);
}

export function isValidHsnCode(hsn: string): boolean {
  return /^(?:\d{4}|\d{6}|\d{8})$/.test(hsn.trim());
}

export function computeInclusiveGstBreakdown(grossInr: number, gstRatePercent: number): {
  grossInr: number;
  taxableInr: number;
  gstAmountInr: number;
} {
  if (!Number.isFinite(grossInr) || grossInr < 0 || !Number.isFinite(gstRatePercent) || gstRatePercent < 0) {
    return { grossInr: 0, taxableInr: 0, gstAmountInr: 0 };
  }
  const divisor = 1 + gstRatePercent / 100;
  const taxable = Number((grossInr / divisor).toFixed(2));
  const gst = Number((grossInr - taxable).toFixed(2));
  return { grossInr: Number(grossInr.toFixed(2)), taxableInr: taxable, gstAmountInr: gst };
}

export type AdminMediaAssetDto = {
  id: string;
  source: AdminMediaSourceType;
  storageKey: string;
  url: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  alt: string;
  isArchived: boolean;
  referenceCount: number;
  createdAt: string;
};

export type AdminProductImageDto = {
  id?: string;
  source: AdminMediaSourceType;
  storageKey: string;
  url: string;
  alt: string;
  position: number;
};

export type AdminProductShortDescriptionItemDto = {
  id?: string;
  content: string;
  position: number;
};

export type AdminProductSpecificationDto = {
  label: string;
  value: string;
  position: number;
};

export type AdminProductSupportingContentDto = {
  enabled: boolean;
  imageId: string | null;
  imageSource: AdminMediaSourceType | null;
  imageKey: string | null;
  imageUrl: string | null;
  imageAlt: string;
  heading: string;
  description: string;
};

export type AdminProductVariantSelectionDto = {
  attributeKey: string;
  attributeName: string;
  valueKey: string;
  valueLabel: string;
};

export type AdminProductVariantDto = {
  id?: string;
  sku: string;
  isActive: boolean;
  combinationKey: string;
  selections: AdminProductVariantSelectionDto[];
  regularPrice: string;
  salePrice: string;
  saleStartsAt: string;
  saleEndsAt: string;
  manageStock: boolean;
  allowBackorders: boolean;
  stockQuantity: number | null;
  reservedQuantity: number;
  availableQuantity: number | null;
  lowStockThreshold: number | null;
  maxOrderQuantity: number | null;
  weightGrams: string;
  lengthMm: string;
  widthMm: string;
  heightMm: string;
  imageId: string | null;
  imageStorageKey: string | null;
  hasHistoricalReferences: boolean;
};

export type AdminProductSeoDto = {
  title: string;
  description: string;
  focusKeyword: string;
  canonicalUrl: string;
  openGraphTitle: string;
  openGraphDescription: string;
  openGraphImageId: string | null;
  openGraphImageKey: string | null;
  indexable: boolean;
};

export type AdminProductSlugHistoryDto = {
  id: string;
  oldSlug: string;
  createdAt: string;
};

export type AdminProductAttributeConfigDto = {
  name: string;
  key: string;
  values: { label: string; key: string }[];
};

export type AdminProductPurchaseReadinessDto = {
  ready: boolean;
  reasons: string[];
};

export type AdminProductDetailDto = {
  id: string;
  name: string;
  slug: string;
  type: AdminProductType;
  brandId: string;
  brandName: string;
  categoryIds: string[];
  publication: AdminPublicationStatus;
  visibility: AdminVisibilityStatus;
  isFeatured: boolean;
  featuredOrder: number;
  purchaseEnabled: boolean;
  packageInformation: string;
  hsnCode: string;
  gstRate: string;
  shortDescription: string;
  shortDescriptionItems: AdminProductShortDescriptionItemDto[];
  description: string;
  ingredients: string;
  usageInstructions: string;
  storageInstructions: string;
  specifications: AdminProductSpecificationDto[];
  supportingContent: AdminProductSupportingContentDto;
  images: AdminProductImageDto[];
  attributes: AdminProductAttributeConfigDto[];
  variants: AdminProductVariantDto[];
  seo: AdminProductSeoDto;
  slugHistory: AdminProductSlugHistoryDto[];
  relatedProductIds: string[];
  purchaseReadiness: AdminProductPurchaseReadinessDto;
  hasOrdersOrCarts: boolean;
  sourceUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminProductListItemDto = {
  id: string;
  name: string;
  slug: string;
  type: AdminProductType;
  brandId: string;
  brandName: string;
  categoryNames: string[];
  thumbnailUrl: string | null;
  skuSummary: string;
  variantCount: number;
  minPriceInr: string | null;
  maxPriceInr: string | null;
  inventoryStatus: AdminStockAlertState;
  totalAvailableStock: number | null;
  publication: AdminPublicationStatus;
  visibility: AdminVisibilityStatus;
  isFeatured: boolean;
  featuredOrder: number;
  purchaseEnabled: boolean;
  reviewCount: number;
  updatedAt: string;
};

export type AdminProductListResponseDto = {
  items: AdminProductListItemDto[];
  stats: {
    totalProducts: number;
    publishedCount: number;
    draftCount: number;
    archivedCount: number;
    purchasableEnabledCount: number;
    lowOrOutOfStockCount: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type AdminProductSavePayload = {
  expectedUpdatedAt?: string | null;
  name: string;
  slug: string;
  type: AdminProductType;
  brandId: string;
  categoryIds: string[];
  publication: AdminPublicationStatus;
  visibility: AdminVisibilityStatus;
  isFeatured: boolean;
  featuredOrder: number;
  purchaseEnabled: boolean;
  packageInformation: string;
  hsnCode: string;
  gstRate: string;
  shortDescription: string;
  shortDescriptionItems: { content: string }[];
  description: string;
  ingredients: string;
  usageInstructions: string;
  storageInstructions: string;
  specifications: { label: string; value: string }[];
  supportingContent: {
    enabled: boolean;
    imageSource: AdminMediaSourceType | null;
    imageKey: string | null;
    imageAlt: string;
    heading: string;
    description: string;
  };
  images: {
    source: AdminMediaSourceType;
    storageKey: string;
    alt: string;
  }[];
  attributes: {
    name: string;
    key: string;
    values: { label: string; key: string }[];
  }[];
  variants: {
    id?: string;
    sku: string;
    isActive: boolean;
    selections: { attributeKey: string; valueKey: string }[];
    regularPrice: string;
    salePrice: string;
    saleStartsAt: string;
    saleEndsAt: string;
    manageStock: boolean;
    allowBackorders: boolean;
    lowStockThreshold: number | null;
    maxOrderQuantity: number | null;
    weightGrams: string;
    lengthMm: string;
    widthMm: string;
    heightMm: string;
    imageStorageKey: string | null;
  }[];
  seo: {
    title: string;
    description: string;
    focusKeyword: string;
    canonicalUrl: string;
    openGraphTitle: string;
    openGraphDescription: string;
    openGraphImageKey: string | null;
    indexable: boolean;
  };
};

export type AdminCategoryDto = {
  id: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  parentName: string | null;
  displayOrder: number;
  isActive: boolean;
  productCount: number;
  childCount: number;
  updatedAt: string;
};

export type AdminBrandDto = {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoSource: AdminMediaSourceType | null;
  logoKey: string | null;
  logoUrl: string | null;
  logoAlt: string;
  isActive: boolean;
  productCount: number;
  updatedAt: string;
};

export type AdminCatalogueAttributeValueDto = {
  id: string;
  label: string;
  slug: string;
  position: number;
  isActive: boolean;
  inUseCount: number;
};

export type AdminCatalogueAttributeDto = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  displayOrder: number;
  inUseProductCount: number;
  values: AdminCatalogueAttributeValueDto[];
  updatedAt: string;
};

export type AdminInventoryItemDto = {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  productPublication: AdminPublicationStatus;
  brandId: string;
  brandName: string;
  sku: string;
  variantLabel: string;
  isActive: boolean;
  purchaseEnabled: boolean;
  manageStock: boolean;
  allowBackorders: boolean;
  stockQuantity: number | null;
  reservedQuantity: number;
  availableQuantity: number | null;
  lowStockThreshold: number | null;
  stockStatus: AdminStockAlertState;
  updatedAt: string;
};

export type AdminInventoryMovementDto = {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  type: string;
  quantityDelta: number;
  quantityAfter: number;
  reason: string | null;
  notes: string | null;
  actorEmail: string | null;
  reference: string | null;
  createdAt: string;
};
