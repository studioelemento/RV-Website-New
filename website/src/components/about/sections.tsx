import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { cmsImageUnoptimized, safeCmsHref } from "@/lib/cms";
import { aboutCompany, companyAchievements, companyJourney, companyLeadership, companyValues } from "@/content/about";

export type AboutCompanyCmsData = {
  kicker: string;
  heading: string;
  image: string;
  alt: string;
  caption: string;
  paragraphs: string[];
};

export type AboutJourneyCmsData = {
  heading: string;
  description: string;
  items: { period: string; title: string; description: string }[];
};

export type AboutLeadershipCmsData = {
  heading: string;
  description: string;
  items: { name: string; role: string; image: string; biography: string }[];
};

export type AboutValuesCmsData = {
  heading: string;
  description: string;
  items: { title: string; description: string }[];
};

export type AboutAchievementsCmsData = {
  heading: string;
  description: string;
  items: { title: string; description: string }[];
};

export type AboutClosingCmsData = {
  heading: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
};

export const DEFAULT_ABOUT_COMPANY_CMS: AboutCompanyCmsData = {
  kicker: "Who We Are",
  heading: aboutCompany.title,
  image: aboutCompany.image.src,
  alt: aboutCompany.image.alt,
  caption: "Fasteners and bearings were the consortium’s first lines of business.",
  paragraphs: [...aboutCompany.paragraphs],
};

export const DEFAULT_ABOUT_JOURNEY_CMS: AboutJourneyCmsData = {
  heading: "Our Journey",
  description: "From a specialist distributor to a business spanning industrial supply, learning and consumer goods.",
  items: companyJourney.map((i) => ({ ...i })),
};

export const DEFAULT_ABOUT_LEADERSHIP_CMS: AboutLeadershipCmsData = {
  heading: "Our Leadership",
  description: "The brothers who lead the partnership and the mentor who helps guide it.",
  items: companyLeadership.map((i) => ({ ...i })),
};

export const DEFAULT_ABOUT_VALUES_CMS: AboutValuesCmsData = {
  heading: "Our Philosophy and Values",
  description: "The principles we return to as the business grows.",
  items: companyValues.map((i) => ({ ...i })),
};

export const DEFAULT_ABOUT_ACHIEVEMENTS_CMS: AboutAchievementsCmsData = {
  heading: "Achievements and Credentials",
  description: "How we’ve grown our product range and reached customers across different sectors.",
  items: companyAchievements.map((i) => ({ ...i })),
};

export const DEFAULT_ABOUT_CLOSING_CMS: AboutClosingCmsData = {
  heading: "Let’s talk about working together.",
  primaryLabel: "Explore Our Businesses",
  primaryHref: "/businesses",
  secondaryLabel: "Contact Us",
  secondaryHref: "/contact",
};

export function CompanyIntroduction({ cms = DEFAULT_ABOUT_COMPANY_CMS }: { cms?: AboutCompanyCmsData }) {
  const imgSrc = safeCmsHref(cms.image, aboutCompany.image.src);
  const paragraphs = Array.isArray(cms.paragraphs) ? cms.paragraphs : DEFAULT_ABOUT_COMPANY_CMS.paragraphs;
  return (
    <Section aria-labelledby="about-company">
      <Container className="about-intro">
        <div className="about-intro-copy">
          <p className="about-kicker">{cms.kicker}</p>
          <SectionHeading id="about-company">{cms.heading}</SectionHeading>
          {paragraphs.map((paragraph, i) => <p key={`${i}-${paragraph.slice(0, 24)}`}>{paragraph}</p>)}
        </div>
        <figure className="about-intro-figure">
          <div className="about-intro-image">
            <Image
              src={imgSrc}
              alt={cms.alt}
              fill
              sizes="(min-width: 1440px) 540px, (min-width: 768px) 40vw, 92vw"
              unoptimized={cmsImageUnoptimized(imgSrc)}
            />
          </div>
          <figcaption>{cms.caption}</figcaption>
        </figure>
      </Container>
    </Section>
  );
}

