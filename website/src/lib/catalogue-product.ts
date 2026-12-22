export type CatalogueMedia = {
  url: string;
  alt: string;
};

export type ProductAvailability = "IN_STOCK" | "BACKORDER" | "OUT_OF_STOCK" | "UNKNOWN";

export type ProductRatingSummary = {
  count: number;
  average: number | null;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
};

export type CatalogueProduct = {
  slug: string;
  name: string;
  brand: { name: string; slug: string } | null;
  categories: { name: string; slug: string }[];
  shortDescription: string | null;
  packageInformation: string | null;
  image: CatalogueMedia | null;
  featured: boolean;
  price: { min: string | null; max: string | null; onSale: boolean };
  rating: { average: number | null; count: number };
  legacyProductUrl: string | null;
};

export type ProductAttributeOption = {
  key: string;
  name: string;
  values: { key: string; label: string }[];
};

export type ProductVariantDetail = {
  sku: string;
  price: {
    regular: string | null;
    sale: string | null;
    effective: string | null;
    onSale: boolean;
  };
  availability: ProductAvailability;
  purchasable: boolean;
  maxOrderQuantity: number;
  image: CatalogueMedia | null;
  attributes: { key: string; name: string; value: string; label: string }[];
};

export type CatalogueProductDetail = CatalogueProduct & {
  type: "SIMPLE" | "VARIABLE";
  availability: ProductAvailability;
  purchasable: boolean;
  shortDescriptionItems: string[];
  description: string | null;
  supportingContent: {
    enabled: true;
    image: CatalogueMedia | null;
    heading: string | null;
    description: string | null;
  } | null;
  ingredients: string | null;
  usageInstructions: string | null;
  storageInstructions: string | null;
  specifications: { label: string; value: string }[];
  images: CatalogueMedia[];
  attributes: ProductAttributeOption[];
  variants: ProductVariantDetail[];
  rating: ProductRatingSummary;
  seo: {
    canonicalSlug: string;
    canonicalUrl: string | null;
    title: string | null;
    description: string | null;
    focusKeyword: string | null;
    openGraphTitle: string | null;
    openGraphDescription: string | null;
    openGraphImage: CatalogueMedia | null;
    indexable: boolean;
  };
  related: CatalogueProduct[];
};

export type PublicReviewItem = {
  displayName: string;
  rating: number;
  title: string | null;
  body: string;
  publishedAt: string;
  verifiedPurchase?: boolean;
  images: CatalogueMedia[];
  replies: { authorName: string; body: string; publishedAt: string }[];
};

export type CatalogueReviewsPage = {
  items: PublicReviewItem[];
  rating: ProductRatingSummary;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type Catalogue = { products: CatalogueProduct[]; available: true } | { available: false };

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatRupees(amount: string | null | undefined) {
  if (!amount) return null;
  const numeric = Number(amount);
  return Number.isFinite(numeric) ? rupees.format(numeric) : null;
}

export function calculateSavings(regularAmount: string | null | undefined, effectiveAmount: string | null | undefined) {
  if (!regularAmount || !effectiveAmount) return null;
  const regular = Number(regularAmount);
  const effective = Number(effectiveAmount);
  if (!Number.isFinite(regular) || !Number.isFinite(effective) || regular <= 0 || effective >= regular) return null;
  const diff = regular - effective;
  const percent = Math.round((diff / regular) * 100);
  return {
    amount: rupees.format(diff),
    percent: percent > 0 ? percent : null,
  };
}

export function productPrice(price: CatalogueProduct["price"]) {
  if (price.min === null) return "Price unavailable";
  const min = rupees.format(Number(price.min));
  return price.max && price.max !== price.min ? `${min} – ${rupees.format(Number(price.max))}` : min;
}

export function productHref(slug: string) {
  return `/shop/${encodeURIComponent(slug)}`;
}
