import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/components/shop/product-detail-view";
import { Container } from "@/components/ui/layout";
import { getCatalogueProductPreview } from "@/lib/catalogue";
import { getPaymentTrustConfig } from "@/lib/payment-trust";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Draft Preview | RV Brothers Business Consortium",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AdminProductPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await getCatalogueProductPreview(token);
  if (result.status !== "ok") {
    notFound();
  }

  const paymentTrust = getPaymentTrustConfig();

  return (
    <>
      <div
        role="status"
        style={{
          background: "#102B3F",
          color: "#FFFFFF",
          padding: "0.7rem 0",
          fontSize: "0.86rem",
          borderBottom: "1px solid #294B60",
        }}
      >
        <Container>
          <strong>Authenticated Admin Draft Preview</strong> — This temporary preview reflects unsaved or draft catalogue changes and is not publicly indexed or purchasable.
        </Container>
      </div>
      <ProductDetailView
        product={result.product}
        initialReviews={null}
        paymentTrust={paymentTrust}
        canSubmitReview={false}
        captchaConfig={{ configured: false, enabled: false, provider: "turnstile", siteKey: "" }}
      />
    </>
  );
}
