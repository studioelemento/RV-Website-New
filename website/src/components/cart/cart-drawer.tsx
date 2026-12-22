"use client";

import { Check, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { useCartUi } from "@/components/cart/cart-ui-context";
import {
  CartEmpty,
  CartLineList,
  CartLoadError,
  CartSkeleton,
  CartStaleNotice,
  CartSummary,
  itemsLabel,
} from "@/components/cart/cart-parts";

const exitDurationMs = 260;

export function CartDrawer() {
  const { drawerOpen, addedProductName, closeDrawer, restoreFocusAfterClose } = useCartUi();
  const { cart, status, stale, loading, retry } = useCart();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (drawerOpen) {
      if (!dialog.open) dialog.showModal();
      let innerFrame = 0;
      const outerFrame = window.requestAnimationFrame(() => {
        innerFrame = window.requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(outerFrame);
        window.cancelAnimationFrame(innerFrame);
      };
    }

    if (!dialog.open) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      setVisible(false);
      dialog.close();
      restoreFocusAfterClose();
    }, reduced ? 0 : exitDurationMs);
    return () => window.clearTimeout(timer);
  }, [drawerOpen, restoreFocusAfterClose]);

  const dismiss = useCallback(() => closeDrawer(), [closeDrawer]);
  const navigateAway = useCallback(() => closeDrawer({ restoreFocus: false }), [closeDrawer]);

  const empty = status === "ready" && cart.items.length === 0;
  const count = cart.totalQuantity;

  return (
    <dialog
      ref={dialogRef}
      id="site-cart-drawer"
      className="cart-drawer"
      data-visible={(drawerOpen && visible) || undefined}
      aria-labelledby="cart-drawer-title"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="cart-drawer-panel">
        <header className="cart-drawer-header">
          <div>
            <p className="cart-eyebrow">Your shopping bag</p>
            <h2 className="cart-drawer-title" id="cart-drawer-title">Your cart</h2>
            {status === "ready" && !empty && <p className="cart-drawer-count">{itemsLabel(count)}</p>}
          </div>
          <button type="button" className="cart-drawer-close" aria-label="Close cart" onClick={dismiss}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        {addedProductName && (
          <p className="cart-drawer-toast" role="status">
            <span className="cart-drawer-toast-icon" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
            {addedProductName} added to your cart.
          </p>
        )}

        <div className="cart-drawer-body" id="cart-drawer-body" tabIndex={-1}>
          {status === "loading" && <CartSkeleton variant="drawer" />}
          {status === "error" && <CartLoadError onRetry={() => void retry()} busy={loading} />}
          {status === "ready" && stale && <CartStaleNotice onRetry={() => void retry()} busy={loading} />}
          {empty && <CartEmpty variant="drawer" onNavigate={navigateAway} />}
          {status === "ready" && !empty && <CartLineList variant="drawer" onNavigate={navigateAway} />}
        </div>

        {status === "ready" && !empty && (
          <footer className="cart-drawer-footer">
            <CartSummary variant="drawer" onNavigate={navigateAway} onContinue={dismiss} />
          </footer>
        )}
      </div>
    </dialog>
  );
}
