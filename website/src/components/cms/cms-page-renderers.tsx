import { ArrowRight } from "lucide-react";
import {
  AboutClosing,
  CompanyAchievements,
  CompanyIntroduction,
  CompanyTimeline,
  CorporateValues,
  DEFAULT_ABOUT_ACHIEVEMENTS_CMS,
  DEFAULT_ABOUT_CLOSING_CMS,
  DEFAULT_ABOUT_COMPANY_CMS,
  DEFAULT_ABOUT_JOURNEY_CMS,
  DEFAULT_ABOUT_LEADERSHIP_CMS,
  DEFAULT_ABOUT_VALUES_CMS,
  LeadershipProfiles,
} from "@/components/about/sections";
import {
  ConsumerContent,
  DEFAULT_CONSUMER_DETAIL_CMS,
  DEFAULT_INDUSTRIAL_DETAIL_CMS,
  DEFAULT_TOYS_DETAIL_CMS,
  IndustrialContent,
  ToysContent,
} from "@/components/businesses/detail-content";
import { BusinessClosing, BusinessHero } from "@/components/businesses/detail-shell";
import { BusinessShowcase as PortfolioShowcase } from "@/components/businesses/showcase";
import {
  AchievementsSection,
  BusinessEnquiryCTA,
  BusinessShowcase,
  ClientLogos,
  CompanyStory,
  DEFAULT_HOME_BUSINESSES_CMS,
  DEFAULT_HOME_CLIENTS_CMS,
  DEFAULT_HOME_COMMITMENTS_CMS,
  DEFAULT_HOME_ENQUIRY_CMS,
  DEFAULT_HOME_HERO_CMS,
  DEFAULT_HOME_INSIGHTS_CMS,
  DEFAULT_HOME_PRODUCTS_CMS,
  DEFAULT_HOME_STORY_CMS,
  HomeHero,
  InsightsShowcase,
  ProductShowcase,
} from "@/components/home/sections";
import { Breadcrumbs, InternalPageHero } from "@/components/site/internal-page-hero";
import { TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { aboutHero } from "@/content/about";
import { businessDetails, type BusinessSlug } from "@/content/business-details";
import { businessCommitments, businessPortfolio, type BusinessProfile } from "@/content/businesses";
import {
  orderedCmsSectionKeys,
  resolveCmsSection,
  safeCmsHref,
  type CmsFetchResult,
} from "@/lib/cms";

const HOME_DEFAULT_ORDER = [
  "hero",
  "businesses",
  "products",
  "story",
  "commitments",
  "clients",
  "insights",
  "enquiry",
] as const;

export function HomePageCmsView({ cms }: { cms: CmsFetchResult }) {
  const orderedKeys = orderedCmsSectionKeys(cms, HOME_DEFAULT_ORDER);

  const hero = resolveCmsSection(cms, "hero", DEFAULT_HOME_HERO_CMS);
  const businesses = resolveCmsSection(cms, "businesses", DEFAULT_HOME_BUSINESSES_CMS);
  const products = resolveCmsSection(cms, "products", DEFAULT_HOME_PRODUCTS_CMS);
  const story = resolveCmsSection(cms, "story", DEFAULT_HOME_STORY_CMS);
  const commitments = resolveCmsSection(cms, "commitments", DEFAULT_HOME_COMMITMENTS_CMS);
  const clients = resolveCmsSection(cms, "clients", DEFAULT_HOME_CLIENTS_CMS);
  const insights = resolveCmsSection(cms, "insights", DEFAULT_HOME_INSIGHTS_CMS);
  const enquiry = resolveCmsSection(cms, "enquiry", DEFAULT_HOME_ENQUIRY_CMS);

  return (
    <>
      {orderedKeys.map((key) => {
        switch (key) {
          case "hero":
            return hero.visible ? <HomeHero key="hero" cms={hero.data} /> : null;
          case "businesses":
            return businesses.visible ? <BusinessShowcase key="businesses" cms={businesses.data} /> : null;
          case "products":
            return products.visible ? <ProductShowcase key="products" cms={products.data} /> : null;
          case "story":
            return story.visible ? <CompanyStory key="story" cms={story.data} /> : null;
          case "commitments":
            return commitments.visible ? <AchievementsSection key="commitments" cms={commitments.data} /> : null;
          case "clients":
            return clients.visible ? <ClientLogos key="clients" cms={clients.data} /> : null;
          case "insights":
            return insights.visible ? <InsightsShowcase key="insights" cms={insights.data} /> : null;
          case "enquiry":
            return enquiry.visible ? <BusinessEnquiryCTA key="enquiry" cms={enquiry.data} /> : null;
          default:
            return null;
        }
      })}
    </>
  );
}

const ABOUT_DEFAULT_ORDER = [
  "hero",
  "company",
  "journey",
  "leadership",
  "values",
  "achievements",
  "closing",
] as const;

const DEFAULT_ABOUT_HERO_CMS = {
  label: aboutHero.label,
  heading: aboutHero.title,
  description: aboutHero.description,
  image: aboutHero.image.src,
  alt: aboutHero.image.alt,
};

export function AboutPageCmsView({ cms }: { cms: CmsFetchResult }) {
  const orderedKeys = orderedCmsSectionKeys(cms, ABOUT_DEFAULT_ORDER);
  const hero = resolveCmsSection(cms, "hero", DEFAULT_ABOUT_HERO_CMS);
  const heroImage = safeCmsHref(hero.data.image, aboutHero.image.src);
  // Replace retired stock defaults while retaining custom CMS artwork.
  const useDefaultHeroImage = [aboutHero.image.src, "/home/munnar-tea-estate.webp", "/home/munnar-hills.webp", "/businesses/industrial-fasteners.png"].includes(heroImage);
  const company = resolveCmsSection(cms, "company", DEFAULT_ABOUT_COMPANY_CMS);
  const journey = resolveCmsSection(cms, "journey", DEFAULT_ABOUT_JOURNEY_CMS);
  const leadership = resolveCmsSection(cms, "leadership", DEFAULT_ABOUT_LEADERSHIP_CMS);
  const values = resolveCmsSection(cms, "values", DEFAULT_ABOUT_VALUES_CMS);
  const achievements = resolveCmsSection(cms, "achievements", DEFAULT_ABOUT_ACHIEVEMENTS_CMS);
  const closing = resolveCmsSection(cms, "closing", DEFAULT_ABOUT_CLOSING_CMS);

  return (
    <>
      {orderedKeys.map((key) => {
        switch (key) {
          case "hero":
            return hero.visible ? (
              <InternalPageHero
                key="hero"
                label={hero.data.label}
                title={hero.data.heading}
                description={hero.data.description}
                image={useDefaultHeroImage ? aboutHero.image : { src: heroImage, alt: hero.data.alt }}
              />
            ) : null;
          case "company":
            return company.visible ? <CompanyIntroduction key="company" cms={company.data} /> : null;
          case "journey":
            return journey.visible ? <CompanyTimeline key="journey" cms={journey.data} /> : null;
          case "leadership":
            return leadership.visible ? <LeadershipProfiles key="leadership" cms={leadership.data} /> : null;
          case "values":
            return values.visible ? <CorporateValues key="values" cms={values.data} /> : null;
          case "achievements":
            return achievements.visible ? <CompanyAchievements key="achievements" cms={achievements.data} /> : null;
          case "closing":
            return closing.visible ? <AboutClosing key="closing" cms={closing.data} /> : null;
          default:
            return null;
        }
      })}
    </>
  );
}

const DEFAULT_BUSINESSES_HERO = {
  label: "Our Businesses",
  headingLine1: "Diverse businesses. ",
  headingLine2: "A common purpose.",
  description:
    "We started with industrial supply and grew into educational toys and everyday health essentials. Across all three businesses, we focus on supplying dependable products and building lasting customer relationships.",
};

const DEFAULT_BUSINESSES_COMMITMENTS = {
  heading: "What our businesses have in common",
  items: businessCommitments.map((c) => ({ ...c })),
};

const DEFAULT_BUSINESSES_CLOSING = {
  heading: "Let’s discuss how we can work together.",
  description: "Get in touch about supply, distribution, or partnership opportunities.",
  ctaLabel: "Contact Us",
  ctaHref: "/contact",
};

type DivisionOverviewData = {
  category: string;
  name: string;
  description: string;
  image: string;
  alt: string;
  productsHref?: string;
  offerings: { label: string; description: string }[];
};

export function BusinessesOverviewCmsView({
  cms,
  divisionCms,
}: {
  cms: CmsFetchResult;
  divisionCms?: Record<BusinessSlug, CmsFetchResult>;
}) {
  const hero = resolveCmsSection(cms, "hero", DEFAULT_BUSINESSES_HERO);
  const commitments = resolveCmsSection(cms, "commitments", DEFAULT_BUSINESSES_COMMITMENTS);
  const closing = resolveCmsSection(cms, "closing", DEFAULT_BUSINESSES_CLOSING);

  const slugMap: { slug: BusinessSlug; base: BusinessProfile }[] = [
    { slug: "industrial-fasteners-bearings", base: businessPortfolio[0] },
    { slug: "educational-toys", base: businessPortfolio[1] },
    { slug: "fmcg-health-essentials", base: businessPortfolio[2] },
  ];

  const resolvedPortfolio: BusinessProfile[] = slugMap
    .map(({ slug, base }) => {
      const divResult = divisionCms?.[slug];
      if (!divResult) return base;
      const ov = resolveCmsSection<DivisionOverviewData>(divResult, "overview", {
        category: base.category,
        name: base.name,
        description: base.description,
        image: base.image.src,
        alt: base.image.alt,
        productsHref: base.productsHref,
        offerings: base.offerings.map((o) => ({ ...o })),
      });
      if (!ov.visible) return null;
      return {
        slug: base.slug,
        category: ov.data.category,
        name: ov.data.name,
        description: ov.data.description,
        image: { src: safeCmsHref(ov.data.image, base.image.src), alt: ov.data.alt },
        offerings: Array.isArray(ov.data.offerings) ? ov.data.offerings : base.offerings,
        productsHref: ov.data.productsHref ?? base.productsHref,
      } satisfies BusinessProfile;
    })
    .filter((b): b is BusinessProfile => b !== null);

  return (
    <>
      {hero.visible ? (
        <section className="portfolio-hero" aria-labelledby="portfolio-title">
          <Container>
            <Breadcrumbs current="Our Businesses" />
            <div className="portfolio-hero-copy">
              <div>
                <p className="portfolio-label">{hero.data.label}</p>
                <SectionHeading as="h1" size="page" id="portfolio-title">
                  <span>{hero.data.headingLine1}</span>
                  <span>{hero.data.headingLine2}</span>
                </SectionHeading>
              </div>
              <p>{hero.data.description}</p>
            </div>
          </Container>
        </section>
      ) : null}

      {resolvedPortfolio.map((business, index) => (
        <PortfolioShowcase key={business.slug} business={business} reverse={index % 2 === 1} />
      ))}

      {commitments.visible ? (
        <Section tone="stone" className="portfolio-commitments" aria-labelledby="portfolio-commitments">
          <Container>
            <SectionHeading id="portfolio-commitments">{commitments.data.heading}</SectionHeading>
            <ul className="portfolio-commitment-list" role="list">
              {(Array.isArray(commitments.data.items) ? commitments.data.items : DEFAULT_BUSINESSES_COMMITMENTS.items).map(
                ({ title, description }, idx) => (
                  <li key={`${idx}-${title}`}>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </li>
                ),
              )}
            </ul>
          </Container>
        </Section>
      ) : null}

      {closing.visible ? (
        <Section className="portfolio-closing" aria-labelledby="portfolio-next">
          <Container>
            <div>
              <SectionHeading id="portfolio-next">{closing.data.heading}</SectionHeading>
              <p>{closing.data.description}</p>
            </div>
            <TextLink href={safeCmsHref(closing.data.ctaHref, "/contact")} className="portfolio-button">
              {closing.data.ctaLabel} <ArrowRight size={17} aria-hidden />
            </TextLink>
          </Container>
        </Section>
      ) : null}
    </>
  );
}

export function BusinessDetailCmsView({
  slug,
  cms,
}: {
  slug: BusinessSlug;
  cms: CmsFetchResult;
}) {
  const baseHero = businessDetails[slug];
  const hero = resolveCmsSection(cms, "hero", {
    category: baseHero.category,
    name: baseHero.name,
    description: baseHero.description,
    image: baseHero.image.src,
    alt: baseHero.image.alt,
    illustrative: "illustrative" in baseHero.image ? Boolean(baseHero.image.illustrative) : false,
  });
  const closing = resolveCmsSection(cms, "closing", {
    heading: baseHero.enquiry.title,
    description: baseHero.enquiry.description,
    ctaLabel: "Contact Us",
    ctaHref: `/contact?business=${slug}`,
  });

  const industrialDetail = resolveCmsSection(cms, "detail", DEFAULT_INDUSTRIAL_DETAIL_CMS);
  const toysDetail = resolveCmsSection(cms, "detail", DEFAULT_TOYS_DETAIL_CMS);
  const consumerDetail = resolveCmsSection(cms, "detail", DEFAULT_CONSUMER_DETAIL_CMS);

  return (
    <>
      {hero.visible ? <BusinessHero slug={slug} cms={hero.data} /> : null}
      {slug === "industrial-fasteners-bearings" && industrialDetail.visible ? (
        <IndustrialContent cms={industrialDetail.data} />
      ) : null}
      {slug === "educational-toys" && toysDetail.visible ? (
        <ToysContent cms={toysDetail.data} />
      ) : null}
      {slug === "fmcg-health-essentials" && consumerDetail.visible ? (
        <ConsumerContent cms={consumerDetail.data} />
      ) : null}
      {closing.visible ? <BusinessClosing slug={slug} cms={closing.data} /> : null}
    </>
  );
}
