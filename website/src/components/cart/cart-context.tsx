"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { emptyPublicCart, type PublicCart, type PublicDirectPurchaseIntent } from "@shared/cart";
import {
  addToCartRequest,
  clearCartRequest,
  createBuyNowIntentRequest,
  fetchCartRequest,
  removeCartItemRequest,
  updateCartItemRequest,
  type CartClientResponse,
} from "@/lib/cart-client";
import { trackGaEvent } from "@/lib/analytics";

export type CartLoadStatus = "ready" | "loading" | "error";

type CartContextValue = {
  cartEnabled: boolean;
  checkoutEnabled: boolean;
  cart: PublicCart;
  itemCount: number;
  /** Whether a confirmed backend cart snapshot has been received. */
  status: CartLoadStatus;
  /** True when a refresh failed after a confirmed snapshot, so displayed totals may be out of date. */
  stale: boolean;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  clearError: () => void;
  refreshCart: () => Promise<void>;
  retry: () => Promise<void>;
  addToCart: (input: { sku: string; quantity: number; idempotencyKey?: string }) => Promise<CartClientResponse<{ cart: PublicCart }>>;
  updateQuantity: (itemId: string, quantity: number) => Promise<CartClientResponse<{ cart: PublicCart }>>;
  removeItem: (itemId: string) => Promise<CartClientResponse<{ cart: PublicCart }>>;
  clearCart: () => Promise<CartClientResponse<{ cart: PublicCart }>>;
  startBuyNow: (input: { sku: string; quantity: number; idempotencyKey?: string }) => Promise<CartClientResponse<{ intent: PublicDirectPurchaseIntent }>>;
};

const CartContext = createContext<CartContextValue | null>(null);

type CartProviderProps = {
  initialCart: PublicCart;
  /** True when the server could not confirm the cart during rendering (backend unavailable). */
  initialFailed?: boolean;
  cartEnabled: boolean;
  checkoutEnabled: boolean;
  children: ReactNode;
};

export function CartProvider({ initialCart, initialFailed = false, cartEnabled, checkoutEnabled, children }: CartProviderProps) {
  const [cart, setCart] = useState<PublicCart>(initialCart);
  const [status, setStatus] = useState<CartLoadStatus>(initialFailed && cartEnabled ? "loading" : "ready");
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(initialFailed && cartEnabled);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Monotonic mutation/read sequence prevents slower stale responses from overwriting newer cart updates.
  const requestSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);
  const confirmedRef = useRef(!initialFailed);

  const commitCart = useCallback((seq: number, nextCart: PublicCart) => {
    if (seq < appliedSeqRef.current) return;
    appliedSeqRef.current = seq;
    confirmedRef.current = true;
    setCart(nextCart);
    setStatus("ready");
    setStale(false);
    setError(null);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!cartEnabled) {
      setStatus("ready");
      return;
    }
    const seq = ++requestSeqRef.current;
    setLoading(true);
    if (!confirmedRef.current) setStatus("loading");
    const result = await fetchCartRequest();
    setLoading(false);
    if (result.ok) {
      commitCart(seq, result.data.cart);
    } else if (seq >= appliedSeqRef.current) {
      if (confirmedRef.current) setStale(true);
      else setStatus("error");
      setError(result.message);
    }
  }, [cartEnabled, commitCart]);

  useEffect(() => {
    if (!initialFailed || !cartEnabled) return;
    let cancelled = false;
    const seq = ++requestSeqRef.current;
    void fetchCartRequest().then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) {
        commitCart(seq, result.data.cart);
      } else if (seq >= appliedSeqRef.current) {
        setStatus("error");
        setError(result.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialFailed, cartEnabled, commitCart]);

  useEffect(() => {
    if (!cartEnabled) return;
    // Sync client state on navigation/bfcache restore without trusting stale memory.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refreshCart();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [cartEnabled, refreshCart]);

  const runCartMutation = useCallback(
    async (action: () => Promise<CartClientResponse<{ cart: PublicCart }>>) => {
      const seq = ++requestSeqRef.current;
      setPendingCount(count => count + 1);
      setError(null);
      try {
        const result = await action();
        if (result.ok) {
          commitCart(seq, result.data.cart);
        } else {
          if (seq >= appliedSeqRef.current) setError(result.message);
          // A missing item or expired session means local state is out of date: re-sync from the backend.
          if (result.status === 404) void refreshCart();
        }
        return result;
      } finally {
        setPendingCount(count => Math.max(0, count - 1));
      }
    },
    [commitCart, refreshCart],
  );

  const addToCart = useCallback(
    async (input: { sku: string; quantity: number; idempotencyKey?: string }) => {
      const res = await runCartMutation(() => addToCartRequest(input));
      if (res.ok) trackGaEvent("addToCart", "add_to_cart", { item_id: input.sku, quantity: input.quantity });
      return res;
    },
    [runCartMutation],
  );

  const updateQuantity = useCallback(
    (itemId: string, quantity: number) => runCartMutation(() => updateCartItemRequest(itemId, quantity)),
    [runCartMutation],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      const res = await runCartMutation(() => removeCartItemRequest(itemId));
      if (res.ok) trackGaEvent("removeFromCart", "remove_from_cart", { item_id: itemId });
      return res;
    },
    [runCartMutation],
  );

  const clearCart = useCallback(
    () => runCartMutation(() => clearCartRequest()),
    [runCartMutation],
  );

  const startBuyNow = useCallback(
    async (input: { sku: string; quantity: number; idempotencyKey?: string }) => {
      setPendingCount(count => count + 1);
      setError(null);
      try {
        const result = await createBuyNowIntentRequest(input);
        if (!result.ok) setError(result.message);
        return result;
      } finally {
        setPendingCount(count => Math.max(0, count - 1));
      }
    },
    [],
  );

  return (
    <CartContext.Provider
      value={{
        cartEnabled,
        checkoutEnabled,
        cart,
        itemCount: cart.totalQuantity,
        status,
        stale,
        loading,
        mutating: pendingCount > 0,
        error,
        clearError: () => setError(null),
        refreshCart,
        retry: refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        startBuyNow,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

const fallbackContext: CartContextValue = {
  cartEnabled: false,
  checkoutEnabled: false,
  cart: emptyPublicCart(),
  itemCount: 0,
  status: "ready",
  stale: false,
  loading: false,
  mutating: false,
  error: null,
  clearError: () => {},
  refreshCart: async () => {},
  retry: async () => {},
  addToCart: async () => ({ ok: false, status: 503, message: "Cart is not enabled." }),
  updateQuantity: async () => ({ ok: false, status: 503, message: "Cart is not enabled." }),
  removeItem: async () => ({ ok: false, status: 503, message: "Cart is not enabled." }),
  clearCart: async () => ({ ok: false, status: 503, message: "Cart is not enabled." }),
  startBuyNow: async () => ({ ok: false, status: 503, message: "Direct checkout is not enabled." }),
};

export function useCart() {
  return useContext(CartContext) ?? fallbackContext;
}
