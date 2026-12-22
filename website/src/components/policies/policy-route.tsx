import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container, Section } from "@/components/ui/layout";
import { getPolicyBySlug, policiesFunctionalityEnabled } from "@/lib/policies";
import { requireSitePreview } from "@/lib/preview";
import { PolicyPageView } from "./policy-page-view";

export async function buildPolicyMetadata(slug: string): Promise<Metadata> {
  if (!policiesFunctionalityEnabled()) {
    return { robots: { index: false, follow: false } };
  }
  const result = await getPolicyBySlug(slug);
  if (result.status !== "ok") {
    return { robots: { index: false, follow: false } };
  }
  const { policy } = result;
  const previewNoIndex =
    process.env.NODE_ENV !== "production"
    || process.env.ENABLE_SITE_PREVIEW === "true"
    || policy.isPreviewDraft;

  return {
    title: policy.seoTitle,
    description: policy.seoDescription,
    alternates: { canonical: `/${policy.slug}` },
    robots: {
      index: !previewNoIndex,
      follow: !previewNoIndex,
    },
  };
}

export async function renderPolicyRoute(slug: string) {
  await requireSitePreview();
  if (!policiesFunctionalityEnabled()) {
    notFound();
  }

  const result = await getPolicyBySlug(slug);
  if (result.status === "not_found") {
    notFound();
  }
  if (result.status === "unavailable") {
    return (
      <Section tone="stone">
        <Container>
          <div className="policy-support-box" role="status">
            <h1>Policy temporarily unavailable</h1>
            <p>
              We could not load this policy document right now. Please try again shortly or contact our support team.
            </p>
            <div className="policy-support-actions">
              <Link href="/contact" className="rv-button rv-button--primary">
                Contact Support
              </Link>
            </div>
          </div>
        </Container>
      </Section>
    );
  }

  return <PolicyPageView policy={result.policy} />;
}
