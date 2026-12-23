import Image from "next/image";
import { ArrowRight, Handshake, Layers3, ShieldCheck } from "lucide-react";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/actions";
import { ProductGrid } from "@/components/shop/product-grid";
import { getCatalogue } from "@/lib/catalogue";
import { clientLogoFrame } from "@/lib/client-logo-framing";
import { getHomepageArticles } from "@/lib/articles";
import { articleHref } from "@/lib/article-utils";
import { cmsImageUnoptimized, safeCmsHref } from "@/lib/cms";
import { companyStory, homeBusinesses, homeClients, homeCommitments, homeHero } from "@/content/home";

export type HomeHeroCmsData = {
  titleLines: string[];
  description: string;
  image: string;
  alt: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
};

export type HomeBusinessesCmsData = {
  heading: string;
  intro: string;
  actionLabel: string;
  items: { title: string; description: string; image: string; alt: string; href: string }[];
};

export type HomeProductsCmsData = {
  heading: string;
  ctaLabel: string;
  ctaHref: string;
  mode?: string;
  selectedProductSlugs?: string[];
};

export type HomeStoryCmsData = {
  label: string;
  heading: string;
  paragraphs: string[];
  image: string;
  alt: string;
  caption: string;
  ctaLabel: string;
  ctaHref: string;
};

export type HomeCommitmentsCmsData = {
  heading: string;
  description: string;
  items: { title: string; description: string }[];
};

export type HomeClientsCmsData = {
  heading: string;
  items: { name: string; image: string; alt?: string; url?: string }[];
};

export type HomeInsightsCmsData = {
  heading: string;
  ctaLabel: string;
  ctaHref: string;
};

export type HomeEnquiryCmsData = {
  heading: string;
  description: string;
  image: string;
  alt: string;
  ctaLabel: string;
  ctaHref: string;
};

export const DEFAULT_HOME_HERO_CMS: HomeHeroCmsData = {
  titleLines: [...homeHero.title],
  description: homeHero.description,
  image: homeHero.image,
  alt: homeHero.alt,
  primaryLabel: "Explore Our Businesses",
  primaryHref: "/businesses",
  secondaryLabel: "View Products",
  secondaryHref: "/#products",
};

export const DEFAULT_HOME_BUSINESSES_CMS: HomeBusinessesCmsData = {
  heading: "Our Businesses",
  intro: "From industrial supplies to learning through play and everyday essentials, each business serves a different need.",
  actionLabel: "Explore business",
  items: homeBusinesses.map((b) => ({ ...b })),
};

export const DEFAULT_HOME_PRODUCTS_CMS: HomeProductsCmsData = {
  heading: "Our Products",
  ctaLabel: "Explore FMCG Products",
  ctaHref: "/businesses/fmcg-health-essentials#products",
  mode: "FEATURED_CATALOGUE",
  selectedProductSlugs: [],
};

export const DEFAULT_HOME_STORY_CMS: HomeStoryCmsData = {
  label: "Our Story",
  heading: companyStory.title,
  paragraphs: [...companyStory.paragraphs],
  image: companyStory.image,
  alt: companyStory.alt,
  caption: companyStory.caption,
  ctaLabel: "Our Journey",
  ctaHref: "/about",
};

export const DEFAULT_HOME_COMMITMENTS_CMS: HomeCommitmentsCmsData = {
  heading: "Achievements and commitments",
  description:
    "From industrial supply to everyday essentials, our growth has been guided by dependable products and lasting customer relationships.",
  items: homeCommitments.map((c) => ({ ...c })),
};

export const DEFAULT_HOME_CLIENTS_CMS: HomeClientsCmsData = {
  heading: "Our Clients",
  items: homeClients.map((c) => ({ name: c.name, image: c.image, alt: c.name, url: "" })),
};

export const DEFAULT_HOME_INSIGHTS_CMS: HomeInsightsCmsData = {
  heading: "Our Insights",
  ctaLabel: "View All Insights",
  ctaHref: "/insights",
};

export const DEFAULT_HOME_ENQUIRY_CMS: HomeEnquiryCmsData = {
  heading: "Let’s create value together.",
  description: "For supply enquiries, distribution opportunities or a conversation about working together, get in touch.",
  image: "/businesses/industrial-fasteners.png",
  alt: "",
  ctaLabel: "Get in Touch",
  ctaHref: "/contact",
};

