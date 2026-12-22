import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { TextLink } from "@/components/ui/actions";
import { Container, SectionHeading } from "@/components/ui/layout";
import "./internal-page-hero.css";

type InternalPageHeroProps = {
  label: string;
  title: string;
  description: string;
  image: { src: string; alt: string };
};

export function Breadcrumbs({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="internal-breadcrumb">
      <ol role="list">
        <li><TextLink href="/">Home</TextLink></li>
        <li><ChevronRight size={14} aria-hidden /><span aria-current="page">{current}</span></li>
      </ol>
    </nav>
  );
}

export function InternalPageHero({ label, title, description, image }: InternalPageHeroProps) {
  return (
    <section className="internal-hero" aria-labelledby="internal-page-title">
      <Container>
        <Breadcrumbs current={label} />
        <div className="internal-hero-grid">
          <div className="internal-hero-copy">
            <SectionHeading as="h1" size="page" id="internal-page-title"><span className="internal-hero-label">{label}{" "}</span>{title}</SectionHeading>
            <p>{description}</p>
          </div>
          <div className="internal-hero-image">
            <Image src={image.src} alt={image.alt} fill preload sizes="(min-width: 1440px) 740px, (min-width: 768px) 50vw, 92vw" />
          </div>
        </div>
      </Container>
    </section>
  );
}
