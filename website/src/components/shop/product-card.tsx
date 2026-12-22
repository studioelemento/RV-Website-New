import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import type { ReactNode } from "react";
import { TextLink } from "@/components/ui/actions";
import { productHref, productPrice, type CatalogueProduct } from "@/lib/catalogue-product";
import { ProductSelectTracker } from "./product-select-tracker";
import "./product-card.css";

type ProductCardProps = {
  product: CatalogueProduct;
  imageSizes: string;
  action?: ReactNode;
  variant?: "vertical" | "compact";
};

const imageFraming: Record<string, "inset" | "full" | "close"> = {
  "/products/greenbae-nutri-mix.png": "inset",
  "/products/greenbae-veggie-vitals-pack.avif": "inset",
  "/products/micae-ginger-can-pack.jpg": "full",
  "/products/hairoca-hair-oil.png": "close",
};

export function ProductCard({ product, imageSizes, action, variant = "vertical" }: ProductCardProps) {
  const label = `View ${product.name}`;
  const href = productHref(product.slug);
  const { image, rating } = product;

  if (variant === "compact") {
    return (
      <li className="product-card-compact-item">
        <ProductSelectTracker productSlug={product.slug} productName={product.name} price={product.price.min !== null ? Number(product.price.min) : null}>
        <Link href={href} className="product-card-compact" aria-label={label}>
          <span className="product-card-compact-media">
            {image && (
              <Image
                src={image.url}
                alt={image.alt}
                fill
                sizes={imageSizes}
                unoptimized={image.url.startsWith("https:")}
              />
            )}
          </span>
          <span className="product-card-compact-body">
            {product.brand && <span className="product-card-compact-brand">{product.brand.name}</span>}
            <span className="product-card-compact-name">{product.name}</span>
            {rating.average !== null && rating.count > 0 && (
              <span className="product-card-compact-rating">
                <span className="sr-only">{rating.average} out of 5 from {rating.count} reviews</span>
                <Star size={13} aria-hidden="true" fill="currentColor" />
                <span aria-hidden="true">{rating.average.toFixed(2)} ({rating.count})</span>
              </span>
            )}
            <span className="product-card-compact-price" data-unavailable={product.price.min === null || undefined}>
              {productPrice(product.price)}
            </span>
          </span>
        </Link>
        </ProductSelectTracker>
      </li>
    );
  }

  const size = product.packageInformation?.includes(" is listed;") ? null : product.packageInformation;

  return (
    <li className="product-card">
      <ProductSelectTracker productSlug={product.slug} productName={product.name} price={product.price.min !== null ? Number(product.price.min) : null}>
      <TextLink href={href} aria-label={label} className="product-card-image" data-framing={image ? imageFraming[image.url] : undefined}>
        {image && <span className="product-card-art">
          <Image src={image.url} alt={image.alt} fill sizes={imageSizes} unoptimized={image.url.startsWith("https:")} />
        </span>}
      </TextLink>
      <p className="product-card-brand" hidden={!product.brand}>{product.brand?.name}</p>
      <h3 className="product-card-name"><TextLink href={href}>{product.name}</TextLink></h3>
      <p className="product-card-size" hidden={!size}>{size}</p>
      {rating.average !== null && rating.count > 0 && (
        <p className="product-card-rating">
          <span className="sr-only">{rating.average} out of 5 from {rating.count} approved reviews</span>
          <Star size={14} aria-hidden fill="currentColor" /> <span aria-hidden>{rating.average.toFixed(2)} ({rating.count})</span>
        </p>
      )}
      <p className="product-card-price" data-unavailable={product.price.min === null || undefined}>{productPrice(product.price)}</p>
      <div className="product-card-actions">
        {action ?? (
          <TextLink href={href} aria-label={label} className="product-card-action">
            View Product <ArrowRight size={16} aria-hidden />
          </TextLink>
        )}
      </div>
      </ProductSelectTracker>
    </li>
  );
}