export function CompanyTimeline({ cms = DEFAULT_ABOUT_JOURNEY_CMS }: { cms?: AboutJourneyCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_ABOUT_JOURNEY_CMS.items;
  return (
    <Section tone="stone" aria-labelledby="about-journey">
      <Container className="about-journey">
        <div className="about-section-lead">
          <SectionHeading id="about-journey">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <ol className="about-timeline" role="list">
          {items.map(({ period, title, description }, i) => (
            <li key={`${i}-${period}`}>
              <span className="about-period">{/^\d{4}$/.test(period) ? <time dateTime={period}>{period}</time> : period}</span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </Section>
  );
}

export function LeadershipProfiles({ cms = DEFAULT_ABOUT_LEADERSHIP_CMS }: { cms?: AboutLeadershipCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_ABOUT_LEADERSHIP_CMS.items;
  return (
    <Section aria-labelledby="about-leadership">
      <Container>
        <div className="about-section-lead">
          <SectionHeading id="about-leadership">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <ul className="about-leaders" role="list">
          {items.map(({ name, role, image, biography }, idx) => {
            const imgSrc = safeCmsHref(image, companyLeadership[idx]?.image ?? "/leadership/anand-raveendran.png");
            return (
              <li key={`${idx}-${name}`}>
                <div className="about-portrait">
                  <Image
                    src={imgSrc}
                    alt={`Portrait of ${name}`}
                    fill
                    sizes="(min-width: 1440px) 420px, (min-width: 768px) 31vw, 90vw"
                    unoptimized={cmsImageUnoptimized(imgSrc)}
                  />
                </div>
                <h3>{name}</h3>
                <p className="about-role">{role}</p>
                <p>{biography}</p>
              </li>
            );
          })}
        </ul>
      </Container>
    </Section>
  );
}

export function CorporateValues({ cms = DEFAULT_ABOUT_VALUES_CMS }: { cms?: AboutValuesCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_ABOUT_VALUES_CMS.items;
  return (
    <Section tone="stone" aria-labelledby="about-values">
      <Container className="about-values">
        <div className="about-section-lead">
          <SectionHeading id="about-values">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <ul role="list">
          {items.map(({ title, description }, idx) => (
            <li key={`${idx}-${title}`}><h3>{title}</h3><p>{description}</p></li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export function CompanyAchievements({ cms = DEFAULT_ABOUT_ACHIEVEMENTS_CMS }: { cms?: AboutAchievementsCmsData }) {
  const items = Array.isArray(cms.items) ? cms.items : DEFAULT_ABOUT_ACHIEVEMENTS_CMS.items;
  return (
    <Section aria-labelledby="about-achievements">
      <Container>
        <div className="about-section-lead">
          <SectionHeading id="about-achievements">{cms.heading}</SectionHeading>
          <p>{cms.description}</p>
        </div>
        <dl className="about-achievements">
          {items.map(({ title, description }, idx) => (
            <div key={`${idx}-${title}`}><dt>{title}</dt><dd>{description}</dd></div>
          ))}
        </dl>
      </Container>
    </Section>
  );
}

export function AboutClosing({ cms = DEFAULT_ABOUT_CLOSING_CMS }: { cms?: AboutClosingCmsData }) {
  return (
    <Section className="about-closing" aria-labelledby="about-next">
      <Container className="about-closing-inner">
        <SectionHeading id="about-next">{cms.heading}</SectionHeading>
        <div className="about-actions">
          <TextLink className="about-action about-action-primary" href={safeCmsHref(cms.primaryHref, "/businesses")}>
            {cms.primaryLabel} <ArrowRight size={17} aria-hidden />
          </TextLink>
          <TextLink className="about-action" href={safeCmsHref(cms.secondaryHref, "/contact")}>
            {cms.secondaryLabel}
          </TextLink>
        </div>
      </Container>
    </Section>
  );
}
