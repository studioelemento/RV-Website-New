import Link from "next/link";
import type { PublicPolicyDocument } from "@shared/policies";
import { Container, Section } from "@/components/ui/layout";
import { PolicyRichText } from "./policy-rich-text";
import "./policies.css";

function formatPolicyDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function PolicyPageView({ policy }: { policy: PublicPolicyDocument }) {
  const effectiveLabel = formatPolicyDate(policy.effectiveAt);

  return (
    <>
      <Section tone="stone" className="policy-intro" aria-labelledby="policy-page-title">
        <Container>
          <nav aria-label="Breadcrumb" className="policy-breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{policy.title}</span>
          </nav>

          <p className="policy-eyebrow">WEBSITE POLICY</p>
          <h1 id="policy-page-title" className="policy-intro-title">
            {policy.title}
          </h1>
          <p className="policy-intro-summary">{policy.summary}</p>

          <div className="policy-meta-bar">
            <span className="policy-meta-version">Version {policy.versionCode}</span>
            <span aria-hidden="true">·</span>
            <span>
              {effectiveLabel ? `Effective ${effectiveLabel}` : "Pending formal effective date"}
            </span>
          </div>

          {policy.isPreviewDraft && (
            <p className="policy-draft-notice" role="note">
              Draft policy preview — reflects owner-approved business configuration and remains subject to final owner and legal review prior to production publication.
            </p>
          )}
        </Container>
      </Section>

      <Section className="policy-body-section">
        <Container>
          <div className="policy-layout">
            {policy.headings.length > 0 && (
              <>
                <details className="policy-mobile-toc">
                  <summary>On this page</summary>
                  <ul>
                    {policy.headings.map((h) => (
                      <li key={h.id}>
                        <a
                          href={`#${h.id}`}
                          className={`policy-toc-link ${h.level === 3 ? "policy-toc-link--sub" : ""}`}
                        >
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>

                <aside className="policy-desktop-toc" aria-label="Table of contents">
                  <p className="policy-toc-title">On this page</p>
                  <ul className="policy-toc-list">
                    {policy.headings.map((h) => (
                      <li key={h.id}>
                        <a
                          href={`#${h.id}`}
                          className={`policy-toc-link ${h.level === 3 ? "policy-toc-link--sub" : ""}`}
                        >
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </aside>
              </>
            )}

            <div className="policy-content-column">
              <PolicyRichText html={policy.contentHtml} headings={policy.headings} />

              <aside className="policy-support-box" aria-labelledby="policy-support-heading">
                <h2 id="policy-support-heading">Questions or Consumer Grievances?</h2>
                <p>
                  RV Brothers acknowledges privacy queries and consumer grievances within 24 hours and resolves complaints within applicable statutory timelines.
                </p>
                <div className="policy-support-actions">
                  <Link href="/contact" className="rv-button rv-button--primary">
                    Contact Support
                  </Link>
                  <a href="mailto:services.rvgroup@gmail.com" className="rv-text-link">
                    services.rvgroup@gmail.com
                  </a>
                </div>
              </aside>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}
