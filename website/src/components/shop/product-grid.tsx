import { ProductCard } from "./product-card";
import type { Catalogue } from "@/lib/catalogue-product";

export function ProductGrid({ catalogue, className }: { catalogue: Catalogue; className: string }) {
  if (!catalogue.available) return <p className="catalogue-notice">Products are temporarily unavailable. Please check again shortly.</p>;
  if (!catalogue.products.length) return <p className="catalogue-notice">No products are currently listed.</p>;

  return (
    <ul className={`${className} product-card-grid`} role="list">
      {catalogue.products.map(product => (
        <ProductCard key={product.slug} product={product}
          imageSizes="(min-width: 1250px) 300px, (min-width: 900px) 24vw, 45vw" />
      ))}
    </ul>
  );
}
