"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import {
  CartAssistance,
  CartEmpty,
  CartLineList,
  CartLoadError,
  CartSkeleton,
  CartStaleNotice,
  CartSummary,
  itemsLabel,
} from "@/components/cart/cart-parts";
import { Container } from "@/components/ui/layout";
import { trackGaEvent } from "@/lib/analytics";

function ClearCartDialog({
  open,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="cart-confirm"
      aria-labelledby="cart-confirm-title"
      aria-describedby="cart-confirm-copy"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div className="cart-confirm-panel">
        <h2 className="cart-confirm-title" id="cart-confirm-title">Clear your shopping cart?</h2>
        <p className="cart-confirm-copy" id="cart-confirm-copy">All selected products will be removed.</p>
        {error && <p className="cart-line-error" role="alert">{error}</p>}
        <div className="cart-confirm-actions">
          <button type="button" className="cart-secondary-btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="cart-primary-btn cart-primary-btn--compact" onClick={onConfirm} disabled={busy}>
            {busy ? "Clearing…" : "Clear cart"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function CartPageView() {
  const { cart, status, stale, loading, mutating, retry, clearCart } = useCart();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const clearTrigger = useRef<HTMLButtonElement>(null);

  const empty = status === "ready" && cart.items.length === 0;
  const populated = status === "ready" && cart.items.length > 0;
  const trackedCartRef = useRef(false);

  useEffect(() => {
    if (populated && !trackedCartRef.current) {
      trackedCartRef.current = true;
      trackGaEvent("viewCart", "view_cart", {
        currency: "INR",
        value: Number(cart.productSubtotal) || 0,
        items: cart.items.map((i) => ({ item_id: i.sku, item_name: i.productName, quantity: i.quantity })),
      });
    }
  }, [populated, cart.items, cart.productSubtotal]);

  async function confirmClear() {
    setClearError(null);
    const result = await clearCart();
    if (result.ok) {
      setConfirmOpen(false);
      window.requestAnimationFrame(() => document.getElementById("cart-empty-title")?.focus());
    } else {
      setClearError(result.message);
    }
  }

  function closeConfirm() {
    setConfirmOpen(false);
    setClearError(null);
    clearTrigger.current?.focus();
  }

  return (
    <div className="cart-page">
      <Container>
        <nav aria-label="Breadcrumb" className="cart-breadcrumb">
          <ol role="list">
            <li><Link href="/">Home</Link></li>
            <li><ChevronRight size={13} aria-hidden="true" /><span aria-current="page">Shopping Cart</span></li>
          </ol>
        </nav>

        <header className="cart-page-head">
          <p className="cart-eyebrow">Your selection</p>
          <h1 className="cart-page-title">Shopping cart</h1>
          {populated && <p className="cart-page-count">{itemsLabel(cart.totalQuantity)} selected</p>}
        </header>

        {status === "loading" && (
          <div className="cart-layout">
            <div className="cart-main"><CartSkeleton variant="page" /></div>
            <div className="cart-side" aria-hidden="true">
              <div className="cart-summary-skeleton">
                <span className="cart-skeleton-block cart-skeleton-line cart-skeleton-line--short" />
                <span className="cart-skeleton-block cart-summary-skeleton-heading" />
                <span className="cart-skeleton-block cart-skeleton-line" />
                <span className="cart-skeleton-block cart-skeleton-line cart-skeleton-line--mid" />
                <span className="cart-skeleton-block cart-summary-skeleton-total" />
                <span className="cart-skeleton-block cart-summary-skeleton-cta" />
              </div>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="cart-layout cart-layout--single">
            <CartLoadError onRetry={() => void retry()} busy={loading} />
          </div>
        )}

        {empty && (
          <div className="cart-layout cart-layout--single">
            <CartEmpty variant="page" />
          </div>
        )}

        {populated && (
          <div className="cart-layout">
            <div className="cart-main" id="cart-region" tabIndex={-1}>
              {stale && <CartStaleNotice onRetry={() => void retry()} busy={loading} />}
              <div className="cart-surface">
                <CartLineList variant="page" />
              </div>
              <div className="cart-main-actions">
                <Link href="/#products" className="cart-text-link">Continue shopping</Link>
                <button
                  ref={clearTrigger}
                  type="button"
                  className="cart-text-btn cart-text-btn--muted"
                  disabled={mutating}
                  onClick={() => setConfirmOpen(true)}
                >
                  Clear cart
                </button>
              </div>
            </div>

            <div className="cart-side">
              <CartSummary variant="page" />
              <CartAssistance />
            </div>
          </div>
        )}
      </Container>

      <ClearCartDialog
        open={confirmOpen}
        busy={mutating}
        error={clearError}
        onCancel={closeConfirm}
        onConfirm={() => void confirmClear()}
      />
    </div>
  );
}
