import "server-only";

export function cartFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW === "true" && process.env.ENABLE_CART_PREVIEW === "true");
}

export function checkoutFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (
      process.env.ENABLE_SITE_PREVIEW === "true"
      && process.env.ENABLE_CART_PREVIEW === "true"
      && process.env.ENABLE_CHECKOUT_PREVIEW === "true"
    );
}

export function orderFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (
      process.env.ENABLE_SITE_PREVIEW === "true"
      && process.env.ENABLE_CART_PREVIEW === "true"
      && process.env.ENABLE_CHECKOUT_PREVIEW === "true"
      && process.env.ENABLE_ORDER_PREVIEW === "true"
    );
}
