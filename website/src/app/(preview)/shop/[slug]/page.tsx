import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ProductDetailView } from "@/components/shop/product-detail-view";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { getCatalogueProduct, getCatalogueReviews } from "@/lib/catalogue";
import type { CatalogueProductDetail } from "@/lib/catalogue-product";
import { getPaymentTrustConfig } from "@/lib/payment-trust";
import { requireSitePreview, siteAccessEnabled } from "@/lib/preview";
import { getCaptchaClientConfig, reviewSubmissionEnabled } from "@/lib/review-preview";
import { getCanonicalOrigin, isSitePubliclyIndexable } from "@/lib/seo";

const siteOrigin = getCanonicalOrigin;

function absoluteMediaUrl(url: string) {
  if (url.startsWith("https://")) return url;
  return new URL(url, siteOrigin()).href;
}

function socialShareImageUrl(url: string) {
  if (url.startsWith("https://")) return url;
  return `${siteOrigin()}/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`;
}

function isPreviewMode() {
  return !isSitePubliclyIndexable();
}

function buildProductJsonLd(product: CatalogueProductDetail) {
  const canonicalUrl = product.seo.canonicalUrl ?? `${siteOrigin()}/shop/${encodeURIComponent(product.seo.canonicalSlug)}`;
  const primaryVariant = product.variants[0];
  const images = product.images.map(image => absoluteMediaUrl(image.url));

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url: canonicalUrl,
  };

  if (product.shortDescription) data.description = product.shortDescription;
  if (images.length > 0) data.image = images;
  if (product.brand) {
    data.brand = { "@type": "Brand", name: product.brand.name };
  }
  if (product.variants.length === 1 && primaryVariant) {
    data.sku = primaryVariant.sku;
  }

  if (product.rating.count > 0 && product.rating.average !== null) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating.average,
      reviewCount: product.rating.count,
      bestRating: 5,
      worstRating: 1,
    };
  }

  const effectiveAmounts = product.variants
    .map(variant => variant.price.effective)
    .filter((value): value is string => value !== null)
    .map(Number)
    .filter(Number.isFinite);

  if (product.purchasable && effectiveAmounts.length > 0) {
    const lowPrice = Math.min(...effectiveAmounts).toFixed(2);
    const highPrice = Math.max(...effectiveAmounts).toFixed(2);
    const availabilityUrl =
      product.availability === "IN_STOCK"
        ? "https://schema.org/InStock"
        : product.availability === "OUT_OF_STOCK"
          ? "https://schema.org/OutOfStock"
          : product.availability === "BACKORDER"
            ? "https://schema.org/BackOrder"
            : undefined;

    if (lowPrice === highPrice) {
      data.offers = {
        "@type": "Offer",
        priceCurrency: "INR",
        price: lowPrice,
        url: canonicalUrl,
        ...(availabilityUrl && { availability: availabilityUrl }),
      };
    } else {
      data.offers = {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice,
        highPrice,
        offerCount: product.variants.length,
        ...(availabilityUrl && { availability: availabilityUrl }),
      };
    }
  }

  return JSON.stringify(data);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  if (!siteAccessEnabled()) {
    return { robots: { index: false, follow: false } };
  }

  const { slug } = await params;
  const result = await getCatalogueProduct(slug);
  if (result.status === "redirect") {
    permanentRedirect(`/shop/${encodeURIComponent(result.slug)}`);
  }
  if (result.status !== "ok") {
    return {
      title: result.status === "not_found"
        ? "Product Not Found | RV Brothers Business Consortium"
        : "Product Temporarily Unavailable | RV Brothers Business Consortium",
      robots: { index: false, follow: false },
    };
  }

  const { product } = result;
  const title = product.seo.title ?? `${product.name} | RV Brothers Business Consortium`;
  const description = product.seo.description
    ?? product.shortDescription
    ?? `Explore ${product.name} from RV Brothers Business Consortium.`;
  const canonical = product.seo.canonicalUrl ?? `https://rvbrothers.in/shop/${encodeURIComponent(product.seo.canonicalSlug)}`;
  const ogTitle = product.seo.openGraphTitle ?? title;
  const ogDescription = product.seo.openGraphDescription ?? description;
  const ogImage = product.image ?? product.images[0] ?? product.seo.openGraphImage;
  const allowIndex = !isPreviewMode() && product.seo.indexable;

  return {
    title,
    description,
    alternates: { canonical },
    robots: allowIndex ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      siteName: "RV Brothers Business Consortium",
      type: "website",
      locale: "en_IN",
      ...(ogImage && {
        images: [
          {
            url: socialShareImageUrl(ogImage.url),
            width: 640,
            height: 640,
            alt: ogImage.alt || product.name,
          },
        ],
      }),
    },
    ...(ogImage && {
      twitter: {
        card: "summary_large_image",
        title: ogTitle,
        description: ogDescription,
        images: [socialShareImageUrl(ogImage.url)],
      },
    }),
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireSitePreview();
  const { slug } = await params;
  const result = await getCatalogueProduct(slug);

  if (result.status === "redirect") {
    permanentRedirect(`/shop/${encodeURIComponent(result.slug)}`);
  }
  if (result.status === "not_found") notFound();

  if (result.status === "unavailable") {
    return (
      <Section tone="stone" className="preview-intro" aria-labelledby="pdp-unavailable-title">
        <Container>
          <SectionHeading as="h1" size="page" id="pdp-unavailable-title">
            Product temporarily unavailable
          </SectionHeading>
          <p>We could not load product information right now. Please check again shortly.</p>
          <p className="detail-products-link">
            <Link href="/#products" className="rv-text-link">Return to products</Link>
          </p>
        </Container>
      </Section>
    );
  }

  const reviewsResult = await getCatalogueReviews(result.product.slug, 1, 6, "newest");
  const initialReviews = reviewsResult.status === "ok" ? reviewsResult.reviews : null;
  const paymentTrust = getPaymentTrustConfig();
  const canSubmitReview = reviewSubmissionEnabled();
  const captchaConfig = getCaptchaClientConfig();
  const structuredData = buildProductJsonLd(result.product);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData }}
      />
      <ProductDetailView
        product={result.product}
        initialReviews={initialReviews}
        paymentTrust={paymentTrust}
        canSubmitReview={canSubmitReview}
        captchaConfig={captchaConfig}
      />
    </>
  );
}