export function HomeHero({ cms = DEFAULT_HOME_HERO_CMS }: { cms?: HomeHeroCmsData }) {
  const lines = Array.isArray(cms.titleLines) && cms.titleLines.length > 0 ? cms.titleLines : DEFAULT_HOME_HERO_CMS.titleLines;
  const requestedImage = safeCmsHref(cms.image, homeHero.image);
  const isLegacyLandscape = ["/home/munnar-hills.webp", "/home/munnar-tea-estate.webp"].includes(requestedImage);
  const imgSrc = isLegacyLandscape ? homeHero.image : requestedImage;
  return (
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-hero-visual">
        <TextLink href="/businesses/industrial-fasteners-bearings" className="hero-division hero-division--industrial">
          <Image src={imgSrc} alt={isLegacyLandscape ? homeHero.alt : cms.alt} fill sizes="(min-width: 1024px) 28vw, 55vw" preload className="home-hero-image" unoptimized={cmsImageUnoptimized(imgSrc)} />
          <span>Industrial supply <ArrowRight size={18} aria-hidden /></span>
        </TextLink>
        <TextLink href="/businesses/educational-toys" className="hero-division hero-division--toys">
          <Image src="/businesses/educational-toys.png" alt="Colourful educational toys, puzzles and learning blocks" fill sizes="(min-width: 1024px) 23vw, 45vw" />
          <span>Learning through play <ArrowRight size={18} aria-hidden /></span>
        </TextLink>
        <TextLink href="/businesses/fmcg-health-essentials" className="hero-division hero-division--products">
          <Image src="/home/everyday-essentials-generated.png" alt="Illustrative arrangement of botanical powder, ginger, lime and glass containers" fill sizes="(min-width: 1024px) 23vw, 45vw" />
          <span>Everyday essentials <ArrowRight size={18} aria-hidden /></span>
        </TextLink>
      </div>
      <Container className="home-hero-content">
        <div className="home-hero-eyebrow" aria-hidden="true"><span />RV Brothers <span className="home-hero-eyebrow-divider" /> Business Consortium</div>
        <SectionHeading id="home-title" as="h1" size="hero">
          {lines.map((line, i) => <span className={i === lines.length - 1 ? "home-title-accent" : undefined} key={`${i}-${line}`}>{line}{" "}</span>)}
        </SectionHeading>
        <p>{cms.description}</p>
        <div className="home-hero-actions">
          <TextLink className="home-cta home-cta-light" href={safeCmsHref(cms.primaryHref, "/businesses")}>
            {cms.primaryLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
          <TextLink className="home-cta home-cta-outline" href={safeCmsHref(cms.secondaryHref, "/#products")}>
            {cms.secondaryLabel}
          </TextLink>
        </div>
      </Container>
    </section>
  );
}

export function BusinessShowcase({ cms = DEFAULT_HOME_BUSINESSES_CMS }: { cms?: HomeBusinessesCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_HOME_BUSINESSES_CMS.items;
  return (
    <Section aria-labelledby="home-businesses">
      <Container className="home-business-layout">
        <div className="home-business-intro">
          <SectionHeading id="home-businesses">{cms.heading}</SectionHeading>
          <p>{cms.intro}</p>
        </div>
        <div className="home-business-grid">
          {items.map(({ title, description, image, alt, href }, idx) => {
            const requestedImage = safeCmsHref(image, homeBusinesses[idx]?.image ?? "/businesses/industrial-fasteners.png");
            const imgSrc = requestedImage === "/businesses/fmcg.png" ? "/products/greenbae-veggie-vitals-pack.avif" : requestedImage;
            return (
              <TextLink key={`${idx}-${href}`} className="home-business" href={safeCmsHref(href, "/businesses")}>
                <Image
                  src={imgSrc}
                  alt={requestedImage === "/businesses/fmcg.png" ? "Greenbae Veggie Vitals product packaging" : alt || title}
                  fill
                  sizes="(min-width: 1250px) 340px, (min-width: 640px) 32vw, 92vw"
                  unoptimized={cmsImageUnoptimized(imgSrc)}
                />
                <div className="home-business-copy">
                  <SectionHeading as="h3" size="subheading">{title}</SectionHeading>
                  <p>{description}</p>
                  <span className="home-business-action">{cms.actionLabel || "Explore business"} <ArrowRight size={16} aria-hidden /></span>
                </div>
              </TextLink>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}

export async function ProductShowcase({ cms = DEFAULT_HOME_PRODUCTS_CMS }: { cms?: HomeProductsCmsData }) {
  const catalogue = await getCatalogue();
  let selected = catalogue;
  if (catalogue.available) {
    const requestedSlugs = Array.isArray(cms.selectedProductSlugs)
      ? cms.selectedProductSlugs.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    if (requestedSlugs.length > 0) {
      const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
      const ordered = requestedSlugs
        .map((slug) => bySlug.get(slug.trim()))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 4);
      selected = { ...catalogue, products: ordered.length > 0 ? ordered : catalogue.products.filter((p) => p.featured).slice(0, 4) };
    } else {
      selected = { ...catalogue, products: catalogue.products.filter((product) => product.featured).slice(0, 4) };
    }
  }

  return (
    <Section tone="stone" id="products" aria-labelledby="home-products">
      <Container>
        <div className="home-section-head home-section-head-action">
          <SectionHeading id="home-products">{cms.heading}</SectionHeading>
          <TextLink className="home-arrow-link" href={safeCmsHref(cms.ctaHref, "/businesses/fmcg-health-essentials#products")}>
            {cms.ctaLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
        </div>
        <ProductGrid catalogue={selected} className="home-product-grid" />
      </Container>
    </Section>
  );
}

export function CompanyStory({ cms = DEFAULT_HOME_STORY_CMS }: { cms?: HomeStoryCmsData }) {
  const paragraphs = Array.isArray(cms.paragraphs) ? cms.paragraphs : DEFAULT_HOME_STORY_CMS.paragraphs;
  const imgSrc = safeCmsHref(cms.image, companyStory.image);
  return (
    <Section aria-labelledby="home-story">
      <Container className="home-story">
        <figure>
          <div className="home-story-image">
            <Image
              src={imgSrc}
              alt={cms.alt}
              fill
              sizes="(min-width: 1250px) 590px, (min-width: 768px) 48vw, 92vw"
              unoptimized={cmsImageUnoptimized(imgSrc)}
            />
          </div>
          <figcaption>{cms.caption}</figcaption>
        </figure>
        <div className="home-story-copy">
          <p className="home-section-label">{cms.label}</p>
          <SectionHeading id="home-story">{cms.heading}</SectionHeading>
          {paragraphs.map((paragraph, i) => <p key={`${i}-${paragraph.slice(0, 24)}`}>{paragraph}</p>)}
          <TextLink className="home-arrow-link" href={safeCmsHref(cms.ctaHref, "/about")}>
            {cms.ctaLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
        </div>
      </Container>
    </Section>
  );
}

export function AchievementsSection({ cms = DEFAULT_HOME_COMMITMENTS_CMS }: { cms?: HomeCommitmentsCmsData }) {
  const icons = [ShieldCheck, Layers3, Handshake];
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_HOME_COMMITMENTS_CMS.items;
  return (
    <Section tone="stone" aria-labelledby="home-commitments">
      <Container className="home-commitments">
        <div className="home-section-head">
          <SectionHeading id="home-commitments">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <ul>
          {items.map(({ title, description }, index) => {
            const Icon = icons[index % icons.length];
            return <li key={`${index}-${title}`}>
              <Icon size={25} strokeWidth={1.55} aria-hidden />
              <div><h3>{title}</h3><p>{description}</p></div>
            </li>;
          })}
        </ul>
      </Container>
    </Section>
  );
}

export function ClientLogos({ cms = DEFAULT_HOME_CLIENTS_CMS }: { cms?: HomeClientsCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_HOME_CLIENTS_CMS.items;
  return (
    <Section className="home-client-section" aria-labelledby="home-clients">
      <Container className="home-client-layout">
        <div className="home-client-intro">
          <span className="home-client-eyebrow"><Handshake size={17} aria-hidden /> Relationships that matter</span>
          <SectionHeading id="home-clients" size="section">{cms.heading}</SectionHeading>
          <p>Across industries.<br />Built on relationships.</p>
          <span className="home-client-rule" aria-hidden />
        </div>
        <ul className="home-client-logos">
          {items.map(({ name, image, alt, url }, idx) => {
            const imgSrc = image.trim() ? safeCmsHref(image, "") : "";
            const frame = clientLogoFrame(imgSrc);
            const imgEl = (
              <Image
                src={imgSrc}
                alt={alt || name}
                {...(frame ? frame.intrinsic : { fill: true })}
                sizes="(min-width: 768px) 180px, 120px"
                unoptimized={cmsImageUnoptimized(imgSrc)}
                style={frame?.image}
              />
            );
            const safeUrl = url && url.trim() ? safeCmsHref(url, "") : "";
            return (
              <li key={`${idx}-${name}`}>
                <div className="home-client-logo-stage">
                  {imgSrc ? <div className={frame ? "home-client-art home-client-art--framed" : "home-client-art"} style={frame?.box}>
                  {safeUrl ? (
                    <a href={safeUrl} rel="noopener noreferrer" target="_blank" aria-label={name}>{imgEl}</a>
                  ) : imgEl}
                  </div> : <span className="home-client-text">{name}</span>}
                </div>
                <p className="home-client-name">{name}</p>
              </li>
            );
          })}
        </ul>
      </Container>
    </Section>
  );
}

export async function InsightsShowcase({ cms = DEFAULT_HOME_INSIGHTS_CMS }: { cms?: HomeInsightsCmsData }) {
  const result = await getHomepageArticles(3);

  return (
    <Section tone="stone" aria-labelledby="home-insights">
      <Container>
        <div className="home-section-head home-section-head-action">
          <SectionHeading id="home-insights">{cms.heading}</SectionHeading>
          <TextLink className="home-arrow-link" href={safeCmsHref(cms.ctaHref, "/insights")}>
            {cms.ctaLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
        </div>
        {result.status === "unavailable" ? (
          <p className="home-insight-empty" role="status">
            Insights are temporarily unavailable. Please try again shortly.
          </p>
        ) : result.items.length === 0 ? (
          <p className="home-insight-empty" role="status">
            Verified insights and company announcements will appear here once published.
          </p>
        ) : (
          <div className="home-insight-grid">
            {result.items.map((article) => {
              const href = articleHref(article.slug);
              return (
                <article key={article.slug}>
                  <div className="home-insight-image">
                    {article.featuredImage ? (
                      <Image
                        src={article.featuredImage.url}
                        alt={article.featuredImage.alt || article.title}
                        fill
                        sizes="(min-width: 1100px) 400px, (min-width: 700px) 32vw, 92vw"
                        unoptimized={article.featuredImage.url.startsWith("https:")}
                      />
                    ) : (
                      <span className="home-insight-image-fallback">{article.category.name}</span>
                    )}
                  </div>
                  <h3>{article.title}</h3>
                  <p>{article.excerpt}</p>
                  <TextLink className="home-arrow-link" href={href} aria-label={`Read ${article.title}`}>
                    Read article <ArrowRight size={17} aria-hidden />
                  </TextLink>
                </article>
              );
            })}
          </div>
        )}
      </Container>
    </Section>
  );
}

export function BusinessEnquiryCTA({ cms = DEFAULT_HOME_ENQUIRY_CMS }: { cms?: HomeEnquiryCmsData }) {
  const requestedImage = safeCmsHref(cms.image, "/businesses/industrial-fasteners.png");
  const imgSrc = requestedImage.startsWith("/home/munnar-") ? "/businesses/industrial-fasteners.png" : requestedImage;
  return (
    <Section className="home-enquiry" aria-labelledby="home-enquiry">
      <Image className="home-enquiry-image" src={imgSrc} alt={cms.alt ?? ""} fill sizes="100vw" unoptimized={cmsImageUnoptimized(imgSrc)} />
      <Container className="home-enquiry-inner">
        <div>
          <SectionHeading id="home-enquiry">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <TextLink className="home-cta home-cta-light" href={safeCmsHref(cms.ctaHref, "/contact")}>
          {cms.ctaLabel} <ArrowRight size={17} aria-hidden />
        </TextLink>
      </Container>
    </Section>
  );
}
