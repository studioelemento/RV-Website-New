import Image from "next/image";
import type { Metadata } from "next";
import { ArrowRight, ChevronRight } from "lucide-react";
import { TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { businessDetails, type BusinessSlug } from "@/content/business-details";
import { cmsImageUnoptimized, safeCmsHref } from "@/lib/cms";
import "./detail.css";

export type BusinessHeroCmsData = {
  category: string;
  name: string;
  description: string;
  image: string;
  alt: string;
  illustrative?: boolean;
};

export type BusinessClosingCmsData = {
  heading: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
};

export function businessMetadata(slug: BusinessSlug): Metadata {
  const detail = businessDetails[slug];
  const title = `${detail.name} | RV Brothers Business Consortium`;
  const canonical = `https://rvbrothers.in/businesses/${slug}`;

  return {
    title,
    description: detail.description,
    alternates: { canonical },
    openGraph: {
      title, description: detail.description, url: canonical, siteName: "RV Brothers Business Consortium",
      type: "website", locale: "en_IN",
      images: [{ url: "https://rvbrothers.in/wp-content/uploads/2025/05/RV-Group-logo-1200x630-1.png", alt: "RV Brothers Business Consortium logo" }],
    },
  };
}

export function BusinessHero({ slug, cms }: { slug: BusinessSlug; cms?: Partial<BusinessHeroCmsData> }) {
  const base = businessDetails[slug];
  const name = cms?.name ?? base.name;
  const category = cms?.category ?? base.category;
  const description = cms?.description ?? base.description;
  const imgSrc = safeCmsHref(cms?.image, base.image.src);
  const alt = cms?.alt ?? base.image.alt;
  const illustrative = cms?.illustrative ?? ("illustrative" in base.image && base.image.illustrative);
  const appearance = slug === "industrial-fasteners-bearings" ? "industry"
    : slug === "educational-toys" ? "toys" : "consumer";

  return (
    <section className={`detail-hero detail-hero-${appearance}`} aria-labelledby="detail-title">
      <Container>
        <nav className="detail-breadcrumb" aria-label="Breadcrumb">
          <ol role="list">
            <li><TextLink href="/">Home</TextLink></li>
            <li><ChevronRight size={14} aria-hidden /><TextLink href="/businesses">Our Businesses</TextLink></li>
            <li><ChevronRight size={14} aria-hidden /><span aria-current="page">{name}</span></li>
          </ol>
        </nav>
        <div className="detail-hero-grid">
          <div>
            <p className="detail-label">{category}</p>
            <SectionHeading as="h1" size="page" id="detail-title">{name}</SectionHeading>
            <p className="detail-hero-description">{description}</p>
            {appearance === "consumer" && <TextLink href="#products" className="detail-button detail-products-link">
              Explore Products <ArrowRight size={17} aria-hidden />
            </TextLink>}
          </div>
          <figure>
            <div className="detail-hero-photo">
              <Image src={imgSrc} alt={alt} fill preload sizes="(min-width: 1440px) 670px, (min-width: 768px) 48vw, 92vw" unoptimized={cmsImageUnoptimized(imgSrc)} />
            </div>
            {illustrative && <figcaption>Illustrative photograph of learning through play.</figcaption>}
          </figure>
        </div>
      </Container>
    </section>
  );
}

export function DetailList({ entries }: { entries: readonly { title: string; description: string }[] }) {
  return (
    <ul className="detail-list" role="list">
      {entries.map(({ title, description }, idx) => (
        <li key={`${idx}-${title}`}><h3>{title}</h3><p>{description}</p></li>
      ))}
    </ul>
  );
}

export function BusinessClosing({ slug, cms }: { slug: BusinessSlug; cms?: Partial<BusinessClosingCmsData> }) {
  const base = businessDetails[slug].enquiry;
  const heading = cms?.heading ?? base.title;
  const description = cms?.description ?? base.description;
  const ctaLabel = cms?.ctaLabel ?? "Contact Us";
  const ctaHref = cms?.ctaHref ? safeCmsHref(cms.ctaHref, `/contact?business=${slug}`) : `/contact?business=${slug}`;

  return (
    <Section className="detail-closing" aria-labelledby="detail-enquiry">
      <Container>
        <div className="detail-closing-top">
          <div>
            <SectionHeading id="detail-enquiry">{heading}</SectionHeading>
            <p>{description}</p>
          </div>
          <TextLink className="detail-button detail-button-light" href={ctaHref}>
            {ctaLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
        </div>
        <nav className="detail-related" aria-label="Other businesses">
          <ul role="list">
            {Object.entries(businessDetails).filter(([key]) => key !== slug).map(([key, detail]) => (
              <li key={key}><TextLink href={`/businesses/${key}`}>{detail.name}</TextLink></li>
            ))}
          </ul>
        </nav>
      </Container>
    </Section>
  );
}
