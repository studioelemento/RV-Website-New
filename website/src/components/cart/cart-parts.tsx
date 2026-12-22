"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Headset, Minus, Package, Plus, RotateCw, ShoppingBag } from "lucide-react";
import { useId, useState } from "react";
import type { PublicCartItem } from "@shared/cart";
import { useCart } from "@/components/cart/cart-context";
import { formatRupees } from "@/lib/catalogue-product";
import "./cart.css";

export function money(value: string | null | undefined) {
  return formatRupees(value) ?? "—";
}

export function itemsLabel(count: number) {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

/** Display-only: derived from backend-authoritative regular and effective unit prices, using integer paise. */
export function includedSavings(items: PublicCartItem[]): string | null {
  let paise = 0;
  for (const item of items) {
    if (item.requiresAttention || !item.onSale || !item.regularPrice || !item.unitPrice) continue;
    const regular = Math.round(Number(item.regularPrice) * 100);
    const unit = Math.round(Number(item.unitPrice) * 100);
    if (!Number.isFinite(regular) || !Number.isFinite(unit) || regular <= unit) continue;
    paise += (regular - unit) * item.quantity;
  }
  return paise > 0 ? (paise / 100).toFixed(2) : null;
}

function itemMeta(item: PublicCartItem) {
  const parts = item.attributes.map(attribute => `${attribute.name}: ${attribute.label}`);
  if (item.packageInformation) parts.push(item.packageInformation);
  return parts;
}

type QuantityCapsuleProps = {
  name: string;
  quantity: number;
  max: number;
  disabled: boolean;
  onChange: (quantity: number) => void;
};

export function QuantityCapsule({ name, quantity, max, disabled, onChange }: QuantityCapsuleProps) {
  return (
    <div className="qty-capsule" role="group" aria-label={`Quantity of ${name}`}>
      <button
        type="button"
        className="qty-capsule-btn"
        aria-label={`Decrease quantity of ${name}`}
        disabled={disabled || quantity <= 1}
        onClick={() => onChange(quantity - 1)}
      >
        <Minus size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>
      <output className="qty-capsule-value" aria-live="polite">{quantity}</output>
      <button
        type="button"
        className="qty-capsule-btn"
        aria-label={`Increase quantity of ${name}`}
        disabled={disabled || quantity >= max}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>
  );
}

type CartLineListProps = {
  variant: "page" | "drawer";
  /** Called when a product link is followed so a drawer can close without restoring focus. */
  onNavigate?: () => void;
};

export function CartLineList({ variant, onNavigate }: CartLineListProps) {
  const { cart, updateQuantity, removeItem, mutating } = useCart();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = useState("");
  const regionId = variant === "page" ? "cart-region" : "cart-drawer-body";

  function setError(id: string, message: string | null) {
    setErrors((prev) => {
      if (message) return { ...prev, [id]: message };
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function change(item: PublicCartItem, quantity: number) {
    setBusyId(item.itemId);
    setError(item.itemId, null);
    const result = await updateQuantity(item.itemId, quantity);
    setBusyId(null);
    if (result.ok) setAnnouncement(`${item.productName} quantity updated to ${quantity}.`);
    else setError(item.itemId, result.message);
  }

  async function remove(item: PublicCartItem) {
    setBusyId(item.itemId);
    setError(item.itemId, null);
    const result = await removeItem(item.itemId);
    setBusyId(null);
    if (result.ok) {
      setAnnouncement(`${item.productName} removed from your cart.`);
      window.requestAnimationFrame(() => document.getElementById(regionId)?.focus());
    } else {
      setError(item.itemId, result.message);
    }
  }

  return (
    <>
      <ul className={`cart-lines cart-lines--${variant}`} role="list" aria-label="Items in your cart">
        {cart.items.map((item) => {
          const busy = busyId === item.itemId;
          const meta = itemMeta(item);
          const href = `/shop/${encodeURIComponent(item.productSlug)}`;
          const tone = item.requiresAttention ? "attention" : item.priceChanged ? "price" : null;
          const noticeText = item.notice
            ?? (item.priceChanged ? "The price of this item has been updated." : null);
          return (
            <li
              key={item.itemId}
              className={`cart-line cart-line--${variant}`}
              data-attention={item.requiresAttention || undefined}
              aria-busy={busy || undefined}
            >
              <Link href={href} className="cart-line-media" onClick={onNavigate} tabIndex={-1} aria-hidden="true">
                {item.image ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    fill
                    sizes={variant === "page" ? "(min-width: 48rem) 120px, 88px" : "96px"}
                    unoptimized={item.image.url.startsWith("https:")}
                  />
                ) : (
                  <Package size={26} strokeWidth={1.4} aria-hidden="true" />
                )}
              </Link>

              <div className="cart-line-info">
                {item.brandName && <p className="cart-line-brand">{item.brandName}</p>}
                <h3 className="cart-line-name">
                  <Link href={href} onClick={onNavigate}>{item.productName}</Link>
                </h3>
                {meta.length > 0 && <p className="cart-line-meta">{meta.join(" · ")}</p>}
                <p className="cart-line-price">
                  {item.unitPrice ? (
                    <>
                      <span className="sr-only">Unit price </span>
                      <span className="cart-line-price-now">{money(item.unitPrice)}</span>
                      {item.onSale && item.regularPrice && (
                        <s className="cart-line-price-was"><span className="sr-only">Regular price </span>{money(item.regularPrice)}</s>
                      )}
                      <span className="cart-line-price-each">each</span>
                    </>
                  ) : (
                    <span className="cart-line-price-each">Price unavailable</span>
                  )}
                </p>
                {noticeText && tone && (
                  <p className="cart-line-notice" data-tone={tone}>
                    {tone === "price" && <strong>Price updated. </strong>}
                    {noticeText}
                  </p>
                )}
                {errors[item.itemId] && <p className="cart-line-error" role="alert">{errors[item.itemId]}</p>}
                <button
                  type="button"
                  className="cart-line-remove"
                  disabled={busy || mutating}
                  onClick={() => void remove(item)}
                >
                  Remove<span className="sr-only"> {item.productName} from cart</span>
                </button>
              </div>

              <div className="cart-line-qty">
                <QuantityCapsule
                  name={item.productName}
                  quantity={item.quantity}
                  max={item.maxOrderQuantity}
                  disabled={busy || mutating}
                  onChange={(quantity) => void change(item, quantity)}
                />
              </div>

              <p className="cart-line-total" data-excluded={item.requiresAttention || undefined}>
                <span className="sr-only">Line subtotal </span>
                <span>{item.lineSubtotal ? money(item.lineSubtotal) : "—"}</span>
                {item.requiresAttention && <span className="cart-line-total-note">Not included</span>}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </>
  );
}

export function CartSkeleton({ variant }: { variant: "page" | "drawer" }) {
  return (
    <div className={`cart-skeleton cart-skeleton--${variant}`} role="status" aria-live="polite">
      <span className="sr-only">Loading your cart</span>
      {[0, 1].map(row => (
        <div className="cart-skeleton-row" key={row} aria-hidden="true">
          <span className="cart-skeleton-block cart-skeleton-media" />
          <span className="cart-skeleton-lines">
            <span className="cart-skeleton-block cart-skeleton-line cart-skeleton-line--short" />
            <span className="cart-skeleton-block cart-skeleton-line" />
            <span className="cart-skeleton-block cart-skeleton-line cart-skeleton-line--mid" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function CartLoadError({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <div className="cart-load-error" role="alert">
      <p className="cart-load-error-title">We couldn’t load your cart.</p>
      <p className="cart-load-error-copy">Your selection has not been changed. Please check your connection and try again.</p>
      <button type="button" className="cart-secondary-btn" onClick={onRetry} disabled={busy}>
        <RotateCw size={15} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

export function CartStaleNotice({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <div className="cart-stale-notice" role="alert">
      <span>We couldn’t refresh your cart, so amounts shown may be out of date.</span>
      <button type="button" className="cart-text-btn" onClick={onRetry} disabled={busy}>Retry</button>
    </div>
  );
}

type CartEmptyProps = {
  variant: "page" | "drawer";
  onNavigate?: () => void;
};

export function CartEmpty({ variant, onNavigate }: CartEmptyProps) {
  return (
    <div className={`cart-empty cart-empty--${variant}`}>
      <span className="cart-empty-icon" aria-hidden="true">
        <ShoppingBag size={variant === "page" ? 34 : 28} strokeWidth={1.35} />
      </span>
      {variant === "page" ? (
        <h2 className="cart-empty-title" id="cart-empty-title" tabIndex={-1}>A fresh start.</h2>
      ) : (
        <h3 className="cart-empty-title" id="cart-empty-title" tabIndex={-1}>Your cart is empty</h3>
      )}
      <p className="cart-empty-copy">
        {variant === "page"
          ? "Your shopping cart is currently empty."
          : "Products you select will appear here."}
      </p>
      <Link href="/#products" className="cart-primary-btn cart-primary-btn--inline" onClick={onNavigate}>
        Explore products
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}

type CartSummaryProps = {
  variant: "page" | "drawer";
  /** Drawer-only: invoked when a navigation link inside the summary is followed. */
  onNavigate?: () => void;
  onContinue?: () => void;
};

export function CartSummary({ variant, onNavigate, onContinue }: CartSummaryProps) {
  const { cart, checkoutEnabled, stale } = useCart();
  const noteId = useId();
  const blocked = cart.hasUnavailableItems;
  const savings = includedSavings(cart.items);
  const purchasableLines = cart.items.filter(item => item.purchasable && !item.requiresAttention).length;
  const includedQuantity = cart.items.reduce(
    (sum, item) => (item.purchasable && !item.requiresAttention ? sum + item.quantity : sum),
    0,
  );
  const checkoutReady = checkoutEnabled && !blocked && !stale && purchasableLines > 0;

  let checkoutNote: string;
  if (stale) checkoutNote = "Refresh your cart to continue.";
  else if (blocked) checkoutNote = "Resolve the highlighted items to continue.";
  else if (!checkoutEnabled) checkoutNote = "Guest checkout is coming soon.";
  else checkoutNote = "No account required.";

  const subtotal = stale ? "—" : money(cart.productSubtotal);

  const checkoutControl = checkoutReady ? (
    // Phase 5C activates this destination; checkoutEnabled remains false until the checkout route is functional.
    <Link href="/checkout" className="cart-primary-btn" onClick={onNavigate}>
      Proceed to checkout
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  ) : (
    <button
      type="button"
      className="cart-primary-btn"
      aria-disabled="true"
      aria-describedby={noteId}
      onClick={(event) => event.preventDefault()}
    >
      Proceed to checkout
      <ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  if (variant === "drawer") {
    return (
      <div className="cart-summary cart-summary--drawer">
        <div className="cart-summary-total-row">
          <span className="cart-summary-label">Subtotal</span>
          <span className="cart-summary-amount cart-summary-amount--drawer">{subtotal}</span>
        </div>
        <p className="cart-summary-fineprint">Delivery and final charges will be confirmed at checkout.</p>
        {checkoutControl}
        <p className="cart-summary-note" id={noteId}>{checkoutNote}</p>
        <div className="cart-summary-links">
          <Link href="/cart" className="cart-secondary-btn" onClick={onNavigate}>View shopping cart</Link>
          <button type="button" className="cart-text-btn" onClick={onContinue}>Continue shopping</button>
        </div>
      </div>
    );
  }

  return (
    <section className="cart-summary cart-summary--page" aria-labelledby="cart-summary-title">
      <p className="cart-eyebrow">Your purchase</p>
      <h2 className="cart-summary-title" id="cart-summary-title">Order summary</h2>

      <dl className="cart-summary-rows">
        <div className="cart-summary-row">
          <dt>Product subtotal <span className="cart-summary-count">({itemsLabel(includedQuantity)})</span></dt>
          <dd>{subtotal}</dd>
        </div>
        {savings && !stale && (
          <div className="cart-summary-row cart-summary-row--savings">
            <dt>Savings included</dt>
            <dd>{money(savings)}</dd>
          </div>
        )}
        <div className="cart-summary-row">
          <dt>Delivery</dt>
          <dd className="cart-summary-muted">Calculated at checkout</dd>
        </div>
      </dl>

      <div className="cart-summary-total">
        <span className="cart-summary-label">Current subtotal</span>
        <span className="cart-summary-amount">{subtotal}</span>
        <p className="cart-summary-fineprint">Delivery and final charges will be confirmed at checkout.</p>
      </div>

      {checkoutControl}
      <p className="cart-summary-note" id={noteId}>{checkoutNote}</p>
    </section>
  );
}

export function CartAssistance() {
  return (
    <aside className="cart-assist" aria-labelledby="cart-assist-title">
      <span className="cart-assist-icon" aria-hidden="true"><Headset size={20} strokeWidth={1.5} /></span>
      <div>
        <h2 className="cart-assist-title" id="cart-assist-title">Need assistance?</h2>
        <p className="cart-assist-copy">We’re here to help with your order.</p>
        <Link href="/contact" className="cart-assist-link">
          Contact us <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
