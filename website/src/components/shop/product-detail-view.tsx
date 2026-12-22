"use client";

import { ArrowRight, Check, ChevronRight, HelpCircle, Minus, Plus, Share2, ShoppingCart, Star, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { useCartUi } from "@/components/cart/cart-ui-context";
import { Button, TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import {
  calculateSavings,
  formatRupees,
  productPrice,
  type CatalogueMedia,
  type CatalogueProductDetail,
  type CatalogueReviewsPage,
  type ProductVariantDetail,
} from "@/lib/catalogue-product";
import type { PaymentTrustConfig } from "@/lib/payment-trust";
import type { CaptchaClientConfig } from "@/lib/review-preview";
import { PaymentTrustStrip } from "./payment-trust-strip";
import { trackGaEvent } from "@/lib/analytics";
import { ProductCard } from "./product-card";
import { ProductDetailsTabs, type DetailTabKey } from "./product-details-tabs";
import { ProductGallery } from "./product-gallery";
import "./product-detail.css";

type ProductDetailViewProps = {
  product: CatalogueProductDetail;
  initialReviews: CatalogueReviewsPage | null;
  paymentTrust: PaymentTrustConfig;
  canSubmitReview: boolean;
  captchaConfig: CaptchaClientConfig;
};

function variantMatchesSelections(
  variant: ProductVariantDetail,
  selections: Record<string, string>,
  upToAttrKeys?: string[],
) {
  const keys = upToAttrKeys ?? Object.keys(selections);
  return keys.every((attrKey) => {
    const expected = selections[attrKey];
    if (!expected) return true;
    return variant.attributes.some(attr => attr.key === attrKey && attr.value === expected);
  });
}

function initialSelections(product: CatalogueProductDetail): Record<string, string> {
  const first = product.variants[0];
  if (!first) return {};
  return Object.fromEntries(first.attributes.map(attr => [attr.key, attr.value]));
}

export function ProductDetailView({
  product,
  initialReviews,
  paymentTrust,
  canSubmitReview,
  captchaConfig,
}: ProductDetailViewProps) {
  const [selections, setSelections] = useState<Record<string, string>>(() => initialSelections(product));
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<DetailTabKey>("description");
  const [shareLabel, setShareLabel] = useState<"Share" | "Link copied">("Share");
  const [manualImageUrl, setManualImageUrl] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"cart" | "buy_now" | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{ kind: "error"; message: string } | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const router = useRouter();
  const { cartEnabled, checkoutEnabled, addToCart, startBuyNow } = useCart();
  const { openDrawer: openCartDrawer } = useCartUi();

  useEffect(() => {
    trackGaEvent("viewItem", "view_item", {
      currency: "INR",
      value: product.price.min ?? 0,
      items: [{ item_id: product.slug, item_name: product.name, price: product.price.min ?? 0 }],
    });
  }, [product.slug, product.name, product.price.min]);

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#reviews") setActiveTab("reviews");
    };
    const frame = window.requestAnimationFrame(syncHash);
    window.addEventListener("hashchange", syncHash);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", syncHash);
    };
  }, []);

  const hasMultipleVariations = product.type === "VARIABLE"
    && (product.variants.length > 1 || product.attributes.some(attr => attr.values.length > 1));

  const selectedVariant = useMemo(() => {
    if (!product.variants.length) return null;
    if (!hasMultipleVariations) return product.variants[0];
    return product.variants.find(variant => variantMatchesSelections(variant, selections)) ?? product.variants[0];
  }, [product.variants, hasMultipleVariations, selections]);

  const galleryImages = useMemo<CatalogueMedia[]>(() => {
    const merged: CatalogueMedia[] = [...product.images];
    for (const variant of product.variants) {
      if (variant.image && !merged.some(img => img.url === variant.image!.url)) {
        merged.push(variant.image);
      }
    }
    return merged;
  }, [product.images, product.variants]);

  const effectivePrice = selectedVariant
    ? formatRupees(selectedVariant.price.effective)
    : productPrice(product.price);
  const regularPrice = selectedVariant?.price.onSale
    ? formatRupees(selectedVariant.price.regular)
    : null;
  const savings = selectedVariant?.price.onSale
    ? calculateSavings(selectedVariant.price.regular, selectedVariant.price.effective)
    : null;

  const isOutOfStock = selectedVariant?.availability === "OUT_OF_STOCK";
  const isPurchasable = Boolean(selectedVariant?.purchasable);
  const maxQty = selectedVariant && selectedVariant.maxOrderQuantity > 0 ? selectedVariant.maxOrderQuantity : 1;

  const shortBullets = product.shortDescriptionItems.length > 0
    ? product.shortDescriptionItems
    : product.shortDescription
      ? [product.shortDescription]
      : [];

  function selectAttribute(attrIndex: number, attrKey: string, valueKey: string) {
    const next = { ...selections, [attrKey]: valueKey };
    const prefixKeys = product.attributes.slice(0, attrIndex + 1).map(attr => attr.key);
    const matchingVariant = product.variants.find(variant => variantMatchesSelections(variant, next, prefixKeys));
    if (!matchingVariant) return;

    const resolved: Record<string, string> = {};
    for (const attr of matchingVariant.attributes) {
      resolved[attr.key] = attr.value;
    }
    setSelections(resolved);
    setQuantity(1);
    setManualImageUrl(matchingVariant.image?.url ?? null);
    setCartFeedback(null);
  }

  async function handleAddToCart() {
    if (!selectedVariant || !isPurchasable || !cartEnabled || pendingAction !== null) return;
    setPendingAction("cart");
    setCartFeedback(null);
    const idempotencyKey = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    try {
      const result = await addToCart({ sku: selectedVariant.sku, quantity, idempotencyKey });
      if (result.ok) {
        openCartDrawer({ addedProductName: product.name, trigger: addButtonRef.current });
      } else {
        setCartFeedback({ kind: "error", message: result.message });
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function handleBuyNow() {
    if (!selectedVariant || !isPurchasable || !checkoutEnabled || pendingAction !== null) return;
    setPendingAction("buy_now");
    setCartFeedback(null);
    const idempotencyKey = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
    try {
      const result = await startBuyNow({ sku: selectedVariant.sku, quantity, idempotencyKey });
      if (result.ok) {
        router.push("/checkout?source=buy-now");
      } else {
        setCartFeedback({ kind: "error", message: result.message });
      }
    } finally {
      setPendingAction(null);
    }
  }

  function jumpToReviews(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setActiveTab("reviews");
    window.requestAnimationFrame(() => {
      const target = document.getElementById("reviews");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.replaceState(null, "", "#reviews");
      }
    });
  }

  async function handleShare() {
    const shareUrl = window.location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: product.name, url: shareUrl });
        return;
      } catch {
        // Fall through to clipboard if cancelled or unavailable.
      }
    }
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setShareLabel("Link copied");
        window.setTimeout(() => setShareLabel("Share"), 2200);
      } catch {
        // Clipboard permission unavailable.
      }
    }
  }

  const singleVariationLabel = !hasMultipleVariations && selectedVariant?.attributes.length
    ? selectedVariant.attributes.map(attr => `${attr.name}: ${attr.label}`).join(" · ")
    : null;

  return (
    <>
      <section className="pdp-intro-section" aria-labelledby="pdp-title">
        <Container>
          <nav aria-label="Breadcrumb" className="pdp-breadcrumb">
            <ol role="list">
              <li><TextLink href="/">Home</TextLink></li>
              <li><ChevronRight size={14} aria-hidden="true" /><TextLink href="/#products">Products</TextLink></li>
              <li><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{product.name}</span></li>
            </ol>
          </nav>

          <div className="pdp-intro-grid">
            <div className="pdp-intro-media">
              <ProductGallery
                productName={product.name}
                images={galleryImages}
                selectedImageUrl={manualImageUrl ?? selectedVariant?.image?.url ?? galleryImages[0]?.url ?? null}
                onSelectImage={setManualImageUrl}
              />
            </div>

            <div className="pdp-intro-summary">
              {product.brand && <p className="pdp-brand">{product.brand.name}</p>}
              <SectionHeading as="h1" size="page" id="pdp-title" className="pdp-title">
                {product.name}
              </SectionHeading>

              <div className="pdp-rating-row">
                <a href="#reviews" className="pdp-rating-link" onClick={jumpToReviews}>
                  {product.rating.average !== null && product.rating.count > 0 ? (
                    <>
                      <span className="pdp-rating-stars" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={15}
                            fill={star <= Math.round(product.rating.average ?? 0) ? "currentColor" : "none"}
                            className={star <= Math.round(product.rating.average ?? 0) ? "pdp-star--filled" : "pdp-star--empty"}
                          />
                        ))}
                      </span>
                      <span className="pdp-rating-value">{product.rating.average.toFixed(2)}</span>
                      <span className="pdp-rating-count">
                        ({product.rating.count} {product.rating.count === 1 ? "review" : "reviews"})
                      </span>
                    </>
                  ) : (
                    <span className="pdp-rating-empty">No customer reviews yet</span>
                  )}
                </a>
              </div>

              <div className="pdp-price-block">
                <p className="pdp-price" data-unavailable={!effectivePrice || undefined}>
                  {effectivePrice ?? "Price unavailable"}
                </p>
                {regularPrice && regularPrice !== effectivePrice && (
                  <p className="pdp-regular-price">
                    <span className="sr-only">Regular price </span>
                    <s>{regularPrice}</s>
                  </p>
                )}
                {savings && (
                  <p className="pdp-savings-badge">
                    Save {savings.amount}{savings.percent ? ` (${savings.percent}% off)` : ""}
                  </p>
                )}
              </div>

              {(product.packageInformation || singleVariationLabel) && (
                <div className="pdp-package-info">
                  {singleVariationLabel && <p className="pdp-package-variant">{singleVariationLabel}</p>}
                  {product.packageInformation && (
                    <p className="pdp-package-text">Package: {product.packageInformation}</p>
                  )}
                </div>
              )}

              {shortBullets.length > 0 && (
                <ul className="pdp-short-bullets">
                  {shortBullets.map((bullet, index) => (
                    <li key={`${index}-${bullet.slice(0, 24)}`}>
                      <span className="pdp-bullet-icon" aria-hidden="true">
                        <Check size={12} strokeWidth={2.6} />
                      </span>
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}

              {hasMultipleVariations && (
                <div className="pdp-variations">
                  {product.attributes.map((attribute, attrIndex) => {
                    const prefixKeys = product.attributes.slice(0, attrIndex).map(item => item.key);
                    const selectedValue = selections[attribute.key];
                    return (
                      <fieldset key={attribute.key} className="pdp-variation-group">
                        <legend className="pdp-variation-label">
                          {attribute.name}
                          {selectedValue && (
                            <span className="pdp-variation-selected">
                              : {attribute.values.find(v => v.key === selectedValue)?.label ?? selectedValue}
                            </span>
                          )}
                        </legend>
                        <div className="pdp-variation-options">
                          {attribute.values.map((option) => {
                            const isSelected = selectedValue === option.key;
                            const candidate = { ...selections, [attribute.key]: option.key };
                            const isValidChoice = product.variants.some(variant =>
                              variantMatchesSelections(variant, candidate, [...prefixKeys, attribute.key]),
                            );
                            return (
                              <button
                                key={option.key}
                                type="button"
                                className="pdp-variation-option"
                                aria-pressed={isSelected}
                                disabled={!isValidChoice}
                                onClick={() => selectAttribute(attrIndex, attribute.key, option.key)}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
              )}

              <div className="pdp-purchase-controls">
                <div className="pdp-quantity-row">
                  <span className="pdp-quantity-label" id="pdp-qty-label">Quantity</span>
                  <div className="pdp-quantity-stepper" role="group" aria-labelledby="pdp-qty-label">
                    <button
                      type="button"
                      className="pdp-qty-btn"
                      aria-label="Decrease quantity"
                      disabled={!isPurchasable || quantity <= 1}
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    >
                      <Minus size={15} aria-hidden="true" />
                    </button>
                    <span className="pdp-qty-value" aria-live="polite">{quantity}</span>
                    <button
                      type="button"
                      className="pdp-qty-btn"
                      aria-label="Increase quantity"
                      disabled={!isPurchasable || quantity >= maxQty}
                      onClick={() => setQuantity(q => Math.min(maxQty, q + 1))}
                    >
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="pdp-cta-row">
                  <Button
                    variant="primary"
                    disabled={!isPurchasable || !checkoutEnabled || pendingAction !== null}
                    onClick={() => void handleBuyNow()}
                    className="pdp-cta-btn pdp-cta-btn--buy"
                  >
                    <Zap size={17} aria-hidden="true" />
                    {pendingAction === "buy_now" ? "Preparing..." : "Buy Now"}
                  </Button>
                  <Button
                    ref={addButtonRef}
                    variant="secondary"
                    disabled={!isPurchasable || !cartEnabled || pendingAction !== null}
                    onClick={() => void handleAddToCart()}
                    className="pdp-cta-btn pdp-cta-btn--cart"
                  >
                    <ShoppingCart size={17} aria-hidden="true" />
                    {pendingAction === "cart" ? "Adding..." : "Add to Cart"}
                  </Button>
                </div>

                {cartFeedback && (
                  <p className="pdp-cart-feedback pdp-cart-feedback--error" role="alert">
                    {cartFeedback.message}
                  </p>
                )}

                {!isPurchasable ? (
                  <p className="pdp-availability-note" role="status">
                    {isOutOfStock
                      ? "This variation is currently out of stock."
                      : "Online ordering is not yet enabled for this item. Contact our team below for product enquiries."}
                  </p>
                ) : !checkoutEnabled ? (
                  <p className="pdp-availability-note" role="status">
                    Add to Cart is active. Direct Buy Now checkout will be enabled when guest checkout launches.
                  </p>
                ) : null}
              </div>

              <PaymentTrustStrip config={paymentTrust} />

              <div className="pdp-utility-links">
                <TextLink
                  href={{ pathname: "/contact", query: { product: product.slug } }}
                  className="pdp-support-link"
                >
                  <HelpCircle size={16} aria-hidden="true" />
                  <span>Product &amp; order support</span>
                </TextLink>
                <button type="button" className="pdp-share-button" onClick={() => void handleShare()}>
                  {shareLabel === "Link copied"
                    ? <Check size={16} aria-hidden="true" />
                    : <Share2 size={16} aria-hidden="true" />}
                  <span>{shareLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <Section tone="stone" className="pdp-details-section" aria-label="Product details and customer reviews">
        <Container>
          <ProductDetailsTabs
            product={product}
            selectedVariant={selectedVariant}
            initialReviews={initialReviews}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            canSubmitReview={canSubmitReview}
            captchaConfig={captchaConfig}
          />
        </Container>
      </Section>

      {product.related.length > 0 && (
        <Section className="pdp-related-section" aria-labelledby="pdp-related-heading">
          <Container>
            <div className="pdp-related-header">
              <SectionHeading id="pdp-related-heading">Related Products</SectionHeading>
              <TextLink href="/businesses/fmcg-health-essentials#products" className="pdp-related-all">
                View FMCG Range <ArrowRight size={15} aria-hidden="true" />
              </TextLink>
            </div>
            <ul className="pdp-related-grid" role="list" data-count={Math.min(product.related.length, 4)}>
              {product.related.slice(0, 4).map((relatedItem) => (
                <ProductCard
                  key={relatedItem.slug}
                  product={relatedItem}
                  variant="compact"
                  imageSizes="96px"
                />
              ))}
            </ul>
          </Container>
        </Section>
      )}
    </>
  );
}
