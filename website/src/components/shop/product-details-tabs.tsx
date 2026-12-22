"use client";

import Image from "next/image";
import { useRef } from "react";
import type { CatalogueProductDetail, CatalogueReviewsPage, ProductVariantDetail } from "@/lib/catalogue-product";
import type { CaptchaClientConfig } from "@/lib/review-preview";
import { ProductReviews } from "./product-reviews";
import { RichText } from "./rich-text";

export type DetailTabKey = "description" | "additional" | "reviews";

type ProductDetailsTabsProps = {
  product: CatalogueProductDetail;
  selectedVariant: ProductVariantDetail | null;
  initialReviews: CatalogueReviewsPage | null;
  activeTab: DetailTabKey;
  onSelectTab: (tab: DetailTabKey) => void;
  canSubmitReview: boolean;
  captchaConfig: CaptchaClientConfig;
};

type SpecRow = { label: string; value: string };

function buildAdditionalRows(product: CatalogueProductDetail, selectedVariant: ProductVariantDetail | null): SpecRow[] {
  const rows: SpecRow[] = [];
  if (product.brand) rows.push({ label: "Brand", value: product.brand.name });
  if (product.categories.length > 0) {
    rows.push({ label: "Category", value: product.categories.map(c => c.name).join(", ") });
  }
  if (product.packageInformation) {
    rows.push({ label: "Package / Net contents", value: product.packageInformation });
  }
  if (selectedVariant) {
    rows.push({ label: "SKU", value: selectedVariant.sku });
    for (const attr of selectedVariant.attributes) {
      rows.push({ label: attr.name, value: attr.label });
    }
  }
  for (const spec of product.specifications) {
    if (spec.label.toLowerCase() === "package" && spec.value === product.packageInformation) continue;
    rows.push(spec);
  }
  return rows;
}

export function ProductDetailsTabs({
  product,
  selectedVariant,
  initialReviews,
  activeTab,
  onSelectTab,
  canSubmitReview,
  captchaConfig,
}: ProductDetailsTabsProps) {
  const tabRefs = useRef<Partial<Record<DetailTabKey, HTMLButtonElement | null>>>({});
  const additionalRows = buildAdditionalRows(product, selectedVariant);
  const hasRichDescription = Boolean(product.description?.trim());
  const supporting = product.supportingContent?.enabled ? product.supportingContent : null;
  const hasSupportingContent = Boolean(
    supporting && (supporting.image || supporting.heading || supporting.description),
  );
  const hasDescriptionContent = hasRichDescription
    || hasSupportingContent
    || Boolean(product.ingredients)
    || Boolean(product.usageInstructions)
    || Boolean(product.storageInstructions);

  const tabs: { key: DetailTabKey; label: string; available: boolean }[] = [
    { key: "description", label: "Description", available: hasDescriptionContent },
    { key: "additional", label: "Additional Information", available: additionalRows.length > 0 },
    {
      key: "reviews",
      label: product.rating.count > 0 ? `Reviews (${product.rating.count})` : "Reviews",
      available: true,
    },
  ];
  const visibleTabs = tabs.filter(tab => tab.available);
  const effectiveTab: DetailTabKey = visibleTabs.some(tab => tab.key === activeTab)
    ? activeTab
    : (visibleTabs[0]?.key ?? "reviews");

  function onTabKeyDown(currentKey: DetailTabKey, key: string) {
    const index = visibleTabs.findIndex(tab => tab.key === currentKey);
    if (index < 0) return;
    let nextIndex = index;
    if (key === "ArrowRight") nextIndex = (index + 1) % visibleTabs.length;
    else if (key === "ArrowLeft") nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
    else if (key === "Home") nextIndex = 0;
    else if (key === "End") nextIndex = visibleTabs.length - 1;
    else return;

    const nextTab = visibleTabs[nextIndex];
    onSelectTab(nextTab.key);
    tabRefs.current[nextTab.key]?.focus();
  }

  return (
    <div className="pdp-details-root">
      <div className="pdp-tablist" role="tablist" aria-label="Product details">
        {visibleTabs.map((tab) => {
          const selected = effectiveTab === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => { tabRefs.current[tab.key] = el; }}
              id={`pdp-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={tab.key === "reviews" ? "reviews" : `pdp-panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              className="pdp-tab"
              onClick={() => onSelectTab(tab.key)}
              onKeyDown={(event) => onTabKeyDown(tab.key, event.key)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {hasDescriptionContent && (
        <section
          id="pdp-panel-description"
          role="tabpanel"
          aria-labelledby="pdp-tab-description"
          className="pdp-tabpanel"
          hidden={effectiveTab !== "description"}
          data-active={effectiveTab === "description" || undefined}
        >
          <div className="pdp-description-grid" data-two-column={hasSupportingContent || undefined}>
            <div className="pdp-description-main">
              {hasRichDescription ? (
                <RichText html={product.description} />
              ) : (
                <div className="pdp-richtext">
                  {product.ingredients && (
                    <>
                      <h3>Ingredients</h3>
                      <p>{product.ingredients}</p>
                    </>
                  )}
                  {product.usageInstructions && (
                    <>
                      <h3>Usage &amp; Preparation</h3>
                      <p>{product.usageInstructions}</p>
                    </>
                  )}
                </div>
              )}
              {product.storageInstructions && (
                <div className="pdp-richtext pdp-storage-note">
                  <h3>Storage Instructions</h3>
                  <p>{product.storageInstructions}</p>
                </div>
              )}
            </div>

            {supporting && hasSupportingContent && (
              <aside className="pdp-supporting-col" aria-label={supporting.heading ?? "Product guidance"}>
                {supporting.image && (
                  <div className="pdp-supporting-media">
                    <Image
                      src={supporting.image.url}
                      alt={supporting.image.alt || supporting.heading || product.name}
                      fill
                      sizes="(min-width: 1024px) 460px, 92vw"
                      unoptimized={supporting.image.url.startsWith("https:")}
                    />
                  </div>
                )}
                {supporting.heading && (
                  <h3 className="pdp-supporting-heading">{supporting.heading}</h3>
                )}
                {supporting.description && (
                  <RichText html={supporting.description} className="pdp-supporting-richtext" />
                )}
              </aside>
            )}
          </div>
        </section>
      )}

      {additionalRows.length > 0 && (
        <section
          id="pdp-panel-additional"
          role="tabpanel"
          aria-labelledby="pdp-tab-additional"
          className="pdp-tabpanel"
          hidden={effectiveTab !== "additional"}
          data-active={effectiveTab === "additional" || undefined}
        >
          <dl className="pdp-spec-grid">
            {additionalRows.map((row) => (
              <div key={`${row.label}-${row.value}`} className="pdp-spec-item">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section
        id="reviews"
        role="tabpanel"
        aria-labelledby="pdp-tab-reviews"
        className="pdp-tabpanel pdp-tabpanel--reviews"
        hidden={effectiveTab !== "reviews"}
        data-active={effectiveTab === "reviews" || undefined}
      >
        <ProductReviews
          slug={product.slug}
          productName={product.name}
          initialReviews={initialReviews}
          fallbackRating={product.rating}
          canSubmitReview={canSubmitReview}
          captchaConfig={captchaConfig}
        />
      </section>
    </div>
  );
}
