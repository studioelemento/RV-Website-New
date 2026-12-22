import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { cmsImageUnoptimized, safeCmsHref } from "@/lib/cms";
import type { BusinessProfile } from "@/content/businesses";

export function BusinessShowcase({ business, reverse = false }: {
  business: BusinessProfile;
  reverse?: boolean;
}) {
  const titleId = `portfolio-${business.slug}`;
  const imgSrc = safeCmsHref(business.image.src, "/businesses/industrial-fasteners.png");

  return (
    <Section className="portfolio-showcase" tone={reverse ? "stone" : "white"} aria-labelledby={titleId}>
      <Container className={`portfolio-showcase-grid${reverse ? " portfolio-showcase-reverse" : ""}`}>
        <div className="portfolio-photo">
          <Image
            src={imgSrc}
            alt={business.image.alt}
            fill
            sizes="(min-width: 1440px) 650px, (min-width: 768px) 48vw, 92vw"
            unoptimized={cmsImageUnoptimized(imgSrc)}
          />
        </div>
        <div className="portfolio-showcase-copy">
          <p className="portfolio-label">{business.category}</p>
          <SectionHeading id={titleId}>{business.name}</SectionHeading>
          <p className="portfolio-introduction">{business.description}</p>
          <dl className="portfolio-offerings">
            {business.offerings.map(({ label, description }) => (
              <div key={label}><dt>{label}</dt><dd>{description}</dd></div>
            ))}
          </dl>
          <div className="portfolio-actions">
            <TextLink className="portfolio-button" href={`/businesses/${business.slug}`} aria-label={`Explore business: ${business.name}`}>
              Explore Business <ArrowRight size={17} aria-hidden />
            </TextLink>
            {business.productsHref && <TextLink className="portfolio-shop-link" href={business.productsHref}>Explore Products</TextLink>}
          </div>
        </div>
      </Container>
    </Section>
  );
}
