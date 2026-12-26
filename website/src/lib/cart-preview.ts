import "server-only";

export function cartFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_CART_PREVIEW !== "false");
}

export function checkoutFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (
      process.env.ENABLE_SITE_PREVIEW !== "false"
      && process.env.ENABLE_CART_PREVIEW !== "false"
      && process.env.ENABLE_CHECKOUT_PREVIEW !== "false"
    );
}

export function orderFunctionalityEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    || (
      process.env.ENABLE_SITE_PREVIEW !== "false"
      && process.env.ENABLE_CART_PREVIEW !== "false"
      && process.env.ENABLE_CHECKOUT_PREVIEW !== "false"
      && process.env.ENABLE_ORDER_PREVIEW !== "false"
    );
}
