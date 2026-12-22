export const defaultCartLifetimeDays = 30;
export const defaultBuyNowLifetimeHours = 24;
export const maxCartBodyBytes = 8 * 1024;
export const maxQuantityPerCartLine = 10;

export const cartCookieName = "rvb_cart_session";
export const buyNowCookieName = "rvb_buy_now_intent";
export const cartSessionHeader = "x-cart-session";
export const buyNowSessionHeader = "x-buy-now-session";

export type CartProductAvailability = "IN_STOCK" | "BACKORDER" | "OUT_OF_STOCK" | "UNKNOWN";

export type CartAttributeSelection = {
  key: string;
  name: string;
  value: string;
  label: string;
};

export type PublicCartItem = {
  itemId: string;
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  packageInformation: string | null;
  image: { url: string; alt: string } | null;
  attributes: CartAttributeSelection[];
  quantity: number;
  maxOrderQuantity: number;
  availability: CartProductAvailability;
  purchasable: boolean;
  unitPrice: string | null;
  regularPrice: string | null;
  onSale: boolean;
  lineSubtotal: string | null;
  observedUnitPrice: string | null;
  priceChanged: boolean;
  requiresAttention: boolean;
  notice: string | null;
};

export type PublicCart = {
  items: PublicCartItem[];
  totalQuantity: number;
  lineCount: number;
  productSubtotal: string;
  currency: "INR";
  hasUnavailableItems: boolean;
  hasPriceChanges: boolean;
  expiresAt: string | null;
};

export type PublicDirectPurchaseIntent = {
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string | null;
  packageInformation: string | null;
  image: { url: string; alt: string } | null;
  attributes: CartAttributeSelection[];
  quantity: number;
  maxOrderQuantity: number;
  availability: CartProductAvailability;
  purchasable: boolean;
  unitPrice: string | null;
  regularPrice: string | null;
  onSale: boolean;
  lineSubtotal: string | null;
  currency: "INR";
  expiresAt: string;
};

export function emptyPublicCart(): PublicCart {
  return {
    items: [],
    totalQuantity: 0,
    lineCount: 0,
    productSubtotal: "0.00",
    currency: "INR",
    hasUnavailableItems: false,
    hasPriceChanges: false,
    expiresAt: null,
  };
}
