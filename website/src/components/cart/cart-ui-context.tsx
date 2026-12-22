"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

type OpenDrawerOptions = {
  /** Product name for the post-addition confirmation. Only set after a confirmed backend addition. */
  addedProductName?: string;
  /** Element that should regain focus when the drawer closes. Defaults to the currently focused element. */
  trigger?: HTMLElement | null;
};

type CloseDrawerOptions = { restoreFocus?: boolean };

type CartUiContextValue = {
  drawerOpen: boolean;
  addedProductName: string | null;
  openDrawer: (options?: OpenDrawerOptions) => void;
  closeDrawer: (options?: CloseDrawerOptions) => void;
  /** Called by the drawer once its exit transition has finished. */
  restoreFocusAfterClose: () => void;
};

const CartUiContext = createContext<CartUiContextValue | null>(null);

export function CartUiProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [addedProductName, setAddedProductName] = useState<string | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const restoreRef = useRef(true);

  const openDrawer = useCallback((options?: OpenDrawerOptions) => {
    const active = typeof document !== "undefined" ? document.activeElement : null;
    triggerRef.current = options?.trigger ?? (active instanceof HTMLElement && active !== document.body ? active : null);
    restoreRef.current = true;
    setAddedProductName(options?.addedProductName ?? null);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback((options?: CloseDrawerOptions) => {
    restoreRef.current = options?.restoreFocus !== false;
    setDrawerOpen(false);
  }, []);

  const restoreFocusAfterClose = useCallback(() => {
    const trigger = triggerRef.current;
    triggerRef.current = null;
    setAddedProductName(null);
    if (restoreRef.current && trigger?.isConnected) trigger.focus();
  }, []);

  const value = useMemo(
    () => ({ drawerOpen, addedProductName, openDrawer, closeDrawer, restoreFocusAfterClose }),
    [drawerOpen, addedProductName, openDrawer, closeDrawer, restoreFocusAfterClose],
  );

  return <CartUiContext.Provider value={value}>{children}</CartUiContext.Provider>;
}

const fallback: CartUiContextValue = {
  drawerOpen: false,
  addedProductName: null,
  openDrawer: () => {},
  closeDrawer: () => {},
  restoreFocusAfterClose: () => {},
};

export function useCartUi() {
  return useContext(CartUiContext) ?? fallback;
}
